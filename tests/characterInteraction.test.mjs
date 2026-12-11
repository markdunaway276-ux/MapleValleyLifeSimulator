import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./helpers/threeHook.mjs', import.meta.url));

const THREE = await import('three');
const { solveTwoBoneIK, reachEnvelope } = await import('../src/systems/ik.js');
const { interactionAnchor, doorHandlePoint, STAND_DISTANCE, STAND_SLACK } = await import('../src/systems/interactAnchor.js');
const { createApproach, hasMoveInput, pathIsClear, APPROACH_TIMEOUT } = await import('../src/systems/approach.js');
const { createAttention, attentionScore, ATTENTION } = await import('../src/systems/attention.js');
const { createSettings, normalizeSettings, SETTINGS_DEFAULTS, SETTINGS_KEY } = await import('../src/systems/settings.js');
const { createHingedDoor } = await import('../src/systems/doors.js');
const { createPlayer } = await import('../src/core/player.js');
const { ACTIONS, createPlayerActions } = await import('../src/systems/playerActions.js');
const { reachEnvelope: envelope } = await import('../src/systems/ik.js');

// --- Round 0: two-bone IK -------------------------------------------------

function arm() {
  const root = new THREE.Group();
  root.position.set(2, 0, -3);
  root.rotation.y = 0.6;
  const upper = new THREE.Bone();
  upper.position.set(0, 1.4, 0);
  upper.rotation.set(0.25, 0.1, -0.35);
  const lower = new THREE.Bone();
  lower.position.set(0, -0.29, 0);
  lower.rotation.set(-0.6, 0, 0.1);
  const hand = new THREE.Bone();
  hand.position.set(0, -0.26, 0);
  root.add(upper);
  upper.add(lower);
  lower.add(hand);
  root.updateMatrixWorld(true);
  return { root, upper, lower, hand };
}
const world = (o) => o.getWorldPosition(new THREE.Vector3());

test('two-bone IK puts the hand exactly on any reachable point', () => {
  let rng = 7;
  const random = () => ((rng = (rng * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 200; i++) {
    const a = arm();
    const shoulder = world(a.upper);
    const dir = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    const target = shoulder.clone().addScaledVector(dir, 0.06 + random() * 0.46);
    assert.equal(solveTwoBoneIK(a.upper, a.lower, a.hand, target), true);
    assert.ok(world(a.hand).distanceTo(target) < 1e-4, `miss ${world(a.hand).distanceTo(target)}`);
  }
});

test('two-bone IK keeps bone lengths, points at far targets, and blends by weight', () => {
  const a = arm();
  const lenUpper = world(a.upper).distanceTo(world(a.lower));
  const far = world(a.upper).add(new THREE.Vector3(0, 0, -3));
  solveTwoBoneIK(a.upper, a.lower, a.hand, far);
  assert.ok(Math.abs(world(a.upper).distanceTo(world(a.lower)) - lenUpper) < 1e-6);
  const dir = world(a.hand).sub(world(a.upper)).normalize();
  assert.ok(dir.z < -0.999, 'arm points straight at a target out of reach');

  const b = arm();
  const start = world(b.hand);
  const target = world(b.upper).add(new THREE.Vector3(0.2, 0.1, -0.3));
  const before = b.upper.quaternion.clone();
  assert.equal(solveTwoBoneIK(b.upper, b.lower, b.hand, target, { weight: 0 }), false);
  assert.ok(b.upper.quaternion.equals(before), 'weight 0 changes nothing');
  solveTwoBoneIK(b.upper, b.lower, b.hand, target, { weight: 0.5 });
  const half = world(b.hand);
  assert.ok(half.distanceTo(target) < start.distanceTo(target), 'half weight moves part way');
  assert.ok(half.distanceTo(target) > 1e-3, 'half weight does not snap all the way');
});

test('reach envelope eases in, holds and eases out', () => {
  const w = [0.1, 0.3, 0.6, 0.9];
  assert.equal(reachEnvelope(0, w), 0);
  assert.equal(reachEnvelope(0.1, w), 0);
  assert.ok(reachEnvelope(0.2, w) > 0 && reachEnvelope(0.2, w) < 1);
  assert.equal(reachEnvelope(0.45, w), 1);
  assert.ok(reachEnvelope(0.75, w) > 0 && reachEnvelope(0.75, w) < 1);
  assert.equal(reachEnvelope(0.95, w), 0);
  assert.equal(reachEnvelope(0.5, null), 0);
});

// --- Round 0: interaction anchors ----------------------------------------

function doorAt() {
  const scene = new THREE.Scene();
  const door = createHingedDoor({ width: 1, height: 2.1 });
  door.position.set(0, 0, 0); // hinge at x=0, slab along +x, faces +z (the street)
  scene.add(door);
  scene.updateMatrixWorld(true);
  return { scene, door };
}

test('door anchor: hand on the handle (latch side, ~1 m up) on your side; stand squared up in front', () => {
  const { scene, door } = doorAt();
  const outside = new THREE.Vector3(0.4, 1.6, 2.2);
  const a = interactionAnchor(door, outside, { scene });
  assert.equal(a.kind, 'door');
  assert.ok(a.hand.x > 0.8 && a.hand.x < 1, 'handle near the free edge');
  assert.ok(Math.abs(a.hand.y - 0.98) < 0.01, 'handle height');
  assert.ok(a.hand.z > 0, 'handle on the outside face');
  assert.ok(a.stand, 'steps up from 2 m');
  assert.ok(Math.abs(a.stand.x - a.hand.x) < 1e-6, 'lined up with the handle');
  assert.ok(Math.abs(a.stand.z - (a.hand.z + STAND_DISTANCE.door)) < 1e-6);

  const inside = interactionAnchor(door, new THREE.Vector3(0.5, 1.6, -1.8), { scene });
  assert.ok(inside.hand.z < 0, 'handle on the inside face when inside');
  assert.ok(inside.stand.z < 0, 'stands inside');
  assert.ok(doorHandlePoint(door, new THREE.Vector3(0, 0, -1)).z < 0);
});

test('generic anchor: steps along the line to the item, not when already close, and respects overrides', () => {
  const scene = new THREE.Scene();
  const item = new THREE.Object3D();
  item.position.set(5, 1, 0);
  scene.add(item);
  scene.updateMatrixWorld(true);

  const far = interactionAnchor(item, new THREE.Vector3(7, 1.6, 0), { scene });
  assert.equal(far.kind, 'thing');
  assert.ok(Math.abs(far.stand.x - (5 + STAND_DISTANCE.default)) < 1e-6);
  assert.ok(Math.abs(far.stand.z) < 1e-6);
  assert.equal(far.look.x, far.hand.x);

  const close = interactionAnchor(item, new THREE.Vector3(5 + STAND_DISTANCE.default + STAND_SLACK * 0.5, 1.6, 0), { scene });
  assert.equal(close.stand, null, 'already in reach: no step');

  item.userData.anchor = { stand: false };
  assert.equal(interactionAnchor(item, new THREE.Vector3(7, 1.6, 0), { scene }).stand, null);
  item.userData.anchor = { hand: { x: 5, y: 1.2, z: 0.3 }, look: () => ({ x: 5, y: 1.7, z: 0 }), standDistance: 1 };
  const custom = interactionAnchor(item, new THREE.Vector3(7, 1.6, 0.3), { scene });
  assert.equal(custom.hand.z, 0.3);
  assert.equal(custom.look.y, 1.7);
  assert.ok(Math.abs(custom.stand.x - 6) < 1e-6);
});

test('anchors use the interactables entry point, sit NPCs at head height, and never step for seats or the car', () => {
  const scene = new THREE.Scene();
  const pile = new THREE.Object3D();
  pile.position.set(0, 0.01, 0);
  const npc = new THREE.Group();
  npc.position.set(10, 0, 0);
  npc.userData.kind = 'npc';
  const seat = new THREE.Object3D();
  seat.position.set(-4, 0.4, 0);
  const car = new THREE.Object3D();
  car.position.set(0, 0.5, 6);
  scene.add(pile, npc, seat, car);
  scene.updateMatrixWorld(true);
  scene.userData.interactables = [
    { id: 'pile', object: pile, getPoint: () => ({ x: 0.2, y: 0.25, z: 0.1 }) },
    { id: 'seat', kind: 'sit', object: seat },
    { id: 'car', kind: 'car', object: car }
  ];
  const p = interactionAnchor(pile, new THREE.Vector3(2, 1.6, 0), { scene });
  assert.equal(p.hand.x, 0.2);
  assert.ok(Math.abs(p.stand.x - (0.2 + STAND_DISTANCE.ground * Math.cos(Math.atan2(-0.1, 1.8)))) < 0.01, 'ground items: stand closer');

  const n = interactionAnchor(npc, new THREE.Vector3(13, 1.6, 0), { scene });
  assert.equal(n.kind, 'npc');
  assert.ok(n.look.y > 1.4 && n.look.y < 1.7, 'look at their face');
  assert.ok(Math.abs(n.stand.x - (10 + STAND_DISTANCE.npc)) < 1e-6, 'talking distance');

  assert.equal(interactionAnchor(seat, new THREE.Vector3(-1, 1.6, 0), { scene }).stand, null);
  assert.equal(interactionAnchor(car, new THREE.Vector3(0, 1.6, 9), { scene }).stand, null);
});

// --- Round 1: stepping up ---------------------------------------------------

function fakePlayer(x = 0, z = 0) {
  return { position: new THREE.Vector3(x, 1.6, z), keys: {}, joystickX: 0, joystickY: 0, autoMove: null };
}

test('approach steers toward the spot, then acts once on arrival', () => {
  const player = fakePlayer();
  const approach = createApproach({ player });
  let arrived = 0;
  approach.start({ x: 1, z: 0 }, { onArrive: () => { arrived++; } });
  assert.equal(approach.update(0.016), true);
  assert.ok(player.autoMove && player.autoMove.x > 0.99, 'steers toward +x');
  for (let i = 0; i < 200 && approach.isActive(); i++) {
    player.position.x += Math.max(0, player.autoMove.x) * player.autoMove.speed * 0.016;
    approach.update(0.016);
  }
  assert.equal(arrived, 1);
  assert.equal(player.autoMove, null, 'hands control back');
  assert.ok(Math.abs(player.position.x - 1) < 0.1);
});

test('approach: a movement key cancels without acting; getting stuck or timing out still acts', () => {
  const p1 = fakePlayer();
  const a1 = createApproach({ player: p1 });
  let acted = 0;
  let cancelled = 0;
  a1.start({ x: 1, z: 0 }, { onArrive: () => acted++, onCancel: () => cancelled++ });
  a1.update(0.016);
  p1.keys.back = true;
  assert.equal(hasMoveInput(p1), true);
  a1.update(0.016);
  assert.equal(acted, 0);
  assert.equal(cancelled, 1);
  assert.equal(p1.autoMove, null);

  const p2 = fakePlayer();
  const a2 = createApproach({ player: p2 });
  a2.start({ x: 1, z: 0 }, { onArrive: () => acted++ });
  for (let i = 0; i < 40 && a2.isActive(); i++) a2.update(0.016); // never moves: a wall
  assert.equal(acted, 1, 'stuck: acts from where it got to');

  const p3 = fakePlayer();
  const a3 = createApproach({ player: p3 });
  a3.start({ x: 50, z: 0 }, { onArrive: () => acted++ });
  let t = 0;
  while (a3.isActive() && t < 5) { p3.position.x += 0.03; a3.update(0.05); t += 0.05; }
  assert.equal(acted, 2);
  assert.ok(t <= APPROACH_TIMEOUT + 0.06);

  const p4 = fakePlayer();
  const a4 = createApproach({ player: p4, canContinue: () => false });
  a4.start({ x: 1, z: 0 }, { onArrive: () => acted++ });
  a4.update(0.016);
  assert.equal(a4.isActive(), false, 'a menu or the car stops it');
  assert.equal(acted, 2);
});

test('pathIsClear refuses a walk-up through a counter', () => {
  const wall = { minX: 0.5, maxX: 0.7, minZ: -1, maxZ: 1 };
  const world = { overlaps: (x, z, r) => x + r > wall.minX && x - r < wall.maxX && z + r > wall.minZ && z - r < wall.maxZ };
  assert.equal(pathIsClear(world, { x: 0, z: 0 }, { x: 1.5, z: 0 }, 0.3), false);
  assert.equal(pathIsClear(world, { x: 0, z: 0 }, { x: 0, z: 1.5 }, 0.15), true);
  assert.equal(pathIsClear(null, { x: 0, z: 0 }, { x: 9, z: 0 }), true);
});

test('the real player walks to an autoMove spot with its normal walk', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const player = createPlayer(camera, scene);
  player.position.set(0, 1.6, 0);
  const approach = createApproach({ player });
  let arrived = false;
  approach.start({ x: 0, z: -1.2 }, { onArrive: () => { arrived = true; } });
  for (let i = 0; i < 120 && !arrived; i++) {
    approach.update(1 / 60);
    player.update(1 / 60);
  }
  for (let i = 0; i < 20; i++) player.update(1 / 60); // brake to a stop
  assert.equal(arrived, true);
  assert.ok(Math.abs(player.position.z + 1.2) < 0.12, `ended at z=${player.position.z}`);
  assert.equal(player.running, false, 'walks, never runs');
});

// --- Round 1: looking around ------------------------------------------------

test('attention glances at what is in front, ignores what is behind, and rests between glances', () => {
  const body = { x: 0, z: 0, yaw: 0 }; // facing -z
  const ahead = { id: 'sam', x: 0.5, y: 1.5, z: -4, interest: 1 };
  const behind = { id: 'dog', x: 0, y: 0.3, z: 3, interest: 1 };
  assert.ok(attentionScore(ahead, 0, 0, 0) > 0);
  assert.equal(attentionScore(behind, 0, 0, 0), 0);
  assert.equal(attentionScore({ ...ahead, z: -40 }, 0, 0, 0), 0, 'too far');

  const att = createAttention({ random: () => 0.5 });
  const first = att.update(0.016, body, [behind, ahead]);
  assert.deepEqual(first, { x: 0.5, y: 1.5, z: -4 });
  assert.equal(att.current, 'sam');
  let looked = 0;
  let t = 0;
  while (att.update(0.1, body, [ahead]) && t < 10) { looked += 0.1; t += 0.1; }
  const dwellMid = (ATTENTION.dwell[0] + ATTENTION.dwell[1]) / 2;
  assert.ok(Math.abs(looked - dwellMid) < 0.25, `glance lasted ${looked}`);
  assert.equal(att.update(0.1, body, [ahead]), null, 'then looks ahead for a moment');
  assert.equal(att.update(0.016, body, [behind]), null, 'never turns to something behind');
});

test('attention follows a passing car while it holds the eye, but not forever', () => {
  const att = createAttention({ random: () => 0 });
  const body = { x: 0, z: 0, yaw: 0 };
  const car = { id: 'car', x: -6, y: 1, z: -6, interest: 0.8, hold: true };
  assert.ok(att.update(0.016, body, [car]));
  let t = 0;
  while (t < ATTENTION.maxHold - 0.2) { car.x += 0.1; t += 0.1; assert.ok(att.update(0.1, body, [car]), `still watching at ${t}`); }
  let released = false;
  for (let i = 0; i < 10; i++) if (!att.update(0.1, body, [car])) { released = true; break; }
  assert.ok(released, 'lets go after maxHold');
});

// --- Round 0: settings --------------------------------------------------------

test('character settings default on, survive old saved settings, and persist', () => {
  const ALL_ON = { walkUp: true, handReach: true, headLook: true, groundFeet: true, syncedSteps: true, bodyWeight: true,
    cameraSlide: true, autoShoulder: true, leftShoulder: false,
    turnSteps: true, jumpPose: true, sitMotion: true, idleFidgets: true, moods: true,
    rustle: true, splashes: true, footprints: true, doorPush: true, weatherGround: true };
  assert.deepEqual(SETTINGS_DEFAULTS.character, ALL_ON);
  const old = normalizeSettings({ sensitivity: 1.4, quality: 'low' }); // stored before this update
  assert.deepEqual(old.character, ALL_ON);
  assert.equal(old.sensitivity, 1.4);
  assert.deepEqual(normalizeSettings({ character: { walkUp: 'yes', headLook: false } }).character,
    { ...ALL_ON, headLook: false });

  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const s = createSettings({ storage });
  s.set({ character: { walkUp: false } });
  assert.deepEqual(s.get().character, { ...ALL_ON, walkUp: false });
  assert.equal(JSON.parse(store.get(SETTINGS_KEY)).character.walkUp, false);
  s.set({ volume: { master: 0.5 } });
  assert.equal(s.get().character.walkUp, false, 'other changes keep it');
  assert.equal(createSettings({ storage }).get().character.walkUp, false, 'reloads');
  s.reset();
  assert.equal(s.get().character.walkUp, true);
});

// --- Round 1: first-person hands reach ------------------------------------------

test('reaching actions declare a touch time inside their reach window', () => {
  const reaching = Object.entries(ACTIONS).filter(([, d]) => d.reach);
  assert.ok(reaching.length >= 6);
  for (const [name, d] of reaching) {
    const [s, f0, f1, e] = d.reach.window;
    assert.ok(s < f0 && f0 <= f1 && f1 < e && e <= 1, name);
    assert.ok(d.reach.at >= s && d.reach.at <= e, name);
    assert.equal(envelope(d.reach.at, d.reach.window) > 0, true, name);
  }
  for (const name of ['openDoor', 'closeDoor', 'press', 'knock', 'grab']) assert.ok(ACTIONS[name].reach, name);
});

test('first-person press moves the hand toward the real button and back', () => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.6, 0);
  camera.updateMatrixWorld(true);
  const actions = createPlayerActions({ camera });
  const armR = actions.rig.getObjectByName('fp-arm-R');
  const handAt = (reach, t) => {
    actions.play('press', reach ? { reach } : {});
    const frames = Math.round((ACTIONS.press.duration * t) / 0.01);
    for (let i = 0; i < frames; i++) actions.update(0.01);
    const p = armR.position.clone();
    actions.stop();
    for (let i = 0; i < 30; i++) actions.update(0.1);
    return p;
  };
  const t = ACTIONS.press.reach.at;
  const keyed = handAt(null, t);
  // A button down and to the left of where the keyed press goes.
  const button = new THREE.Vector3(-0.1, 1.6 - 0.35, -0.6);
  const reached = handAt(button, t);
  assert.ok(reached.x < keyed.x - 0.05, 'moves left toward the button');
  assert.ok(reached.y < keyed.y - 0.05, 'and down');
  assert.ok(reached.distanceTo(keyed) <= 0.3 + 1e-6, 'never more than the max shift');
  const end = handAt(button, 0.999);
  const endKeyed = handAt(null, 0.999);
  assert.ok(end.distanceTo(endKeyed) < 1e-3, 'back to the normal pose at the end');
});
