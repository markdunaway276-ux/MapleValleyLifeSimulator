import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./helpers/threeHook.mjs', import.meta.url));

const THREE = await import('three');
const { groundHeightAt, groundedRootOffset, createFootTracker, MAX_GROUND_SHIFT } = await import('../src/systems/grounding.js');
const { houseFootHeight, houseFloorHeight, STAIR_STEP_COUNT } = await import('../src/world/houseUpgrades.js');
const { STAIRWELL, SECOND_FLOOR_Y, FLOOR_Y } = await import('../src/world/interior.js');
const { STREET, SURFACE_Y } = await import('../src/world/street.js');
const { createSfx, SYNC_STEP_GRACE } = await import('../src/systems/sfx.js');
const { solveTwoBoneIK } = await import('../src/systems/ik.js');
const { SETTINGS_DEFAULTS, normalizeSettings } = await import('../src/systems/settings.js');

// --- Ground under a foot ---------------------------------------------------------

test('outside, feet stand on the real street surfaces (road, raised sidewalk, grass)', () => {
  const scene = new THREE.Scene();
  const z0 = STREET.roadCenterZ;
  assert.equal(groundHeightAt(scene, 0, z0), SURFACE_Y.road);
  const sidewalkZ = z0 + STREET.roadWidth / 2 + STREET.sidewalkWidth / 2;
  assert.equal(groundHeightAt(scene, 0, sidewalkZ), SURFACE_Y.walk);
  assert.ok(SURFACE_Y.walk - SURFACE_Y.road > 0.05, 'the curb is a real step');
});

test('in the house, feet land on each stair tread (not the smooth ramp the camera follows)', () => {
  const S = STAIRWELL;
  const x = (S.minX + S.maxX) / 2;
  const stepD = (S.maxZ - S.minZ) / STAIR_STEP_COUNT;
  const stepH = (SECOND_FLOOR_Y - FLOOR_Y) / STAIR_STEP_COUNT;
  for (let i = 0; i < STAIR_STEP_COUNT; i++) {
    const z = S.maxZ - (i + 0.5) * stepD;
    assert.ok(Math.abs(houseFootHeight(x, z) - (FLOOR_Y + (i + 1) * stepH)) < 1e-9, `tread ${i}`);
  }
  // Two points on one tread: same height (flat), while the ramp keeps climbing.
  const a = S.maxZ - 0.2 * stepD;
  const b = S.maxZ - 0.8 * stepD;
  assert.equal(houseFootHeight(x, a), houseFootHeight(x, b));
  assert.ok(houseFloorHeight(x, b) > houseFloorHeight(x, a));
  assert.equal(houseFootHeight(x, S.maxZ + 1), FLOOR_Y, 'downstairs floor');
  assert.equal(houseFootHeight(x, S.maxZ + 1, SECOND_FLOOR_Y), SECOND_FLOOR_Y, 'upstairs floor');
  assert.equal(houseFootHeight(200, 200), null, 'outside the house');

  const scene = new THREE.Scene();
  scene.userData.getFootHeight = houseFootHeight;
  assert.equal(groundHeightAt(scene, x, S.maxZ - 2.5 * stepD), FLOOR_Y + 3 * stepH);
});

test('body shift: down to the lower foot, never more than the clamp', () => {
  assert.equal(groundedRootOffset(0.11, 0.11, 0), 0.11, 'both feet on the sidewalk: body up 11 cm');
  assert.equal(groundedRootOffset(0.02, 0.11, 0), 0.02, 'one foot on the road: the lower foot decides');
  assert.ok(Math.abs(groundedRootOffset(1.1, 1.32, 1.2) - (-0.1)) < 1e-9, 'stairs: drop to the lower tread');
  assert.equal(groundedRootOffset(5, 5, 0), MAX_GROUND_SHIFT);
  assert.equal(groundedRootOffset(-5, 0, 0), -MAX_GROUND_SHIFT);
  assert.equal(groundedRootOffset(NaN, 0, 0), 0);
});

// --- Foot landings ------------------------------------------------------------------

/** A walk-like foot: planted half the cycle, lifted in an arc the other half. */
function footHeight(phase, ankle = 0.09, lift = 0.16) {
  const p = phase % 1;
  return ankle + (p < 0.5 ? 0 : Math.sin((p - 0.5) * 2 * Math.PI) * lift);
}

test('a foot tracker reports exactly one landing per stride, only while moving', () => {
  const foot = createFootTracker();
  let landings = 0;
  const strides = 6;
  const fps = 60;
  const cycle = 1.1; // seconds per stride
  for (let f = 0; f < strides * cycle * fps; f++) {
    if (foot.update(footHeight(f / (cycle * fps) + 0.25), true)) landings++;
  }
  assert.ok(landings >= strides - 1 && landings <= strides, `landings ${landings}`);
  assert.ok(Math.abs(foot.planted - 0.09) < 0.005, 'learned the planted ankle height');

  const still = createFootTracker();
  let n = 0;
  for (let f = 0; f < 600; f++) if (still.update(0.09 + Math.sin(f * 0.1) * 0.01, true)) n++;
  assert.equal(n, 0, 'idle sway is not a step');
  const stopped = createFootTracker();
  for (let f = 0; f < 300; f++) if (stopped.update(footHeight(f / 66), false)) n++;
  assert.equal(n, 0, 'nothing while not moving');
});

// --- Footstep sounds -----------------------------------------------------------------

test('footsteps play on each landing, on the surface under that foot, with a timer safety net', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const sfx = createSfx({ storage });
  sfx.unlock();
  const scene = new THREE.Scene();
  scene.userData.street = STREET;
  const z0 = STREET.roadCenterZ;
  const base = { x: 0, z: z0, moved: 0.05, onGround: true, scene };
  const count = () => sfx.playCount;

  let before = count();
  sfx.update(0.016, { ...base, steps: [] });
  sfx.update(0.016, { ...base, steps: [] });
  assert.equal(count(), before, 'no landing, no step (the timer does not play over the feet)');

  const sidewalkZ = z0 + STREET.roadWidth / 2 + STREET.sidewalkWidth / 2;
  sfx.update(0.016, { ...base, steps: [{ side: 'L', x: 0, z: sidewalkZ }] });
  assert.equal(count(), before + 1);
  assert.equal(sfx.lastPlayed, 'footstep-sidewalk', 'the foot is on the sidewalk, the body is on the road');

  before = count();
  sfx.update(0.016, { ...base, steps: [{ side: 'L', x: 0, z: z0 }, { side: 'R', x: 0, z: z0 }] });
  assert.equal(count(), before + 1, 'one sound per frame at most');

  before = count();
  let t = 0;
  while (t < SYNC_STEP_GRACE + 0.05) { sfx.update(0.05, { ...base, steps: [] }); t += 0.05; }
  assert.equal(count(), before + 1, 'feet quiet while moving: the timer fills in once');

  sfx.update(0.016, { ...base, moved: 0 });
  before = count();
  sfx.update(0.016, { ...base });
  sfx.update(0.016, { ...base });
  assert.ok(count() >= before + 1, 'without steps (option off / body loading) the old timer still plays');
});

// --- Leg IK onto a step ----------------------------------------------------------

test('leg IK lifts a planted foot onto a curb and keeps the foot flat', () => {
  const hip = new THREE.Bone();
  hip.position.set(0, 0.95, 0);
  const knee = new THREE.Bone();
  knee.position.set(0, -0.44, 0.02);
  knee.rotation.x = -0.12;
  const ankle = new THREE.Bone();
  ankle.position.set(0, -0.42, -0.02);
  hip.add(knee);
  knee.add(ankle);
  const root = new THREE.Group();
  root.add(hip);
  root.updateMatrixWorld(true);
  const start = ankle.getWorldPosition(new THREE.Vector3());
  const flat = ankle.getWorldQuaternion(new THREE.Quaternion());
  const target = start.clone().add(new THREE.Vector3(0, 0.09, 0));
  assert.ok(solveTwoBoneIK(hip, knee, ankle, target, { pole: new THREE.Vector3(0, 0, -1) }));
  assert.ok(ankle.getWorldPosition(new THREE.Vector3()).distanceTo(target) < 1e-4);
  // What the rig does after IK: restore the foot's world angle.
  const calfInv = knee.getWorldQuaternion(new THREE.Quaternion()).invert();
  ankle.quaternion.copy(calfInv.multiply(flat));
  ankle.updateWorldMatrix(false, false);
  assert.ok(ankle.getWorldQuaternion(new THREE.Quaternion()).angleTo(flat) < 1e-6);
});

test('the three Round 2 switches default on and load into old settings', () => {
  for (const k of ['groundFeet', 'syncedSteps', 'bodyWeight']) {
    assert.equal(SETTINGS_DEFAULTS.character[k], true, k);
    assert.equal(normalizeSettings({ character: { walkUp: false } }).character[k], true, k);
  }
  assert.equal(normalizeSettings({ character: { syncedSteps: false } }).character.syncedSteps, false);
});
