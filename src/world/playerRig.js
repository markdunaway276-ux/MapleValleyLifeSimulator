import * as THREE from 'three';
import { getOptionColor } from '../data/appearance.js';
import { createCharacterModel, WALK_CLIP_SPEED } from './characterModel.js';
import { applyAppearanceToModel, attachAccessories, outfitToBody } from './characterAccessories.js';
import { solveTwoBoneIK, reachEnvelope } from '../systems/ik.js';
import { createFootTracker, groundedRootOffset, MAX_GROUND_SHIFT } from '../systems/grounding.js';
import { createTurnSteps, createJumpMotion, createSitMotion, createIdleDirector, fidgetPose, moodFrom } from '../systems/motions.js';

/** First-person action name -> baked Mixamo clip (assets/characters/actions/<key>.json). */
const ACTION_CLIPS = {
  openDoor: { key: 'door', rate: 1.1 },
  closeDoor: { key: 'door', rate: 1.2 },
  press: { key: 'press', rate: 1.25 },
  knock: { key: 'press', rate: 1.2 },
  grab: { key: 'reach', rate: 1.2 },
  handOver: { key: 'reach', rate: 1.2 },
  pickUp: { key: 'pickup', rate: 1.35, revealAt: 0.42 },
  unload: { key: 'pickup', rate: 1.35, revealAt: 0.42 },
  load: { key: 'load', rate: 1.3, hideAt: 0.62 },
  eat: { key: 'eat', rate: 1.1 },
  fold: { key: 'fold', loop: true },
  restock: { key: 'restock', loop: true },
  typing: { key: 'typing', loop: true },
  takeKeys: { key: 'reach', rate: 1.15 },
  liftBox: { key: 'pickup', rate: 1.3, revealAt: 0.42 },
  openTruckBed: { key: 'pickup', rate: 1.15 },
  reachTruckBox: { key: 'pickup', rate: 1.25, revealAt: 0.45 },
  exitCar: { key: 'door', rate: 1.15 },
  setBoxDown: { key: 'load', rate: 1.3, hideAt: 0.65 },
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
      if (d.name === 'fish') { fishTimer = d.duration || 2.2; return; }
      if (d.name === 'idle') { acting = null; return; }
      if (d.name === 'carry' || ['sit', 'stand'].includes(d.name)) return;
      const spec = ACTION_CLIPS[d.name];
      const key = spec && model?.has(spec.key) ? spec.key : 'interact';
      const rate = spec ? spec.rate || 1 : 1;
      const loop = !!(spec && spec.loop);
      const clip = model?.getClip(key);
      const seconds = loop ? (d.duration || Infinity) : (clip ? clip.duration / rate : (d.duration || 1));
      acting = {
        key,
        rate,
        loop,
        left: seconds,
        total: Number.isFinite(seconds) && seconds > 0 ? seconds : 1,
        revealAt: spec?.revealAt || 0,
        hideAt: spec?.hideAt || 0,
        fresh: true,
        // The real handle / button to reach for (interact.js -> playerActions.play).
        reach: d.reach && Number.isFinite(d.reach.x) ? new THREE.Vector3(d.reach.x, d.reach.y, d.reach.z) : null,
        reachWindow: Array.isArray(d.reachWindow) ? d.reachWindow : null
      };
    });
    window.addEventListener('maple-shop-bag', () => {
      shopBagTimer = 22;
    });
  }

  // 3rd-person held props: automatic rain umbrella, coffee/snack cup, fishing rod, shopping bag & glowing phone.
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

  const fishingRod = new THREE.Group();
  fishingRod.name = 'player-fishing-rod';
  const rodCork = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.014, 0.24, 8),
    new THREE.MeshStandardMaterial({ color: 0x8f6642, roughness: 0.85 })
  );
  rodCork.position.y = 0.06;
  const rodShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.011, 1.35, 8),
    new THREE.MeshStandardMaterial({ color: 0x2f3b44, roughness: 0.4, metalness: 0.45 })
  );
  rodShaft.position.y = 0.82;
  const rodReel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.032, 10),
    new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.3, metalness: 0.75 })
  );
  rodReel.rotation.z = Math.PI / 2;
  rodReel.position.set(0, 0.18, -0.035);
  const rodLine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0018, 0.0018, 0.72, 4),
    new THREE.MeshBasicMaterial({ color: 0xe6f2fa, transparent: true, opacity: 0.7 })
  );
  rodLine.position.set(0, 1.12, -0.18);
  rodLine.rotation.x = 0.45;
  const rodBobber = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.4 })
  );
  rodBobber.position.set(0, 0.78, -0.34);
  fishingRod.add(rodCork, rodShaft, rodReel, rodLine, rodBobber);
  fishingRod.visible = false;
  body.group.add(fishingRod);

  const shoppingBag = new THREE.Group();
  shoppingBag.name = 'player-shopping-bag';
  const bagBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.28, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xc8a172, roughness: 0.88 })
  );
  bagBody.position.y = -0.22;
  const bagBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.224, 0.055, 0.124),
    new THREE.MeshStandardMaterial({ color: 0x3b6e52, roughness: 0.75 })
  );
  bagBand.position.y = -0.19;
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x7c5c3c, roughness: 0.85 });
  const bagHandleL = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 6, 12, Math.PI), handleMat);
  bagHandleL.position.set(0, -0.08, 0.042);
  const bagHandleR = bagHandleL.clone();
  bagHandleR.position.z = -0.042;
  shoppingBag.add(bagBody, bagBand, bagHandleL, bagHandleR);
  shoppingBag.visible = false;
  body.group.add(shoppingBag);

  const heldPhone = new THREE.Group();
  heldPhone.name = 'player-held-phone';
  const phoneChassis = new THREE.Mesh(
    new THREE.BoxGeometry(0.072, 0.142, 0.009),
    new THREE.MeshStandardMaterial({ color: 0x252b33, roughness: 0.35, metalness: 0.55 })
  );
  const phoneGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.064, 0.130),
    new THREE.MeshBasicMaterial({ color: 0x6ec5e9 })
  );
  phoneGlow.position.z = 0.0052;
  heldPhone.add(phoneChassis, phoneGlow);
  heldPhone.visible = false;
  body.group.add(heldPhone);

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
  let fishTimer = 0;
  let shopBagTimer = 0;
  let waveTimer = 0;
  let lastTalkingId = null;
  let idleClock = 0;
  let stairLean = 0;
  let bankRoll = 0;
  let stopPulse = 0;
  let prevSpeed = 0;
  let fpHideHold = 0;
  const reachPoint = new THREE.Vector3();
  const reachPole = new THREE.Vector3(0.3, -1, 0.2).normalize();
  const mouthPole = new THREE.Vector3();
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
  let spineBone = null;
  let baseHeadScale = null;
  let leftArmBone = null;
  let rightArmBone = null;
  let leftLowerArm = null;
  let leftThigh = null;
  let rightThigh = null;
  let leftCalf = null;
  let rightCalf = null;
  let leftFoot = null;
  let rightFoot = null;
  // Grounding (Round 2): body shift to meet the ground, per-foot lift, landings.
  let groundOffset = 0;
  let footDeltaL = 0;
  let footDeltaR = 0;
  const footTrackerL = createFootTracker();
  const footTrackerR = createFootTracker();
  const footPlants = [];
  const footPosL = new THREE.Vector3();
  const footPosR = new THREE.Vector3();
  const footTarget = new THREE.Vector3();
  const footWorldQ = new THREE.Quaternion();
  const calfWorldQ = new THREE.Quaternion();
  const kneePole = new THREE.Vector3();
  let startPulse = 0;
  let stillFor = 1;
  let stopStrength = 1;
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
  const sitAxisZ = new THREE.Vector3(0, 0, 1);
  // Round 4 motions (systems/motions.js): turn steps, jump, sit/stand, idles and moods.
  const turnSteps = createTurnSteps();
  const jumpMotion = createJumpMotion();
  const sitMotion = createSitMotion();
  const idleDirector = createIdleDirector();
  const motionQ = new THREE.Quaternion();
  const footLow = new THREE.Vector3();
  let fidget = fidgetPose(null);
  /** Turns a bone about one of its own axes (after the clip has posed it). */
  function turnBone(bone, axis, angle) {
    if (!bone || !(Math.abs(angle) > 1e-4)) return;
    motionQ.setFromAxisAngle(axis, angle);
    bone.quaternion.multiply(motionQ);
  }
  const armTarget = new THREE.Vector3();
  const armOffset = new THREE.Vector3();
  const armPole = new THREE.Vector3();
  const armBodyQ = new THREE.Quaternion();
  /** Put the hand at shoulder + (ox, oy, oz) in body space; the elbow bends toward the pole (body space). */
  function armTo(upper, lower, hand, ox, oy, oz, px, py, pz, weight = 1) {
    if (!upper || !lower || !hand) return;
    model.object.updateMatrixWorld(true);
    body.group.getWorldQuaternion(armBodyQ);
    upper.getWorldPosition(armTarget);
    armOffset.set(ox, oy, oz).applyQuaternion(armBodyQ);
    armTarget.add(armOffset);
    armPole.set(px, py, pz).normalize().applyQuaternion(armBodyQ);
    solveTwoBoneIK(upper, lower, hand, armTarget, { weight, pole: armPole });
  }
  function lowestFootY() {
    model.object.updateMatrixWorld(true);
    const l = leftFoot.getWorldPosition(footLow).y;
    return Math.min(l, rightFoot.getWorldPosition(footLow).y);
  }
  const lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const lookQ = new THREE.Quaternion();
  const spineEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const spineQ = new THREE.Quaternion();
  const lookVec = new THREE.Vector3();

  function applyPalette() {
    if (!model) return;
    applyAppearanceToModel(model.root, look);
    const acc = attachAccessories(model.root, look.accessory, {
      shirtColor: getOptionColor('shirt', look.shirt),
      hairColor: getOptionColor('hair', look.hair),
      shoeColor: getOptionColor('shoes', look.shoes),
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
      leftFoot = loaded.root.getObjectByName('foot_l') || null;
      rightFoot = loaded.root.getObjectByName('foot_r') || null;
      footTrackerL.reset();
      footTrackerR.reset();
      rightArmBone = upper;
      baseLeftArmScale = leftArmBone ? leftArmBone.scale.clone() : null;
      baseRightArmScale = rightArmBone ? rightArmBone.scale.clone() : null;
      headBone = loaded.root.getObjectByName('Head')
        || loaded.root.getObjectByName('head')
        || loaded.root.getObjectByName('neck02')
        || null;
      spineBone = loaded.root.getObjectByName('spine_02')
        || loaded.root.getObjectByName('spine_01')
        || loaded.root.getObjectByName('spine')
        || loaded.root.getObjectByName('Spine1')
        || loaded.root.getObjectByName('Spine')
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

  /**
   * Round 2 grounding, after the animation is posed:
   *  - shift the body so the lower foot meets its ground (sidewalk 11 cm up, a stair tread),
   *  - bend the other leg (two-bone IK) so that foot rests on its own ground (curb, next step),
   *  - report each foot landing (footsteps + puffs on the beat).
   * Feet keep their animated tilt; the shift and lifts are eased so a curb never pops.
   */
  function groundFeet(dt, ctx, opts, seated, speed) {
    if (!model || !leftThigh || !rightThigh || !leftCalf || !rightCalf || !leftFoot || !rightFoot) return;
    const groundAt = typeof ctx.groundAt === 'function' ? ctx.groundAt : null;
    const feetOn = opts.groundFeet !== false && !!groundAt && !seated;
    const ease = (rate) => 1 - Math.exp(-rate * dt);
    model.object.updateMatrixWorld(true);
    const base = body.group.position.y;
    const floorY = base + groundOffset;
    leftFoot.getWorldPosition(footPosL);
    rightFoot.getWorldPosition(footPosR);

    // Landings, from the animation itself (before any IK changes the legs).
    const plantL = footTrackerL.update(footPosL.y - floorY, moving);
    const plantR = footTrackerR.update(footPosR.y - floorY, moving);
    if (plantL) onFootPlant('L', footPosL, ctx, opts, speed);
    if (plantR) onFootPlant('R', footPosR, ctx, opts, speed);

    let wantOffset = 0;
    let wantL = 0;
    let wantR = 0;
    if (feetOn) {
      const gL = groundAt(footPosL.x, footPosL.z);
      const gR = groundAt(footPosR.x, footPosR.z);
      wantOffset = groundedRootOffset(gL, gR, base);
      // Each foot's own ground, measured from where the shifted body puts it.
      const clampShift = (v) => Math.max(-MAX_GROUND_SHIFT, Math.min(MAX_GROUND_SHIFT, v));
      wantL = clampShift(gL - (base + wantOffset));
      wantR = clampShift(gR - (base + wantOffset));
    }
    groundOffset += (wantOffset - groundOffset) * ease(14);
    footDeltaL += (wantL - footDeltaL) * ease(18);
    footDeltaR += (wantR - footDeltaR) * ease(18);
    if (!feetOn && Math.abs(footDeltaL) < 0.003 && Math.abs(footDeltaR) < 0.003) return;

    // Knees bend forward, the way the body faces.
    kneePole.set(-Math.sin(body.group.rotation.y), 0, -Math.cos(body.group.rotation.y));
    const legs = [[leftThigh, leftCalf, leftFoot, footPosL, footDeltaL], [rightThigh, rightCalf, rightFoot, footPosR, footDeltaR]];
    for (const [thigh, calf, foot, pos, delta] of legs) {
      if (Math.abs(delta) < 0.004) continue;
      foot.getWorldQuaternion(footWorldQ);
      footTarget.set(pos.x, pos.y + delta, pos.z);
      if (!solveTwoBoneIK(thigh, calf, foot, footTarget, { pole: kneePole })) continue;
      // Keep the foot's animated angle (flat on a tread, toe-off mid-stride).
      calf.getWorldQuaternion(calfWorldQ).invert();
      foot.quaternion.copy(calfWorldQ.multiply(footWorldQ));
      foot.updateWorldMatrix(false, true);
    }
  }

  /** A foot landed: remember it for the footstep sound and kick up a puff where it fits. */
  function onFootPlant(side, pos, ctx, opts, speed) {
    if (footPlants.length < 8) footPlants.push({ side, x: pos.x, z: pos.z, speed });
    if (opts.syncedSteps === false || !ctx.thirdPerson || ctx.driving) return;
    const local = body.group.worldToLocal(footTarget.set(pos.x, body.group.position.y + groundOffset + 0.04, pos.z));
    const snowy = (ctx.snowCover || 0) > 0.12 && !ctx.indoor;
    const wet = !!ctx.raining && !ctx.indoor;
    if (snowy) {
      spawnPuff({ x: local.x, y: local.y, z: local.z, vx: (Math.random() - 0.5) * 0.12, vy: 0.18, vz: 0.1,
        color: 0xf2f7ff, maxLife: 0.5, scale: 0.75, grow: 1.6 });
    } else if (wet) {
      spawnPuff({ x: local.x, y: local.y - 0.02, z: local.z, vx: (Math.random() - 0.5) * 0.2, vy: 0.32, vz: (Math.random() - 0.5) * 0.2,
        color: 0xb8c8d8, maxLife: 0.32, scale: 0.55, grow: 1.2 });
    } else if (speed > 4.2) {
      spawnPuff({ x: local.x, y: local.y, z: local.z + 0.08, vx: (Math.random() - 0.5) * 0.18, vy: 0.28, vz: 0.22,
        color: 0xcabaa2, maxLife: 0.55, scale: 0.9, grow: 2.0 });
    }
  }

  function updateRig(seconds, moved, lift, wrist, thumbPress, ctx = {}) {
    if (!model) return;
    const dt = Math.min(seconds, 0.1);
    idleClock += dt;
    if (fishTimer > 0) fishTimer = Math.max(0, fishTimer - dt);
    if (shopBagTimer > 0) shopBagTimer = Math.max(0, shopBagTimer - dt);
    if (waveTimer > 0) waveTimer = Math.max(0, waveTimer - dt);

    // Restore full arm scales before computing hand/socket world transforms.
    if (leftArmBone && baseLeftArmScale) leftArmBone.scale.copy(baseLeftArmScale);
    if (rightArmBone && baseRightArmScale) rightArmBone.scale.copy(baseRightArmScale);

    const rawSpeed = moved / Math.max(seconds, 0.001);
    const blend = Math.min(1, seconds * 8);
    smoothSpeed += (rawSpeed - smoothSpeed) * blend;
    const speed = smoothSpeed;
    // Character options (Settings > Character); missing means on.
    const opts = ctx.character || {};
    const weightOn = opts.bodyWeight !== false;
    // Detect stopping for a brief weighty settle pulse (a sprint stop always did this;
    // with "Weight when starting and stopping" a walk stop settles too, more gently).
    if (prevSpeed > 4.0 && speed < 1.35) { stopPulse = 1; stopStrength = 1; }
    else if (weightOn && prevSpeed > 1.6 && speed < 0.5 && stopPulse <= 0) { stopPulse = 1; stopStrength = 0.5; }
    prevSpeed = speed;
    if (stopPulse > 0) stopPulse = Math.max(0, stopPulse - dt * 3.8);
    if (startPulse > 0) startPulse = Math.max(0, startPulse - dt * 3.2);

    const sitting = !!ctx.sitting;
    const driving = !!ctx.driving;
    const seated = sitting || driving;
    const showThirdProps = !!ctx.thirdPerson;
    const phoneOpen = !!ctx.phoneOpen && !driving;

    // Trigger a friendly greeting wave whenever starting a conversation with an NPC.
    const talkId = ctx.talkingId || null;
    if (talkId && talkId !== lastTalkingId && !driving && !carrying) {
      waveTimer = 1.15;
    }
    lastTalkingId = talkId;

    const wasMoving = moving;
    moving = !seated && lift < 0.05 && speed > (moving ? 0.14 : 0.24);
    // A lean into the first step after standing still for a moment.
    if (moving && !wasMoving && weightOn && stillFor > 0.35) startPulse = 1;
    stillFor = moving ? 0 : stillFor + dt;
    // Walking away ends a one-off action; jobs keep you in place anyway.
    if (acting) acting.left -= seconds;
    // Always a real boolean: three.js only hides an object whose visible is exactly false,
    // so a null here once left the drink cup showing between the feet in third person.
    const busy = !!acting && acting.left > 0 && lift < 0.05 && !(moving && !acting.loop);
    if (!busy) acting = null;
    if (fpHideHold > 0) fpHideHold = Math.max(0, fpHideHold - dt);

    // Round 4 motions. Each can be switched off in Settings > Character.
    const airborne = !!ctx.airborne && !seated;
    const jump = jumpMotion.update(dt, { airborne, vy: ctx.vy, blocked: seated || opts.jumpPose === false });
    const steps = turnSteps.update(dt, {
      turnRate: ctx.turnRate,
      moving,
      blocked: seated || busy || airborne || !showThirdProps || opts.turnSteps === false
    });
    const outdoorsWet = !!ctx.raining && !ctx.indoor;
    const coldNow = !!ctx.cold && !ctx.indoor;
    const mood = opts.moods === false ? 'calm' : moodFrom({ energy: ctx.energy, hunger: ctx.hunger, clean: ctx.clean });
    const standingStill = showThirdProps && !moving && !seated && !busy && !carrying && !phoneOpen && !talkId
      && !airborne && jump.land < 0.01 && !steps.active && fishTimer <= 0 && waveTimer <= 0 && !coldNow;
    const idle = idleDirector.update(dt, { still: standingStill, mood, allowed: opts.idleFidgets !== false });
    fidget = fidgetPose(idle.name, idle.t, idle.w);
    // Arms stay with whatever they hold (umbrella, shopping bag).
    if (fidget.arms && (outdoorsWet || shopBagTimer > 0)) fidget = fidgetPose(null);
    if (busy || carrying) fpHideHold = Math.max(fpHideHold, 0.25);
    // Match stride playback 1:1 with actual ground speed so feet never slide on the road.
    const walkScale = THREE.MathUtils.clamp(speed / (model.walkSpeed || WALK_CLIP_SPEED), 0.50, 1.65);
    const runScale = THREE.MathUtils.clamp(speed / (model.runSpeed || 3.4), 0.75, 1.75);
    if (seated) {
      model.play('idle', { fade: 0.32, timeScale: 0.85 });
    } else if (busy) {
      model.play(acting.key, { fade: 0.32, timeScale: acting.rate, restart: acting.fresh });
      acting.fresh = false;
    } else if (carrying && lift < 0.05 && model.has('carry')) {
      model.play(moving && model.has('carryWalk') ? 'carryWalk' : 'carry', { fade: 0.30, timeScale: moving ? walkScale : 1 });
    } else if (moving && model.has('run') && model.runSpeed && speed > 4.2) {
      // Running (Shift): foot-matched run cadence.
      model.play('run', { fade: 0.28, timeScale: runScale });
    } else {
      model.play(moving ? 'walk' : 'idle', { fade: 0.32, timeScale: moving ? walkScale : 1 });
    }
    for (const { bone, rotation } of right.animatedPose) bone.quaternion.copy(rotation);
    model.update(seconds);
    for (const { bone, rotation } of right.animatedPose) rotation.copy(bone.quaternion);

    // 1) Smooth full-body seated pose (benches, swings, sofas, and pickup truck driver seat).
    //    With "Sit down and get up smoothly": lean, lower and rest the hands (Round 4).
    const sit = sitMotion.update(dt, { seated: sitting });
    const sitMotionOn = opts.sitMotion !== false && !driving && (sitting || sit.moving);
    let sitBend;
    if (sitMotionOn) {
      sitBlend = sit.drop;
      sitBend = sit.bend;
    } else {
      sitBlend = THREE.MathUtils.lerp(sitBlend, seated ? 1 : 0, 1 - Math.exp(-10 * dt));
      sitBend = sitBlend;
    }
    const sitLean = sitMotionOn ? sit.lean : 0;
    const sitHands = sitMotionOn && showThirdProps && !phoneOpen ? sit.hands : 0;
    // Seated drop, plus the grounding shift (set below from last frame, eased).
    model.object.position.y = (driving ? -0.34 : -0.30) * sitBlend + groundOffset + fidget.bob;
    if (sitBend > 0.01) {
      sitBendQ.setFromAxisAngle(sitAxisX, -1.35 * sitBend);
      if (leftThigh) leftThigh.quaternion.multiply(sitBendQ);
      if (rightThigh) rightThigh.quaternion.multiply(sitBendQ);
      sitBendQ.setFromAxisAngle(sitAxisX, 1.32 * sitBend);
      if (leftCalf) leftCalf.quaternion.multiply(sitBendQ);
      if (rightCalf) rightCalf.quaternion.multiply(sitBendQ);
    }
    // Sitting down, seated and getting up: the feet stay on the floor and the bent legs set
    // the height of the hips, so the body lowers onto the seat and rises from it. (The
    // fixed drop above also lowered the body on top of the lower seated eye height.)
    if (sitMotionOn && leftFoot && rightFoot) {
      model.object.position.y = groundOffset;
      const floorY = typeof ctx.groundAt === 'function'
        ? ctx.groundAt(body.group.position.x, body.group.position.z)
        : 0;
      const shift = (Number.isFinite(floorY) ? floorY : 0) + 0.075 - lowestFootY();
      model.object.position.y += Math.max(-0.9, Math.min(0.9, shift));
    }

    // 1b) Legs for the new motions: tuck in the air, squat on landing, step while turning,
    //     ease a knee when shifting weight. A landing keeps the feet on the ground.
    if (leftThigh && rightThigh && leftCalf && rightCalf && leftFoot && rightFoot && !seated) {
      const tuck = jump.tuck;
      const land = jump.land;
      const before = land > 0.005 ? lowestFootY() : 0;
      turnBone(leftThigh, sitAxisX, -(1.0 * tuck + 0.75 * land + 0.4 * steps.liftL) + fidget.thighL);
      turnBone(rightThigh, sitAxisX, -(1.0 * tuck + 0.75 * land + 0.4 * steps.liftR) + fidget.thighR);
      turnBone(leftCalf, sitAxisX, 1.5 * tuck + 1.25 * land + 0.7 * steps.liftL + fidget.calfL);
      turnBone(rightCalf, sitAxisX, 1.5 * tuck + 1.25 * land + 0.7 * steps.liftR + fidget.calfR);
      if (land > 0.005) model.object.position.y -= lowestFootY() - before;
    }

    // 2) Seated driving steering-wheel hands (react smoothly to steering input).
    const steer = THREE.MathUtils.clamp(Number(ctx.steer) || 0, -1, 1);
    if (driving && leftArmBone && rightArmBone && leftLowerArm && right.lower) {
      sitBendQ.setFromAxisAngle(sitAxisX, -0.92 - steer * 0.22);
      leftArmBone.quaternion.multiply(sitBendQ);
      sitBendQ.setFromAxisAngle(sitAxisX, -0.45);
      leftLowerArm.quaternion.multiply(sitBendQ);

      sitBendQ.setFromAxisAngle(sitAxisX, -0.92 + steer * 0.22);
      rightArmBone.quaternion.multiply(sitBendQ);
      sitBendQ.setFromAxisAngle(sitAxisX, -0.45);
      right.lower.quaternion.multiply(sitBendQ);
    }

    // 2b) Grounding: feet on the real ground (sidewalk, curb, stair treads) and landings.
    groundFeet(dt, ctx, opts, seated, speed);

    // 3) Stairs lean, turn banking, sprint stop momentum, cold shiver & low-energy slouch on spine.
    const energy = ctx.energy != null ? ctx.energy : 100;
    const climbRate = dt > 0.001 ? (ctx.moveDy || 0) / dt : 0;
    const wantStairLean = (moving && !seated)
      ? (climbRate > 0.14 ? 0.14 : (climbRate < -0.14 ? -0.08 : 0))
      : 0;
    stairLean = THREE.MathUtils.lerp(stairLean, wantStairLean, 1 - Math.exp(-8 * dt));
    const wantBank = (moving && !seated && speed > 1.8)
      ? THREE.MathUtils.clamp((ctx.turnRate || 0) * 0.032, -0.11, 0.11)
      : 0;
    bankRoll = THREE.MathUtils.lerp(bankRoll, wantBank, 1 - Math.exp(-9 * dt));

    const tiredWeight = !driving && energy < 25 ? THREE.MathUtils.clamp((25 - energy) / 25, 0, 1) : 0;
    const coldShiver = showThirdProps && !!ctx.cold && !ctx.indoor && !moving && !seated && !carrying;
    const shiverRoll = coldShiver ? Math.sin(idleClock * 24) * 0.022 : 0;
    const idleSway = (!moving && !seated && !busy) ? Math.sin(idleClock * 1.15) * 0.018 : 0;
    const stopPitch = stopPulse > 0 ? Math.sin(stopPulse * Math.PI) * 0.09 * stopStrength : 0;
    // Lean forward into the first step (positive pitch = forward, like the stair-climb lean).
    const startPitch = startPulse > 0 ? Math.sin(startPulse * Math.PI) * 0.07 : 0;
    // Moods lift or drop the chest a little; jumps and landings bend the body.
    const moodPitch = !moving && !seated ? (mood === 'happy' ? -0.025 : mood === 'hungry' ? 0.04 : 0) : 0;
    const motionPitch = sitLean + jump.tuck * 0.12 + jump.land * 0.2 + fidget.spinePitch + moodPitch;
    const totalSpinePitch = stairLean + stopPitch + startPitch + tiredWeight * 0.11 + motionPitch;
    const totalSpineRoll = bankRoll + shiverRoll + idleSway * (1 - idle.w) + fidget.spineRoll;
    if (spineBone && !rigFirstPerson && (Math.abs(totalSpinePitch) > 0.002 || Math.abs(totalSpineRoll) > 0.002)) {
      spineEuler.set(totalSpinePitch, 0, totalSpineRoll, 'YXZ');
      spineQ.setFromEuler(spineEuler);
      spineBone.quaternion.multiply(spineQ);
    }

    // 4) Head animation: NPC look-at + dialogue nods, phone look-down, driving turn glance, or organic idle glance.
    let wantYaw = 0;
    let wantPitch = 0;
    if (headBone && !rigFirstPerson) {
      if (driving) {
        wantYaw = -steer * 0.35;
        wantPitch = 0.03;
      } else if (phoneOpen && showThirdProps) {
        wantYaw = 0.06;
        wantPitch = -0.32;
      } else if (ctx.lookTarget) {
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
          // Subtle listening nod during dialogue.
          if (talkId && waveTimer <= 0) {
            const nodPhase = idleClock % 3.6;
            if (nodPhase < 0.7) wantPitch -= Math.sin((nodPhase / 0.7) * Math.PI) * 0.12;
          }
        }
      } else if (!moving && !busy) {
        // Gentle organic idle look-around + subtle tired head droop.
        wantYaw = Math.sin(idleClock * 0.42) * 0.18 * Math.max(0, Math.sin(idleClock * 0.17));
        wantPitch = -tiredWeight * 0.09 + Math.sin(idleClock * 0.65) * 0.03;
      } else if (tiredWeight > 0) {
        wantPitch = -tiredWeight * 0.08;
      }
    }
    // A fidget takes over the idle glance; turning on the spot, the head leads the turn.
    wantYaw = wantYaw * (1 - idle.w) + (ctx.lookTarget ? 0 : steps.lead);
    wantPitch *= 1 - idle.w;
    const lookAlpha = 1 - Math.exp(-8 * dt);
    lookYaw = THREE.MathUtils.lerp(lookYaw, wantYaw, lookAlpha);
    lookPitch = THREE.MathUtils.lerp(lookPitch, wantPitch, lookAlpha);
    const headYaw = lookYaw + fidget.headYaw;
    // On this body +X tips the head down, while the look sources above use "positive = up".
    const headPitch = -lookPitch + fidget.headPitch;
    if (headBone && !rigFirstPerson && (Math.abs(headYaw) > 0.005 || Math.abs(headPitch) > 0.005 || Math.abs(fidget.headRoll) > 0.005)) {
      lookEuler.set(headPitch, headYaw, fidget.headRoll, 'YXZ');
      lookQ.setFromEuler(lookEuler);
      headBone.quaternion.multiply(lookQ);
    }

    // 5) Arm poses: rain umbrella, shopping bag, cold arm-hug, fishing rod cast/reel, greeting wave & 3P phone hold.
    const holdUmbrella = showThirdProps && !!ctx.raining && !ctx.indoor && !seated && !carrying;
    const holdShopBag = showThirdProps && shopBagTimer > 0 && !seated && !carrying && !holdUmbrella;
    // Held poses place the hand with two-bone IK at a spot measured from the shoulder in body space
    // (x = the body's right, y = up, z = backward), so they read the same on every body.
    if (holdUmbrella && leftArmBone && leftLowerArm && leftHand) {
      armTo(leftArmBone, leftLowerArm, leftHand, 0.1, -0.16, -0.24, -0.6, -1, 0.3);
    } else if (holdShopBag && leftArmBone && leftLowerArm && leftHand) {
      armTo(leftArmBone, leftLowerArm, leftHand, -0.05, -0.5, -0.1, -0.4, -1, 0.4);
    } else if (coldShiver && !holdUmbrella && leftArmBone && rightArmBone && leftLowerArm && right.lower && leftHand) {
      // Arms wrapped round the chest, each hand on the other arm.
      armTo(leftArmBone, leftLowerArm, leftHand, 0.27, -0.24, -0.13, -0.5, -1, 0.2);
      armTo(rightArmBone, right.lower, right.hand, -0.27, -0.2, -0.15, 0.5, -1, 0.2);
    }

    const holdFishing = showThirdProps && fishTimer > 0 && !seated && !carrying;
    const holdHeldPhone = showThirdProps && phoneOpen && lift < 0.05 && !holdFishing && !busy;
    const waving = showThirdProps && waveTimer > 0 && !seated && !carrying && !holdFishing && !phoneOpen && !busy;

    if (holdFishing && rightArmBone && right.lower) {
      // Hand back over the shoulder, a forward flick (first 0.55s), then a steady hold & reel bob.
      const u = THREE.MathUtils.clamp(1 - fishTimer / 2.2, 0, 1);
      const lerp = THREE.MathUtils.lerp;
      let fy; let fz;
      if (u < 0.25) {
        const k = u / 0.25;
        fy = lerp(-0.2, 0.2, k);
        fz = lerp(-0.25, 0.04, k);
      } else if (u < 0.45) {
        const k = (u - 0.25) / 0.2;
        fy = lerp(0.2, -0.12, k);
        fz = lerp(0.04, -0.4, k);
      } else {
        fy = -0.12 + Math.sin(idleClock * 5) * 0.015;
        fz = -0.4;
      }
      armTo(rightArmBone, right.lower, right.hand, -0.04, fy, fz, 0.6, -1, 0.3);
    } else if (waving && rightArmBone && right.lower) {
      const w = Math.sin(Math.min(1, waveTimer / 1.15) * Math.PI);
      sitBendQ.setFromAxisAngle(sitAxisZ, -1.05 * w);
      rightArmBone.quaternion.multiply(sitBendQ);
      sitBendQ.setFromAxisAngle(sitAxisZ, (-0.75 + Math.sin(idleClock * 13) * 0.34) * w);
      right.lower.quaternion.multiply(sitBendQ);
    } else if (holdHeldPhone && rightArmBone && right.lower) {
      // Phone in front of the chest, below the chin, where the lowered head looks.
      armTo(rightArmBone, right.lower, right.hand, -0.12, -0.3, -0.26, 0.6, -1, 0.4);
    }

    // 5b) Arms for the new motions (Round 4), only on an arm that isn't already busy:
    //     balance in a jump, hands on the thighs when seated, and the idle fidgets.
    const leftFree = !holdUmbrella && !holdShopBag && !coldShiver && !carrying && !busy && !driving;
    const rightFree = !holdFishing && !waving && !holdHeldPhone && !carrying && !busy && !driving && !(lift > 0);
    if (leftArmBone && rightArmBone && leftLowerArm && right.lower) {
      const armsUp = jump.arms;
      const landArms = jump.land;
      const lx = 0.45 * armsUp + 0.3 * landArms + 0.24 * sitHands + fidget.armLX;
      const rx = 0.45 * armsUp + 0.3 * landArms + 0.24 * sitHands + fidget.armRX;
      if (leftFree) {
        turnBone(leftArmBone, sitAxisX, lx);
        turnBone(leftArmBone, sitAxisZ, 0.35 * armsUp + fidget.armLZ);
        turnBone(leftLowerArm, sitAxisX, 0.4 * armsUp + 0.3 * landArms + 0.4 * sitHands + fidget.foreL);
      }
      if (rightFree) {
        turnBone(rightArmBone, sitAxisX, rx);
        turnBone(rightArmBone, sitAxisZ, -0.35 * armsUp + fidget.armRZ);
        turnBone(right.lower, sitAxisX, 0.4 * armsUp + 0.3 * landArms + 0.4 * sitHands + fidget.foreR);
      }
    }

    // A yawn covers the mouth: aim the right hand just in front of it (two-bone IK).
    if (fidget.mouthR > 0.01 && rightFree && headBone && right.upper && right.lower && right.hand) {
      model.object.updateMatrixWorld(true);
      headBone.getWorldPosition(reachPoint);
      body.group.getWorldQuaternion(current);
      origin.set(0.03, -0.12, -0.2).applyQuaternion(current);
      reachPoint.add(origin);
      mouthPole.set(0.7, -1, -0.3).normalize().applyQuaternion(current);
      solveTwoBoneIK(right.upper, right.lower, right.hand, reachPoint, { weight: fidget.mouthR, pole: mouthPole });
    }

    // 6) Reach: bend the right arm so the hand lands on the real handle / button (two-bone IK),
    //    eased in and out over the action. Only for one-off actions with a reach point.
    if (busy && acting.reach && acting.reachWindow && !seated && !rigFirstPerson && right) {
      const frac = 1 - Math.max(0, acting.left) / Math.max(1e-3, acting.total);
      const w = reachEnvelope(frac, acting.reachWindow);
      if (w > 0.001) {
        model.object.updateMatrixWorld(true);
        // Palm stops a little short of the point so the fingers, not the wrist, touch it.
        right.upper.getWorldPosition(origin);
        reachPoint.copy(acting.reach).sub(origin);
        const len = reachPoint.length();
        reachPoint.multiplyScalar(len > 1e-4 ? Math.max(0, len - 0.08) / len : 0).add(origin);
        solveTwoBoneIK(right.upper, right.lower, right.hand, reachPoint, { weight: w * 0.92, pole: reachPole });
      }
    }

    // Refresh world matrices now that arm scales are restored and bones are posed for this frame.
    model.object.updateMatrixWorld(true);
    if (lift > 0 && !driving) {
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

    // Position 3rd-person held props cleanly in her hands.
    umbrella.visible = holdUmbrella && !!leftHand;
    if (umbrella.visible && leftHand) {
      leftHand.getWorldPosition(midHands);
      body.group.worldToLocal(midHands);
      umbrella.position.set(midHands.x, midHands.y + 0.04, midHands.z - 0.03);
    }
    shoppingBag.visible = holdShopBag && !!leftHand;
    if (shoppingBag.visible && leftHand) {
      leftHand.getWorldPosition(midHands);
      body.group.worldToLocal(midHands);
      shoppingBag.position.set(midHands.x, midHands.y + 0.02, midHands.z);
    }
    const holdDrink = !!(showThirdProps && busy && acting?.key === 'eat');
    drinkCup.visible = holdDrink;
    if (holdDrink) {
      right.hand.getWorldPosition(origin);
      body.group.worldToLocal(origin);
      drinkCup.position.set(origin.x, origin.y + 0.02, origin.z - 0.03);
    }
    fishingRod.visible = holdFishing;
    if (holdFishing) {
      right.hand.getWorldPosition(origin);
      body.group.worldToLocal(origin);
      const u = THREE.MathUtils.clamp(1 - fishTimer / 2.2, 0, 1);
      fishingRod.position.set(origin.x, origin.y, origin.z - 0.04);
      fishingRod.rotation.set(u < 0.25 ? 0.25 : -0.68, 0, 0);
    }
    heldPhone.visible = holdHeldPhone;
    if (holdHeldPhone) {
      right.hand.getWorldPosition(origin);
      body.group.worldToLocal(origin);
      heldPhone.position.set(origin.x - 0.02, origin.y + 0.05, origin.z - 0.05);
      heldPhone.rotation.set(-0.55, 0.22, 0);
    }

    // Cold-weather breath mist & sprint footstep dust/snow puffs.
    if (showThirdProps && !ctx.indoor && ctx.cold && !driving) {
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
    if (showThirdProps && moving && speed > 4.2 && !seated && opts.syncedSteps === false) {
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

  function shouldShowBasket() {
    if (!carrying) return false;
    if (acting && acting.total > 0) {
      const frac = 1 - Math.max(0, acting.left) / acting.total;
      if (acting.revealAt > 0 && frac < acting.revealAt) return false;
      if (acting.hideAt > 0 && frac >= acting.hideAt) return false;
    }
    return true;
  }

  function applyRigVisibility(show, firstPerson = false, fpActionActive = false) {
    if (!model) return false;
    const vis = !!show;
    rigShown = vis;
    rigFirstPerson = !!firstPerson;
    if (fpActionActive) fpHideHold = Math.max(fpHideHold, 0.25);
    // In first-person, hide the full-body rig completely while fpHands is visible,
    // while the camera is dipped, or during actions/carrying (plus settle buffer).
    const hideBodyForFpAction = firstPerson && (fpActionActive || fpHideHold > 0 || busyHands() || !!carrying);
    model.object.visible = vis && !hideBodyForFpAction;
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
      fishingRod.visible = false;
      shoppingBag.visible = false;
      heldPhone.visible = false;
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
    basket.visible = rigShown && !firstPerson && shouldShowBasket();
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
    /** Plays an idle fidget now (shift, watch, stretch, neck, look, yawn, tummy, scratch, bounce). */
    playFidget: (name) => idleDirector.play(name),
    /** Foot landings since the last call: [{ side: 'L'|'R', x, z, speed }]. */
    takeFootPlants() {
      if (!footPlants.length) return null;
      const out = footPlants.slice();
      footPlants.length = 0;
      return out;
    },
    /** True while the loaded body is walking or running (its feet drive the footsteps). */
    isStepping: () => !!model && !!leftFoot && moving,
    showRig(show, { firstPerson = false, fpActionActive = false } = {}) {
      return applyRigVisibility(show, firstPerson, fpActionActive);
    },
    rigSocket: socket,
    dispose() {
      disposed = true;
      if (model) { model.object.removeFromParent(); model.dispose(); }
      oldDispose();
    }
  });
}
