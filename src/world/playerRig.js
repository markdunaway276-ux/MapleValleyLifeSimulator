import * as THREE from 'three';
import { getOptionColor } from '../data/appearance.js';
import { createCharacterModel, WALK_CLIP_SPEED } from './characterModel.js';
import { applyAppearanceToModel, attachAccessories, outfitToBody } from './characterAccessories.js';

/** First-person action name -> baked Mixamo clip (assets/characters/actions/<key>.json). */
const ACTION_CLIPS = {
  openDoor: { key: 'door', rate: 1.35 },
  closeDoor: { key: 'door', rate: 1.6 },
  press: { key: 'press', rate: 1.8 },
  knock: { key: 'press', rate: 1.6 },
  grab: { key: 'reach', rate: 1.8 },
  handOver: { key: 'reach', rate: 1.8 },
  pickUp: { key: 'pickup', rate: 2.4 },
  unload: { key: 'pickup', rate: 2.4 },
  load: { key: 'load', rate: 2.2 },
  eat: { key: 'eat', rate: 1.3 },
  fold: { key: 'fold', loop: true },
  restock: { key: 'restock', loop: true },
  typing: { key: 'typing', loop: true },
  takeKeys: { key: 'reach', rate: 1.4 },
  liftBox: { key: 'pickup', rate: 2.2 },
  openTruckBed: { key: 'pickup', rate: 1.5 },
  reachTruckBox: { key: 'pickup', rate: 2.0 },
  exitCar: { key: 'door', rate: 1.4 },
  setBoxDown: { key: 'load', rate: 2.2 },
  unpack: { key: 'restock', loop: true }
};
const ACTION_FILES = Object.fromEntries(
  ['door', 'press', 'reach', 'pickup', 'load', 'eat', 'fold', 'restock', 'typing', 'carry'].map((k) => [k, 'actions/' + k + '.json'])
);
/** The player's default character, made in Blender with MPFB (see CUSTOM_BODIES in characterModel.js). */
const PLAYER_BODY = 'foundation';

/** Bones the Carrying pose owns when it is layered over the walk. */
const CARRY_BONES = new Set(['spine_02', 'spine_03', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r']);

/** Walk legs + a still Carrying pose on the arms, as one looping clip. */
function carryWalkClip(walk, carry) {
  if (!walk || !carry) return null;
  const tracks = walk.tracks.filter((t) => !CARRY_BONES.has(t.name.split('.')[0])).map((t) => t.clone());
  for (const t of carry.tracks) {
    const [bone, prop] = t.name.split('.');
    if (!CARRY_BONES.has(bone) || prop !== 'quaternion') continue;
    const v = Array.from(t.createInterpolant().evaluate(Math.min(1, carry.duration / 2)));
    tracks.push(new THREE.QuaternionKeyframeTrack(t.name, [0, walk.duration], [...v, ...v]));
  }
  return new THREE.AnimationClip('carry_walk', walk.duration, tracks);
}

// Bone directions are solved from the same shoulder and elbow pose as the
// first-person raise. The handset follows the skinned wrist's real position.
export function attachPlayerRig(body, { shadows, appearance }) {
  const socket = new THREE.Group();
  body.group.add(socket);
  let model = null;
  let right = null;
  let leftHand = null;
  const midHands = new THREE.Vector3();
  let look = body.apply(appearance);
  let disposed = false;
  let moving = false;
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const origin = new THREE.Vector3();
  const reference = new THREE.Vector3();
  const current = new THREE.Quaternion();
  const parent = new THREE.Quaternion();
  const delta = new THREE.Quaternion();
  const target = new THREE.Quaternion();
  const basis = new THREE.Matrix4();
  const axisX = new THREE.Vector3();
  const axisY = new THREE.Vector3();
  const axisZ = new THREE.Vector3();
  const curlAxis = new THREE.Vector3(1, 0, 0);
  const oldApply = body.apply;
  const oldDispose = body.dispose;
  const placeholder = [body.shirt, body.pants, body.skin, body.head, ...body.arm.segments, ...body.legs];

  // Third-person view of first-person actions (systems/playerActions.js listens nowhere else):
  // each hand action plays a baked Mixamo clip from assets/characters/actions (Interact if a
  // clip is missing), and while carrying laundry the arms hold the Carrying pose, also when
  // walking (walk legs + carry arms), with a basket between the hands.
  let acting = null; // { key, rate, loop, left (seconds of game time), fresh }
  let carrying = null;
  let rigShown = false;
  const basket = new THREE.Group();
  basket.name = 'player-basket';
  const plastic = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.7 });
  const clothes = new THREE.MeshStandardMaterial({ color: 0x8a6d52, roughness: 0.95 });
  const tub = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.32), plastic);
  const pile = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), clothes);
  pile.scale.set(1.35, 0.55, 0.85);
  pile.position.y = 0.1;
  // A moving box (move-in story) is held the same way as the basket.
  const cardboard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.36),
    new THREE.MeshStandardMaterial({ color: 0xb98d5b, roughness: 0.9 }));
  cardboard.position.y = 0.06;
  cardboard.visible = false;
  basket.add(tub, pile, cardboard);
  basket.position.set(0, 1.0, -0.36);
  basket.visible = false;
  for (const m of [tub, pile, cardboard]) m.castShadow = !!shadows;
  body.group.add(basket);
  const loadColors = { dirty: 0x8a6d52, wet: 0x3d4f66, dry: 0xc9b8e0, folded: 0x4a7fb8 };
  if (typeof window !== 'undefined') {
    window.addEventListener('maple-action', (event) => {
      const d = event.detail || {};
      carrying = d.carrying || null;
      if (carrying) clothes.color.setHex(loadColors[carrying] || loadColors.dirty);
      tub.visible = pile.visible = carrying !== 'box';
      cardboard.visible = carrying === 'box';
      basket.visible = rigShown && !!carrying;
      if (d.name === 'idle') { acting = null; return; }
      if (d.name === 'carry' || ['sit', 'stand'].includes(d.name)) return;
      const spec = ACTION_CLIPS[d.name];
      const key = spec && model?.has(spec.key) ? spec.key : 'interact';
      const rate = spec ? spec.rate || 1 : 1;
      const loop = !!(spec && spec.loop);
      const clip = model?.getClip(key);
      const seconds = loop ? (d.duration || Infinity) : (clip ? clip.duration / rate : (d.duration || 1));
      acting = { key, rate, loop, left: seconds, fresh: true };
    });
  }

  // Grounding contact shadow disc right under the player's shoes so they always feel anchored.
  let shadowTex = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
      g.addColorStop(0, 'rgba(10, 14, 20, 0.34)');
      g.addColorStop(0.55, 'rgba(10, 14, 20, 0.14)');
      g.addColorStop(1, 'rgba(10, 14, 20, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      shadowTex = new THREE.CanvasTexture(c);
      shadowTex.needsUpdate = true;
    }
  }
  const footShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.58),
    new THREE.MeshBasicMaterial({
      color: 0x0a0e14,
      map: shadowTex,
      transparent: true,
      opacity: shadowTex ? 0.65 : 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    })
  );
  footShadow.name = 'player-contact-shadow';
  footShadow.rotation.x = -Math.PI / 2;
  footShadow.position.set(0, 0.003, 0);
  body.group.add(footShadow);

  // 3rd-person held props: automatic rain umbrella + coffee/snack drink cup.
  const umbrella = new THREE.Group();
  umbrella.name = 'player-umbrella';
  const umbShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.009, 0.82, 8),
    new THREE.MeshStandardMaterial({ color: 0x262a30, metalness: 0.7, roughness: 0.35 })
  );
  umbShaft.position.y = 0.40;
  const umbHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.12, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.75 })
  );
  umbHandle.position.y = 0.02;
  const umbCanopy = new THREE.Mesh(
    new THREE.ConeGeometry(0.56, 0.20, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x355c7d, roughness: 0.65, side: THREE.DoubleSide })
  );
  umbCanopy.position.y = 0.78;
  umbrella.add(umbShaft, umbHandle, umbCanopy);
  umbrella.visible = false;
  body.group.add(umbrella);

  const drinkCup = new THREE.Group();
  drinkCup.name = 'player-drink-cup';
  const cupBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.032, 0.12, 10),
    new THREE.MeshStandardMaterial({ color: 0xf4eee4, roughness: 0.55 })
  );
  const cupSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.043, 0.038, 0.048, 10),
    new THREE.MeshStandardMaterial({ color: 0xb68652, roughness: 0.85 })
  );
  const cupLid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.044, 0.018, 10),
    new THREE.MeshStandardMaterial({ color: 0x262426, roughness: 0.5 })
  );
  cupLid.position.y = 0.064;
  drinkCup.add(cupBody, cupSleeve, cupLid);
  drinkCup.visible = false;
  body.group.add(drinkCup);

  // Lightweight particle puff pool for cold-weather breath mist & sprint footstep dust/snow.
  const puffGeo = new THREE.SphereGeometry(0.045, 7, 6);
  const puffs = Array.from({ length: 14 }, () => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    const mesh = new THREE.Mesh(puffGeo, mat);
    mesh.visible = false;
    body.group.add(mesh);
    return { mesh, mat, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, grow: 1 };
  });
  let breathTimer = 0;
  let dustTimer = 0;
  function spawnPuff({ x, y, z, vx = 0, vy = 0.22, vz = 0, color = 0xffffff, maxLife = 1.1, scale = 1, grow = 1.6 }) {
    const slot = puffs.find((p) => p.life <= 0) || puffs[0];
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.grow = grow;
    slot.mat.color.setHex(color);
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(scale);
    slot.mesh.visible = true;
  }

  let headBone = null;
  let baseHeadScale = null;
  let leftArmBone = null;
  let rightArmBone = null;
  let leftLowerArm = null;
  let leftThigh = null;
  let rightThigh = null;
  let leftCalf = null;
  let rightCalf = null;
  let baseLeftArmScale = null;
  let baseRightArmScale = null;
  let headParts = [];
  let headAccessories = [];
  let rigFirstPerson = true;
  let activeBodyKey = null;
  let loadSeq = 0;
  let smoothSpeed = 0;
  let sitBlend = 0;
  let lookYaw = 0;
  let lookPitch = 0;
  const sitBendQ = new THREE.Quaternion();
  const sitAxisX = new THREE.Vector3(1, 0, 0);
  const lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const lookQ = new THREE.Quaternion();
  const lookVec = new THREE.Vector3();

  function applyPalette() {
    if (!model) return;
    applyAppearanceToModel(model.root, look);
    const acc = attachAccessories(model.root, look.accessory, {
      shirtColor: getOptionColor('shirt', look.shirt),
      hairColor: getOptionColor('hair', look.hair),
      bodyKey: activeBodyKey,
      shadows: !!shadows
    });
    headAccessories = acc.headAccessories;
    if (rigShown && rigFirstPerson) {
      for (const m of headAccessories) m.visible = false;
    }
  }

  function loadOutfitBody(bodyKey) {
    if (bodyKey === activeBodyKey && model) return;
    activeBodyKey = bodyKey;
    const mySeq = ++loadSeq;
    createCharacterModel({
      body: bodyKey || PLAYER_BODY,
      hair: 'simpleparted',
      hairColor: getOptionColor('hair', look.hair),
      shadows,
      mixamo: ACTION_FILES,
      outfit: {
        shirt: getOptionColor('shirt', look.shirt),
        pants: getOptionColor('pants', look.pants),
        skin: getOptionColor('skin', look.skin),
        shoes: getOptionColor('shoes', look.shoes)
      }
    }).then(loaded => {
      if (!loaded) return;
      if (disposed || mySeq !== loadSeq) { loaded.dispose(); return; }
      const upper = loaded.root.getObjectByName('upperarm_r');
      const lower = loaded.root.getObjectByName('lowerarm_r');
      const hand = loaded.root.getObjectByName('hand_r');
      if (!upper?.isBone || !lower?.isBone || !hand?.isBone) { loaded.dispose(); return; }
      const fingers = [];
      hand.traverse(bone => {
        const match = /^(thumb|index|middle|ring|pinky)_0[123]_r$/i.exec(bone.name);
        if (match && bone.isBone) fingers.push({ bone, thumb: match[1] === 'thumb' });
      });
      const animatedPose = [upper, lower, hand, ...fingers.map(entry => entry.bone)]
        .map(bone => ({ bone, rotation: bone.quaternion.clone() }));
      right = { upper, lower, hand, fingers, animatedPose };
      leftHand = loaded.root.getObjectByName('hand_l') || null;
      leftArmBone = loaded.root.getObjectByName('upperarm_l') || null;
      leftLowerArm = loaded.root.getObjectByName('lowerarm_l') || null;
      leftThigh = loaded.root.getObjectByName('thigh_l') || null;
      rightThigh = loaded.root.getObjectByName('thigh_r') || null;
      leftCalf = loaded.root.getObjectByName('calf_l') || null;
      rightCalf = loaded.root.getObjectByName('calf_r') || null;
      rightArmBone = upper;
      baseLeftArmScale = leftArmBone ? leftArmBone.scale.clone() : null;
      baseRightArmScale = rightArmBone ? rightArmBone.scale.clone() : null;
      headBone = loaded.root.getObjectByName('Head')
        || loaded.root.getObjectByName('head')
        || loaded.root.getObjectByName('neck02')
        || null;
      baseHeadScale = headBone ? headBone.scale.clone() : null;
      headParts = [];
      loaded.root.traverse(obj => {
        if (obj.isMesh && /hair|braid|bob|ponytail|short|eyebrow|eyelash|eye|low-poly|high-poly/i.test(obj.name || '')) {
          headParts.push(obj);
        }
      });
      const carryWalk = carryWalkClip(loaded.getClip('walk'), loaded.getClip('carry'));
      if (carryWalk) loaded.addClip('carryWalk', carryWalk);
      if (model) {
        model.object.removeFromParent();
        model.dispose();
      }
      model = loaded;
      body.group.add(model.object);
      applyPalette();
      applyRigVisibility(true, rigFirstPerson);
    });
  }

  loadOutfitBody(outfitToBody(look.outfit));

  function aimBone(bone, child, start, end, weight) {
    bone.getWorldPosition(origin);
    child.getWorldPosition(from).sub(origin).normalize();
    start.getWorldPosition(reference);
    end.getWorldPosition(to).sub(reference).normalize();
    delta.setFromUnitVectors(from, to);
    bone.getWorldQuaternion(current);
    bone.parent.getWorldQuaternion(parent).invert();
    target.copy(parent).multiply(delta).multiply(current);
    bone.quaternion.slerp(target, weight);
    bone.updateWorldMatrix(false, true);
  }

  const busyHands = () => !!acting;

  function updateRig(seconds, moved, lift, wrist, thumbPress, ctx = {}) {
    if (!model) return;
    const dt = Math.min(seconds, 0.1);
    // Restore full arm scales before computing hand/socket world transforms.
    if (leftArmBone && baseLeftArmScale) leftArmBone.scale.copy(baseLeftArmScale);
    if (rightArmBone && baseRightArmScale) rightArmBone.scale.copy(baseRightArmScale);
    const rawSpeed = moved / Math.max(seconds, 0.001);
    const blend = Math.min(1, seconds * 8);
    smoothSpeed += (rawSpeed - smoothSpeed) * blend;
    const speed = smoothSpeed;
    const sitting = !!ctx.sitting;
    const showThirdProps = !!ctx.thirdPerson;
    moving = !sitting && lift < 0.05 && speed > (moving ? 0.14 : 0.24);
    // Walking away ends a one-off action; jobs keep you in place anyway.
    if (acting) acting.left -= seconds;
    const busy = acting && acting.left > 0 && lift < 0.05 && !(moving && !acting.loop);
    if (!busy) acting = null;
    // Match stride playback 1:1 with actual ground speed so feet never slide on the road.
    const walkScale = THREE.MathUtils.clamp(speed / (model.walkSpeed || WALK_CLIP_SPEED), 0.50, 1.65);
    const runScale = THREE.MathUtils.clamp(speed / (model.runSpeed || 3.4), 0.75, 1.75);
    if (sitting) {
      model.play('idle', { fade: 0.28, timeScale: 0.85 });
    } else if (busy) {
      model.play(acting.key, { fade: 0.22, timeScale: acting.rate, restart: acting.fresh });
      acting.fresh = false;
    } else if (carrying && lift < 0.05 && model.has('carry')) {
      model.play(moving && model.has('carryWalk') ? 'carryWalk' : 'carry', { fade: 0.26, timeScale: moving ? walkScale : 1 });
    } else if (moving && model.has('run') && model.runSpeed && speed > 4.2) {
      // Running (Shift): foot-matched run cadence.
      model.play('run', { fade: 0.26, timeScale: runScale });
    } else {
      model.play(moving ? 'walk' : 'idle', { fade: 0.28, timeScale: moving ? walkScale : 1 });
    }
    for (const { bone, rotation } of right.animatedPose) bone.quaternion.copy(rotation);
    model.update(seconds);
    for (const { bone, rotation } of right.animatedPose) rotation.copy(bone.quaternion);

    // Feature #2A: Smooth full-body seated pose on benches, swings & sofas.
    sitBlend = THREE.MathUtils.lerp(sitBlend, sitting ? 1 : 0, 1 - Math.exp(-10 * dt));
    model.object.position.y = -0.30 * sitBlend;
    if (sitBlend > 0.01) {
      sitBendQ.setFromAxisAngle(sitAxisX, -1.35 * sitBlend);
      if (leftThigh) leftThigh.quaternion.multiply(sitBendQ);
      if (rightThigh) rightThigh.quaternion.multiply(sitBendQ);
      sitBendQ.setFromAxisAngle(sitAxisX, 1.32 * sitBlend);
      if (leftCalf) leftCalf.quaternion.multiply(sitBendQ);
      if (rightCalf) rightCalf.quaternion.multiply(sitBendQ);
    }

    // Feature #2B: Smooth head look-at toward active dialogue NPC.
    let wantYaw = 0;
    let wantPitch = 0;
    if (ctx.lookTarget && headBone && !rigFirstPerson) {
      lookVec.set(
        ctx.lookTarget.x - body.group.position.x,
        ctx.lookTarget.y - (body.group.position.y + 1.52),
        ctx.lookTarget.z - body.group.position.z
      );
      const horiz = Math.hypot(lookVec.x, lookVec.z);
      if (horiz > 0.25 && horiz < 12) {
        const worldYaw = Math.atan2(-lookVec.x, -lookVec.z);
        let relYaw = worldYaw - body.group.rotation.y;
        while (relYaw > Math.PI) relYaw -= Math.PI * 2;
        while (relYaw < -Math.PI) relYaw += Math.PI * 2;
        wantYaw = THREE.MathUtils.clamp(relYaw, -0.75, 0.75);
        wantPitch = THREE.MathUtils.clamp(Math.atan2(lookVec.y, horiz), -0.35, 0.35);
      }
    }
    const lookAlpha = 1 - Math.exp(-8 * dt);
    lookYaw = THREE.MathUtils.lerp(lookYaw, wantYaw, lookAlpha);
    lookPitch = THREE.MathUtils.lerp(lookPitch, wantPitch, lookAlpha);
    if (headBone && (Math.abs(lookYaw) > 0.005 || Math.abs(lookPitch) > 0.005)) {
      lookEuler.set(lookPitch, lookYaw, 0, 'YXZ');
      lookQ.setFromEuler(lookEuler);
      headBone.quaternion.multiply(lookQ);
    }

    // Feature #4: Auto-open rain umbrella in left hand when outdoors in rain.
    const holdUmbrella = showThirdProps && !!ctx.raining && !ctx.indoor && !sitting && !carrying;
    if (holdUmbrella && leftArmBone && leftLowerArm) {
      sitBendQ.setFromAxisAngle(sitAxisX, -0.68);
      leftArmBone.quaternion.multiply(sitBendQ);
      sitBendQ.setFromAxisAngle(sitAxisX, -0.82);
      leftLowerArm.quaternion.multiply(sitBendQ);
    }

    // Refresh world matrices now that arm scales are restored and bones are posed for this frame.
    model.object.updateMatrixWorld(true);
    if (lift > 0) {
      aimBone(right.upper, right.lower, body.arm.shoulder, body.arm.elbow, lift);
      aimBone(right.lower, right.hand, body.arm.elbow, body.arm.hand, lift);
      wrist.getWorldQuaternion(current);
      axisX.set(0, 0, -1).applyQuaternion(current);
      axisY.set(0, 1, 0).applyQuaternion(current);
      axisZ.set(1, 0, 0).applyQuaternion(current);
      basis.makeBasis(axisX, axisY, axisZ);
      target.setFromRotationMatrix(basis);
      right.hand.parent.getWorldQuaternion(parent).invert();
      right.hand.quaternion.slerp(target.premultiply(parent), lift);
      for (const { bone, thumb } of right.fingers) {
        const angle = thumb ? 0.10 + thumbPress * 0.30 : 0.24;
        delta.setFromAxisAngle(curlAxis, lift * angle);
        bone.quaternion.multiply(delta);
      }
      model.object.updateMatrixWorld(true);
    }

    // Position 3rd-person held umbrella & coffee cup cleanly in her hands.
    umbrella.visible = holdUmbrella && !!leftHand;
    if (umbrella.visible && leftHand) {
      leftHand.getWorldPosition(midHands);
      body.group.worldToLocal(midHands);
      umbrella.position.set(midHands.x, midHands.y + 0.04, midHands.z - 0.03);
    }
    const holdDrink = showThirdProps && busy && acting?.key === 'eat';
    drinkCup.visible = holdDrink;
    if (holdDrink) {
      right.hand.getWorldPosition(origin);
      body.group.worldToLocal(origin);
      drinkCup.position.set(origin.x, origin.y + 0.02, origin.z - 0.03);
    }

    // Feature #5: Cold-weather breath mist & sprint footstep dust/snow puffs.
    if (showThirdProps && !ctx.indoor && ctx.cold) {
      breathTimer -= dt;
      if (breathTimer <= 0) {
        breathTimer = 2.2 + Math.random() * 1.1;
        spawnPuff({
          x: (Math.random() - 0.5) * 0.04,
          y: 1.48 - 0.30 * sitBlend,
          z: -0.18,
          vx: (Math.random() - 0.5) * 0.08,
          vy: 0.22,
          vz: -0.20,
          color: 0xeaf4ff,
          maxLife: 1.25,
          scale: 0.75,
          grow: 2.2
        });
      }
    }
    if (showThirdProps && moving && speed > 4.2 && !sitting) {
      dustTimer -= dt;
      if (dustTimer <= 0) {
        dustTimer = 0.24;
        const snowy = (ctx.snowCover || 0) > 0.12;
        spawnPuff({
          x: (Math.random() - 0.5) * 0.22,
          y: 0.06,
          z: 0.14,
          vx: (Math.random() - 0.5) * 0.18,
          vy: 0.28,
          vz: 0.22,
          color: snowy ? 0xf2f7ff : 0xcabaa2,
          maxLife: 0.55,
          scale: 0.9,
          grow: 2.0
        });
      }
    }
    for (const p of puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const u = 1 - p.life / p.maxLife;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(0.8 + u * p.grow);
      p.mat.opacity = Math.sin(u * Math.PI) * 0.34;
    }

    if (carrying && leftHand) {
      right.hand.getWorldPosition(origin);
      leftHand.getWorldPosition(midHands);
      midHands.add(origin).multiplyScalar(0.5);
      body.group.worldToLocal(midHands);
      // Hold the box/basket cleanly in front of the palms so it never clips into the chest/back
      // and stays attached to her hands during truck-grab and lift animations.
      basket.position.set(
        midHands.x,
        Math.max(0.72, midHands.y - 0.04),
        Math.min(midHands.z - 0.14, -0.34)
      );
    }
    right.hand.getWorldPosition(origin);
    body.group.worldToLocal(origin);
    socket.position.copy(origin);
    wrist.getWorldQuaternion(current);
    body.group.getWorldQuaternion(parent).invert();
    socket.quaternion.copy(parent.multiply(current));
  }

  function applyRigVisibility(show, firstPerson = false) {
    if (!model) return false;
    const vis = !!show;
    rigShown = vis;
    rigFirstPerson = !!firstPerson;
    // In first-person, hide the full-body rig completely during actions/carrying so
    // leaning torso/chest animations never clip into the camera while fpHands is active.
    const hideBodyForFpAction = firstPerson && (busyHands() || !!carrying);
    model.object.visible = vis && !hideBodyForFpAction;
    footShadow.visible = vis && !firstPerson;
    for (const part of placeholder) part.visible = !vis;
    if (vis && firstPerson) {
      if (headBone) headBone.scale.set(0.001, 0.001, 0.001);
      // Hide full-body arms in first-person so dedicated fpHands never doubles up during actions.
      if (leftArmBone) leftArmBone.scale.set(0.001, 0.001, 0.001);
      if (rightArmBone) rightArmBone.scale.set(0.001, 0.001, 0.001);
      for (const m of headParts) m.visible = false;
      for (const m of headAccessories) m.visible = false;
      umbrella.visible = false;
      drinkCup.visible = false;
      model.object.position.z = 0.24;
    } else {
      if (headBone && baseHeadScale) headBone.scale.copy(baseHeadScale);
      if (leftArmBone && baseLeftArmScale) leftArmBone.scale.copy(baseLeftArmScale);
      if (rightArmBone && baseRightArmScale) rightArmBone.scale.copy(baseRightArmScale);
      for (const m of headParts) m.visible = true;
      for (const m of headAccessories) m.visible = true;
      model.object.position.z = 0;
    }
    if (vis) model.object.updateMatrixWorld(true);
    basket.visible = rigShown && !firstPerson && !!carrying;
    return vis;
  }

  return Object.assign(body, {
    apply(state) {
      look = oldApply(state);
      const wantedBody = outfitToBody(look.outfit);
      if (wantedBody !== activeBodyKey) loadOutfitBody(wantedBody);
      else applyPalette();
      return look;
    },
    updateRig,
    showRig(show, { firstPerson = false } = {}) {
      return applyRigVisibility(show, firstPerson);
    },
    rigSocket: socket,
    dispose() {
      disposed = true;
      if (model) { model.object.removeFromParent(); model.dispose(); }
      oldDispose();
    }
  });
}
