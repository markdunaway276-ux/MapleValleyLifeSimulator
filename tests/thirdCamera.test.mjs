// Run from the repo root with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createThirdCamera, freeFraction, CAMERA } from '../src/systems/thirdCamera.js';
import { createColliderWorld } from '../src/systems/collision.js';

// Character at the origin, looking north (-Z) at yaw 0: the camera sits behind (+Z), right shoulder +X.
const eye = { x: 0, y: 1.6, z: 0 };
const open = () => false;
const wallBehind = (zWall) => (x, z, r) => z + r > zWall;
const wallRight = (xWall) => (x, z, r) => x + r > xWall;

function settle(cam, opts, seconds = 2, dt = 1 / 60) {
  let out;
  for (let t = 0; t < seconds; t += dt) out = cam.update({ eye, yaw: 0, pitch: 0, delta: dt, ...opts });
  return out;
}

test('in the open the camera sits behind the right shoulder at full distance', () => {
  const cam = createThirdCamera();
  const out = settle(cam, { overlaps: open });
  assert.equal(out.active, true);
  assert.ok(Math.abs(out.back - CAMERA.distance) < 1e-6);
  assert.ok(Math.abs(out.offset.x - CAMERA.shoulder) < 1e-3, 'right shoulder');
  assert.ok(Math.abs(out.offset.z - CAMERA.distance) < 1e-3, 'behind');
});

test('a wall behind: the camera is never placed through it, and eases back out once it is gone', () => {
  const cam = createThirdCamera();
  settle(cam, { overlaps: open });
  const blocked = cam.update({ eye, yaw: 0, delta: 1 / 60, overlaps: wallBehind(1.2) });
  assert.equal(blocked.active, true, 'still third person, just closer');
  assert.ok(blocked.offset.z + CAMERA.probe <= 1.2 + 1e-6, 'in front of the wall on the very first frame');
  assert.ok(blocked.offset.y > CAMERA.height, 'rises a little to look over the head');
  const next = cam.update({ eye, yaw: 0, delta: 1 / 60, overlaps: open });
  assert.ok(next.back < 1.3, 'does not jump straight back out');
  const later = settle(cam, { overlaps: open }, 3);
  assert.ok(later.back > CAMERA.distance - 0.01, 'all the way out again');
});

test('a really tight spot drops to first person, and it only comes back with room to spare (no flicker)', () => {
  const cam = createThirdCamera();
  settle(cam, { overlaps: open });
  assert.equal(cam.update({ eye, yaw: 0, delta: 1 / 60, overlaps: wallBehind(0.5) }).active, false);
  // Just over the threshold: stays first person.
  assert.equal(settle(cam, { overlaps: wallBehind(CAMERA.minDistance + 0.25) }, 0.5).active, false);
  const back = settle(cam, { overlaps: wallBehind(2.0) }, 0.1);
  assert.equal(back.active, true);
  assert.ok(back.back < 1.0, 'comes back close, then slides out');
});

test('Q swaps the shoulder smoothly, and a wall on one side moves the camera to the open side', () => {
  const cam = createThirdCamera();
  settle(cam, { overlaps: open });
  assert.equal(cam.swap(), -1);
  const mid = cam.update({ eye, yaw: 0, delta: 1 / 60, overlaps: open });
  assert.ok(mid.offset.x > -CAMERA.shoulder + 0.05, 'glides over rather than jumping');
  assert.ok(settle(cam, { overlaps: open }).offset.x < -CAMERA.shoulder + 1e-3, 'left shoulder');

  const right = createThirdCamera();
  const auto = settle(right, { overlaps: wallRight(0.3) });
  assert.ok(auto.offset.x < -0.3, 'moved to the open left side');
  const manual = settle(createThirdCamera(), { overlaps: wallRight(0.3), autoShoulder: false });
  assert.ok(manual.offset.x >= 0 && manual.offset.x + CAMERA.probe <= 0.3 + 1e-6, 'without auto: tucks in on its own side');
});

test('with slide off the camera behaves as before: shrinks as one and pops to first person under 30%', () => {
  const cam = createThirdCamera();
  const out = cam.update({ eye, yaw: 0, delta: 1 / 60, overlaps: open, slide: false });
  assert.ok(Math.abs(out.offset.x - CAMERA.shoulder) < 1e-6 && Math.abs(out.offset.z - CAMERA.distance) < 1e-6);
  assert.equal(cam.update({ eye, yaw: 0, delta: 1 / 60, overlaps: wallBehind(0.6), slide: false }).active, false);
});

test('works against the real collision world (a house wall)', () => {
  const world = createColliderWorld();
  world.addHouse({ id: 'wall', x: 0, z: 1.6, width: 6, depth: 0.2, rotY: 0 });
  assert.ok(freeFraction(world.overlaps, 0, 0, 0, 1, CAMERA.distance) < 0.6);
  const out = settle(createThirdCamera(), { overlaps: world.overlaps });
  assert.equal(out.active, true);
  assert.ok(out.offset.z + CAMERA.probe <= 1.5 + 1e-6);
});
