import * as THREE from 'three';
/**
 * Neighbourhood NPCs. Each one walks a sidewalk patrol, idles at the ends,
 * and stops to face you when you get close. A moving circle collider keeps
 * them from walking through the player.
 *
 * The body is an animated character (characterModel.js: walk / idle / talk
 * clips) once its files load; until then, or if they fail, the merged-box
 * placeholder body stands in.
 */

import { routineAt, routineStop } from '../systems/neighbourRoutine.js';
import { PLAYER_RADIUS } from '../systems/collision.js';
import { createPlaceholderBody } from './playerBody.js';
import { createContactBlob } from './contact.js';
import { surfaceHeightAt } from './street.js';
import { createCharacterModel, WALK_CLIP_SPEED } from './characterModel.js';
import { NPC_DEFS, getNpc as lookupNpc, NPC_NOTICE_RANGE, NPC_TALK_RANGE, NPC_RADIUS } from '../data/npcs.js';

function talkPrompt(name, isMobile) {
  const verb = 'talk to ' + name;
  return isMobile ? ('Tap to ' + verb) : ('Press E to ' + verb);
}

function yawToward(fromX, fromZ, toX, toZ) {
  return Math.atan2(-(toX - fromX), -(toZ - fromZ));
}

function walkYaw(dir) {
  // dir > 0 walks +x; yaw 0 looks south (-Z).
  return dir > 0 ? -Math.PI / 2 : Math.PI / 2;
}

function separateFromCircle(x, z, radius, otherX, otherZ, otherR) {
  const dx = x - otherX;
  const dz = z - otherZ;
  const min = radius + otherR;
  const d2 = dx * dx + dz * dz;
  if (d2 >= min * min) return { x, z };
  if (d2 < 1e-12) return { x: x + min, z };
  const d = Math.sqrt(d2);
  const push = (min + 1e-6 - d) / d;
  return { x: x + dx * push, z: z + dz * push };
}

export function createNpc(def, { scene, shadows = false } = {}) {
  const patrol = def.patrol || {};
  const radius = def.radius || NPC_RADIUS;
  const noticeRange = def.noticeRange || NPC_NOTICE_RANGE;
  const name = def.name || def.id;
  const x0 = patrol.x0;
  const x1 = patrol.x1;
  let z = patrol.z;
  let x = patrol.startX != null ? patrol.startX : (x0 + x1) / 2;
  let dir = 1;
  let mode = 'walk';
  let routine = 'walk';
  let idle = 0;
  let phase = 0;
  let yaw = def.stationary ? (def.stationary.yaw || 0) : walkYaw(dir);
  // What they do while paused at the end of the route ('idle' or 'phone').
  let restPose = 'idle';

  const body = createPlaceholderBody({
    scene,
    shadows,
    appearance: def.appearance,
    name: 'npc-' + def.id,
    prefix: 'npc-' + def.id,
    hideHead: false
  });
  const group = body.group;
  group.position.set(x, 0, z);
  group.rotation.y = yaw;

  // Swap in the animated character when it has loaded.
  let model = null;
  let npcHeadBone = null;
  let npcGlanceYaw = 0;
  const npcGlanceEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const npcGlanceQ = new THREE.Quaternion();
  let disposed = false;
  if (def.look) {
    createCharacterModel({ ...def.look, shadows }).then((m) => {
      if (!m) return;
      if (disposed) { m.dispose(); return; }
      model = m;
      npcHeadBone = m.root.getObjectByName('Head')
        || m.root.getObjectByName('head')
        || m.root.getObjectByName('neck02')
        || null;
      [body.shirt, body.pants, body.skin, body.head].forEach((mesh) => { if (mesh) mesh.visible = false; });
      group.add(m.object);
    });
  }

  function animate(state, seconds, timeScale = 1, player = null) {
    if (!model) return;
    model.play(state, { timeScale });
    model.update(seconds);
    // Natural head glance toward nearby passing player (within 7.5 m).
    if (npcHeadBone) {
      let wantGlance = 0;
      if (player && player.position) {
        const dx = player.position.x - x;
        const dz = player.position.z - z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.4 && dist < 7.5) {
          const toPlayer = yawToward(x, z, player.position.x, player.position.z);
          let rel = toPlayer - yaw;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          if (Math.abs(rel) < 1.35) wantGlance = THREE.MathUtils.clamp(rel, -0.65, 0.65);
        }
      }
      npcGlanceYaw = THREE.MathUtils.lerp(npcGlanceYaw, wantGlance, 1 - Math.exp(-6 * Math.min(seconds || 0.016, 0.1)));
      if (Math.abs(npcGlanceYaw) > 0.005) {
        npcGlanceEuler.set(0, npcGlanceYaw, 0, 'YXZ');
        npcGlanceQ.setFromEuler(npcGlanceEuler);
        npcHeadBone.quaternion.multiply(npcGlanceQ);
      }
    }
  }

  // A soft contact shadow under the feet (fake ambient occlusion). It is a
  // child of the body group, so it walks with the NPC; it works on mobile too.
  const blob = createContactBlob({ rx: radius * 1.1, rz: radius * 1.1, strength: 0.9 }, { shadows });
  blob.userData.baseY = 0;
  group.add(blob);

  const world = scene && scene.userData && scene.userData.colliders;
  let collider = null;
  if (world && typeof world.addTree === 'function') {
    collider = world.addTree({ id: 'npc-' + def.id, x, z, radius });
  }

  // Weather-reactive 3D umbrella (pops open over the NPC's shoulder when raining outdoors).
  const umbrellaColors = [0x9e3c34, 0x325a78, 0xc88a2e, 0x3b684d, 0x6c4a7a, 0x2c3640];
  let uHash = 0;
  for (let i = 0; i < def.id.length; i++) uHash = (uHash * 31 + def.id.charCodeAt(i)) >>> 0;
  const umbrella = new THREE.Group();
  umbrella.name = 'npc-umbrella';
  const canopyMat = new THREE.MeshStandardMaterial({
    color: umbrellaColors[uHash % umbrellaColors.length],
    roughness: 0.65,
    side: THREE.DoubleSide
  });
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0x2a2d32, roughness: 0.5, metalness: 0.5 });
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.22, 10, 1, true), canopyMat);
  canopy.position.y = 0.72;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.76, 6), shaftMat);
  shaft.position.y = 0.36;
  umbrella.add(canopy, shaft);
  umbrella.position.set(0.24, 1.24, 0.12);
  umbrella.rotation.z = -0.10;
  umbrella.visible = false;
  group.add(umbrella);

  group.userData.npcId = def.id;
  group.userData.kind = 'npc';
  group.userData.getPrompt = (isMobile) => talkPrompt(name, !!isMobile);
  group.userData.interact = (ctx) => {
    if (ctx && typeof ctx.talk === 'function') return ctx.talk(def);
    if (ctx && ctx.dialogue && typeof ctx.dialogue.open === 'function') return ctx.dialogue.open(def.id);
    return false;
  };

  const entry = {
    id: 'npc-' + def.id,
    kind: 'npc',
    object: group,
    range: def.talkRange || NPC_TALK_RANGE,
    getPoint: () => ({ x, y: 1.6, z })
  };

  if (scene) {
    if (!scene.userData) scene.userData = {};
    if (!Array.isArray(scene.userData.interactables)) scene.userData.interactables = [];
    scene.userData.interactables.push(entry);
  }

  function applyPose(bob) {
    group.position.set(x, bob, z);
    group.rotation.y = yaw;
    // Keep the blob on the pavement / road / grass, not bobbing with the walk.
    blob.position.y = surfaceHeightAt(x, z) - bob;
    if (collider) {
      collider.x = x;
      collider.z = z;
    }
  }

  function moveTo(nextX, nextZ, player) {
    let nx = nextX;
    let nz = nextZ;
    if (world && typeof world.resolveMove === 'function') {
      const step = world.resolveMove(x, z, nx - x, nz - z, radius, {
        skipId: collider && collider.id,
        record: false
      });
      nx = step.x;
      nz = step.z;
    }
    if (player && player.position) {
      const sep = separateFromCircle(
        nx, nz, radius,
        player.position.x, player.position.z,
        player.radius || PLAYER_RADIUS
      );
      nx = sep.x;
      nz = sep.z;
    }
    x = nx;
    z = nz;
  }

  function followRoutine(stop, seconds, player) {
    const dx = stop.x - x;
    const dz = stop.z - z;
    const distance = Math.hypot(dx, dz);
    const speed = patrol.speed || 0.8;
    if (distance > 0.025) {
      const fraction = Math.min(1, speed * seconds / distance);
      yaw = yawToward(x, z, stop.x, stop.z);
      moveTo(x + dx * fraction, z + dz * fraction, player);
      mode = 'commute';
      phase += seconds * speed * 10;
      applyPose(model ? 0 : Math.abs(Math.sin(phase)) * 0.04);
      animate('walk', seconds, speed / (model?.walkSpeed || WALK_CLIP_SPEED));
      return;
    }
    mode = 'rest';
    phase = 0;
    applyPose(0);
    animate(routine === 'home' ? 'idle' : 'phone', seconds);
  }

  function locationHint() {
    if (def.locationHint) return def.locationHint;
    if (!def.routine) return '';
    const { home, homeLabel, sidewalk } = def.routine;
    if (Math.hypot(x - home.x, z - home.z) < 0.3) return `Look by the ${homeLabel}.`;
    if (routine === 'home') return `Look along the ${sidewalk} toward the ${homeLabel}.`;
    return `Look along the ${sidewalk}.`;
  }

  let walkTarget = null;
  let waitingAtDoor = false;
  // `via` lists points to pass through first ({x, z}), so a scripted walk can follow the
  // sidewalk around street furniture instead of cutting a straight line into it.
  function walkTo(tx, tz, { speed = 1.05, endYaw = null, holdUntilTalked = false, onArrive = null, via = null } = {}) {
    waitingAtDoor = false;
    const legs = Array.isArray(via) ? via.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z)) : [];
    walkTarget = { x: tx, z: tz, speed, endYaw, holdUntilTalked, onArrive, via: legs, stuckFor: 0 };
  }

  function update(dt, ctx = {}) {
    routine = routineAt(def, ctx.minutes, ctx.raining);
    // Open umbrella when raining outdoors (skip indoor shop clerks like Vince/Hank/Maya/Dottie).
    const indoorNpc = !!def.indoor || (def.stationary && Math.abs(z) > 10.5 && x > -28 && x < 40);
    umbrella.visible = !!ctx.raining && !indoorNpc;
    const player = ctx.player;
    const talking = ctx.talkingId === def.id;
    if (talking && waitingAtDoor) waitingAtDoor = false;
    const seconds = Math.max(0, Number(dt) || 0);
    const px = player && player.position ? player.position.x : null;
    const pz = player && player.position ? player.position.z : null;

    // Scripted walk-aside or visit destination (e.g. Rita stepping off the path, or Sam walking up to knock).
    if (walkTarget && !talking) {
      const leg = walkTarget.via && walkTarget.via.length ? walkTarget.via[0] : walkTarget;
      const dx = leg.x - x;
      const dz = leg.z - z;
      const distance = Math.hypot(dx, dz);
      const speed = walkTarget.speed || 1.05;
      if (leg !== walkTarget && distance <= 0.25) {
        walkTarget.via.shift();
        walkTarget.stuckFor = 0;
        return;
      }
      if (distance > 0.08) {
        const fraction = Math.min(1, (speed * seconds) / distance);
        yaw = yawToward(x, z, leg.x, leg.z);
        const bx = x;
        const bz = z;
        moveTo(x + dx * fraction, z + dz * fraction, player);
        // Blocked (by something solid, not the player standing in the way): skip to the
        // next point after a moment rather than walking on the spot forever.
        const blockedByPlayer = px != null && Math.hypot(px - x, pz - z) < 1.0;
        const progressed = Math.hypot(x - bx, z - bz) > speed * seconds * 0.25;
        walkTarget.stuckFor = progressed || blockedByPlayer ? 0 : walkTarget.stuckFor + seconds;
        if (walkTarget.stuckFor > 1.2 && leg !== walkTarget) {
          walkTarget.via.shift();
          walkTarget.stuckFor = 0;
        }
        mode = 'walk';
        phase += seconds * speed * 10;
        applyPose(model ? 0 : Math.abs(Math.sin(phase)) * 0.04);
        animate('walk', seconds, speed / (model?.walkSpeed || WALK_CLIP_SPEED), player);
        return;
      }
      x = walkTarget.x;
      z = walkTarget.z;
      if (walkTarget.endYaw != null) {
        yaw = walkTarget.endYaw;
        if (def.stationary) def.stationary = { ...def.stationary, yaw: walkTarget.endYaw };
      }
      const arriveCb = walkTarget.onArrive;
      waitingAtDoor = !!walkTarget.holdUntilTalked;
      walkTarget = null;
      mode = 'idle';
      phase = 0;
      applyPose(0);
      animate('idle', seconds, 1, player);
      if (typeof arriveCb === 'function') arriveCb();
      return;
    }

    if (waitingAtDoor && !talking) {
      mode = 'idle';
      phase = 0;
      applyPose(0);
      animate('idle', seconds, 1, player);
      return;
    }

    const close = talking || (px != null && Math.hypot(px - x, pz - z) <= noticeRange);

    if (close && px != null) {
      mode = 'notice';
      yaw = yawToward(x, z, px, pz);
      phase = 0;
      moveTo(x, z, player);
      applyPose(0);
      animate(talking ? 'talk' : 'idle', seconds);
      return;
    }

    if (def.stationary) {
      yaw = def.stationary.yaw || 0;
      phase = 0;
      applyPose(0);
      animate('idle', seconds, 1, player);
      return;
    }

    const stop = routineStop(def, routine, { x, z });
    if (stop) {
      followRoutine(stop, seconds, player);
      return;
    }

    if (mode === 'notice' || mode === 'rest' || mode === 'commute') mode = 'walk';

    if (mode === 'idle') {
      idle -= seconds;
      if (idle <= 0) mode = 'walk';
    }

    if (mode === 'walk') {
      const targetX = dir > 0 ? x1 : x0;
      const speed = patrol.speed || 0.8;
      const step = speed * seconds;
      const remain = targetX - x;
      yaw = walkYaw(dir);
      if (Math.abs(remain) <= Math.max(step, 0.02)) {
        moveTo(targetX, z, player);
        if (Math.abs(x - targetX) <= 0.04) {
          x = targetX;
          mode = 'idle';
          idle = patrol.idle || 2.5;
          dir = -dir;
          restPose = Math.random() < 0.25 ? 'phone' : 'idle';
        }
        phase = 0;
      } else {
        moveTo(x + Math.sign(remain) * step, z, player);
        phase += seconds * (speed * 10);
      }
    }

    // The walk clip has its own bob; only the placeholder body needs the fake one.
    const bob = !model && mode === 'walk' ? Math.abs(Math.sin(phase)) * 0.04 : 0;
    applyPose(bob);
    const walking = mode === 'walk';
    animate(walking ? 'walk' : restPose, seconds, walking ? (patrol.speed || 0.8) / (model?.walkSpeed || WALK_CLIP_SPEED) : 1, player);
  }

  function dispose() {
    disposed = true;
    if (model) { group.remove(model.object); model.dispose(); model = null; }
    if (world && collider && typeof world.remove === 'function') world.remove(collider.id);
    if (scene && Array.isArray(scene.userData.interactables)) {
      scene.userData.interactables = scene.userData.interactables.filter((e) => e !== entry);
    }
    group.remove(blob);
    blob.geometry.dispose();
    body.dispose();
  }

  applyPose(0);

  const waveAxis = new THREE.Vector3(0, 0, 1);
  const waveOffset = new THREE.Quaternion();
  let waveBones;
  function wave(weight, time) {
    if (!model || !weight) return;
    waveBones ??= ['upperarm_r', 'lowerarm_r'].map(name => model.root.getObjectByName(name));
    waveBones[0]?.quaternion.multiply(waveOffset.setFromAxisAngle(waveAxis, -0.82 * weight));
    waveBones[1]?.quaternion.multiply(waveOffset.setFromAxisAngle(waveAxis, (-0.9 + Math.sin(time * 11) * 0.35) * weight));
  }

  return {
    def,
    body,
    group,
    entry,
    collider,
    update,
    walkTo,
    locationHint,
    wave,
    dispose,
    get id() { return def.id; },
    get name() { return name; },
    get mode() { return mode; },
    get hasModel() { return !!model; },
    get position() { return { x, y: group.position.y, z }; },
    get yaw() { return yaw; },
    get radius() { return radius; }
  };
}

export function createNpcs({ scene, shadows = false, defs = NPC_DEFS } = {}) {
  const list = [];
  const source = defs || NPC_DEFS;
  for (let i = 0; i < source.length; i++) {
    if (source[i]) list.push(createNpc(source[i], { scene, shadows }));
  }
  if (scene) {
    if (!scene.userData) scene.userData = {};
    scene.userData.npcs = list;
  }
  function update(dt, ctx) {
    for (let i = 0; i < list.length; i++) list[i].update(dt, ctx);
  }
  function get(id) {
    for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function dispose() {
    for (let i = 0; i < list.length; i++) list[i].dispose();
    list.length = 0;
    if (scene && scene.userData && scene.userData.npcs === list) scene.userData.npcs = [];
  }
  return { list, update, get, dispose };
}

export { lookupNpc as getNpc };
