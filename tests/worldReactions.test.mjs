// Run from the repo root with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./helpers/threeHook.mjs', import.meta.url));

const THREE = await import('three');
const { updateDoors, toggleDoor, doorSwingSpeed, DOOR_OPEN_ANGLE, DOOR_ANIM_SPEED } = await import('../src/systems/doors.js');
const { createWorldReactions, createStepCounter, inPuddle, REACT } = await import('../src/world/worldReactions.js');

const DT = 1 / 60;

function doorAt() {
  const d = new THREE.Group();
  d.userData = { isDoor: true, open: false };
  return d;
}
function swingTime(pushSpeed) {
  const door = doorAt();
  toggleDoor(door);
  let t = 0;
  let thuds = 0;
  while (door.rotation.y !== DOOR_OPEN_ANGLE && t < 3) {
    thuds += updateDoors([door], DT, { pushSpeed }).length;
    t += DT;
  }
  return { t, thuds, door };
}

test('doors swing at the pace they were pushed; a run bounces them off the stop', () => {
  const still = swingTime(0);
  const walk = swingTime(1.6);
  const run = swingTime(5.5);
  assert.ok(still.t > walk.t && walk.t > run.t, `${still.t} > ${walk.t} > ${run.t}`);
  assert.ok(still.t > 0.25 && still.t < 0.5);
  assert.ok(run.t < 0.16);
  assert.equal(still.thuds, 0, 'a gentle push stops softly');
  assert.equal(run.thuds, 1, 'a run hits the stop');
  // The bounce swings back a little, then settles exactly open.
  let back = 0;
  for (let i = 0; i < 40; i++) { updateDoors([run.door], DT, { pushSpeed: 0 }); back = Math.max(back, run.door.rotation.y - DOOR_OPEN_ANGLE); }
  assert.ok(back > 0.05, 'swings back off the stop');
  assert.equal(run.door.rotation.y, DOOR_OPEN_ANGLE);
  assert.ok(doorSwingSpeed(100) <= 16);
});

test('without a push speed doors swing exactly as before', () => {
  const door = doorAt();
  toggleDoor(door);
  updateDoors([door], 0.1);
  assert.ok(Math.abs(door.rotation.y - (-DOOR_ANIM_SPEED * 0.1)) < 1e-9);
  updateDoors([door], 1);
  assert.equal(door.rotation.y, DOOR_OPEN_ANGLE);
  assert.deepEqual(updateDoors([door], 0.1), []);
});

test('walking counts steps on alternate feet either side of the path', () => {
  const c = createStepCounter();
  const steps = [];
  let x = 0;
  for (let i = 0; i < 200; i++) { const s = c.update(x, 0, -0.02, 0); x -= 0.02; if (s) steps.push(s); }
  assert.equal(steps.length, Math.floor(4 / REACT.stepLength));
  assert.deepEqual(steps.slice(0, 3).map((s) => s.side), ['R', 'L', 'R']);
  assert.ok(steps.every((s) => Math.abs(Math.abs(s.z) - REACT.footSpacing) < 1e-9));
  assert.notEqual(Math.sign(steps[0].z), Math.sign(steps[1].z));
});

function world() {
  const scene = new THREE.Scene();
  // A porch shrub (instanced) and a garden plant (a mesh).
  const shrubs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshStandardMaterial(), 5);
  for (let i = 0; i < 5; i++) shrubs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(2, 0.15, 0));
  shrubs.userData.rustleSpots = [{ x: 2, z: 0, r: 0.3, indices: [0, 1, 2, 3, 4] }];
  scene.add(shrubs);
  const plant = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: 0x447744 }));
  plant.position.set(-2, 0.2, 0);
  plant.userData.rustle = true;
  scene.add(plant);
  // A puddle like livingWorld.js makes.
  const puddles = new THREE.Group();
  puddles.name = 'rain-puddles';
  const pm = new THREE.Mesh(new THREE.CircleGeometry(1, 12), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.6 }));
  pm.rotation.x = -Math.PI / 2;
  pm.scale.set(2, 0.8, 1);
  pm.position.set(0, 0.03, 6);
  puddles.add(pm);
  scene.add(puddles);
  const played = [];
  const reactions = createWorldReactions(scene, { quality: { shadows: true } });
  reactions.rescan();
  return { scene, shrubs, plant, pm, played, reactions, sfx: { play: (n) => played.push(n) } };
}

function walk(w, from, to, seconds, extra = {}) {
  const n = Math.round(seconds / DT);
  const p = new THREE.Vector3(from[0], 1.6, from[1]);
  for (let i = 0; i < n; i++) {
    const nx = from[0] + (to[0] - from[0]) * (i + 1) / n;
    const nz = from[1] + (to[1] - from[1]) * (i + 1) / n;
    const dx = nx - p.x;
    const dz = nz - p.z;
    p.set(nx, 1.6, nz);
    w.reactions.update(DT, { position: p, dx, dz, speed: Math.hypot(dx, dz) / DT, sfx: w.sfx, yaw: 0, ...extra });
  }
  return p;
}

test('puddles are ellipses in the ground', () => {
  const w = world();
  assert.equal(inPuddle(w.pm, 1.8, 6), true);
  assert.equal(inPuddle(w.pm, 0, 6.9), false, 'the puddle is narrow across');
  assert.equal(inPuddle(w.pm, 2.2, 6), false);
});

test('brushing past bushes shakes them, drops leaves and rustles, then they settle', () => {
  const w = world();
  assert.equal(w.reactions.rustlers.length, 2);
  const before = new THREE.Matrix4();
  w.shrubs.getMatrixAt(2, before);
  walk(w, [2, -2], [2, 2], 2.5);
  const d = w.reactions.debug();
  assert.ok(w.played.includes('rustle'));
  assert.ok(d.leaves > 0 || d.shaking > 0);
  walk(w, [-2, -2], [-2, 2], 2.5);
  assert.ok(w.played.filter((n) => n === 'rustle').length >= 2);
  // Standing well away, everything settles back exactly.
  walk(w, [0, 3], [0, 3.01], 4);
  assert.equal(w.reactions.debug().shaking, 0);
  const after = new THREE.Matrix4();
  w.shrubs.getMatrixAt(2, after);
  assert.ok(after.elements.every((v, i) => Math.abs(v - before.elements[i]) < 1e-6));
  // Switched off: nothing.
  const off = world();
  walk(off, [2, -2], [2, 2], 2.5, { options: { rustle: false } });
  assert.ok(!off.played.includes('rustle'));
});

test('stepping in a puddle splashes, ripples, and leaves wet footprints after', () => {
  const w = world();
  walk(w, [-1.5, 6], [1.5, 6], 2);
  assert.ok(w.played.includes('splash'));
  const d = w.reactions.debug();
  assert.ok(d.ripples > 0 && d.drops > 0);
  walk(w, [1.5, 6], [1.5, 9], 2);
  assert.ok(w.reactions.debug().wetPrints > 0, 'wet prints after the puddle');
  assert.equal(w.reactions.debug().snowPrints, 0);
  // Indoors there are no puddles to splash in.
  const inside = world();
  walk(inside, [-1.5, 6], [1.5, 6], 2, { indoor: true });
  assert.ok(!inside.played.includes('splash'));
});

test('landing a jump in a puddle makes a big splash', () => {
  const w = world();
  const p = new THREE.Vector3(0, 1.6, 6);
  for (let i = 0; i < 30; i++) w.reactions.update(DT, { position: p, airborne: true, sfx: w.sfx });
  w.reactions.update(DT, { position: p, airborne: false, sfx: w.sfx });
  assert.ok(w.played.includes('splash-big'));
});

test('snow takes footprints outdoors, which fill in as the snow melts', () => {
  const w = world();
  walk(w, [0, -3], [0, 3], 3, { snowCover: 0.6 });
  const n = w.reactions.debug().snowPrints;
  assert.ok(n >= 6, `prints: ${n}`);
  const inside = world();
  walk(inside, [0, -3], [0, 3], 3, { snowCover: 0.6, indoor: true });
  assert.equal(inside.reactions.debug().snowPrints, 0);
  const off = world();
  walk(off, [0, -3], [0, 3], 3, { snowCover: 0.6, options: { footprints: false } });
  assert.equal(off.reactions.debug().snowPrints, 0);
  // Melted: the prints go.
  walk(w, [0, 3], [0, 3.001], 1, { snowCover: 0 });
  assert.equal(w.reactions.debug().snowPrints, 0);
  // The body's own foot landings are used when it is walking.
  const body = world();
  const p = new THREE.Vector3(0, 1.6, 0);
  body.reactions.update(DT, { position: p, steps: [{ side: 'L', x: 0, z: 0 }, { side: 'R', x: 0.2, z: -0.5 }], bodyStepping: true, snowCover: 0.6 });
  assert.equal(body.reactions.debug().snowPrints, 2);
});

test('a bush shaking during a rescan keeps its real rest pose', () => {
  const w = world();
  const rest = w.plant.quaternion.clone();
  walk(w, [-2, -1], [-2, -0.2], 0.4);
  assert.ok(w.reactions.debug().shaking > 0);
  w.reactions.rescan();
  walk(w, [0, 3], [0, 3.01], 4);
  assert.ok(w.plant.quaternion.angleTo(rest) < 1e-6);
});

test('neighbours walking by leave snow prints, splash in puddles and shake bushes', () => {
  const w = world();
  const player = new THREE.Vector3(0, 1.6, 20); // standing still, far off
  const stroll = (from, to, seconds, extra = {}) => {
    const n = Math.round(seconds / DT);
    for (let i = 0; i <= n; i++) {
      const x = from[0] + (to[0] - from[0]) * i / n;
      const z = from[1] + (to[1] - from[1]) * i / n;
      w.reactions.update(DT, { position: player, speed: 0, sfx: w.sfx, walkers: [{ id: 'sam', x, z }], ...extra });
    }
  };
  stroll([-3, -4], [3, -4], 5, { snowCover: 0.8 });
  assert.ok(w.reactions.debug().snowPrints >= 6, 'a trail in the snow');
  stroll([-1.5, 6], [1.5, 6], 2);
  assert.ok(w.reactions.debug().ripples > 0, 'a splash in the puddle');
  assert.ok(!w.played.includes('splash'), 'too far away to hear');
  stroll([2, -2], [2, 2], 2.5);
  assert.ok(w.reactions.debug().shaking > 0 || w.reactions.debug().leaves > 0, 'the shrub shakes');
  // A neighbour who pops to a new spot (a new schedule stop) leaves no trail across the map.
  const before = w.reactions.debug().snowPrints;
  w.reactions.update(DT, { position: player, speed: 0, walkers: [{ id: 'sam', x: 40, z: 40 }], snowCover: 0.8 });
  w.reactions.update(DT, { position: player, speed: 0, walkers: [{ id: 'sam', x: 40, z: 40.01 }], snowCover: 0.8 });
  assert.equal(w.reactions.debug().snowPrints, before);
});
