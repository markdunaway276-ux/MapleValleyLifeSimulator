// Run from the repo root with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./helpers/threeHook.mjs', import.meta.url));
const THREE = await import('three');
const { createSit, SOFA_DEF, STAND_EASE } = await import('../src/systems/sit.js');

function rigUp(opts = {}) {
  const player = {
    position: new THREE.Vector3(0, 1.6, 0),
    rotation: new THREE.Euler(0, 0, 0, 'YXZ'),
    velocity: new THREE.Vector3(),
    keys: {},
    onGround: true
  };
  const camera = new THREE.PerspectiveCamera();
  const sitter = createSit({ scene: { userData: {} }, player, camera, ...opts });
  return { player, sitter };
}

function sitDown(player, sitter) {
  player.position.set(SOFA_DEF.seat.x + 0.5, 1.6, SOFA_DEF.seat.z);
  assert.ok(sitter.sit(SOFA_DEF.id));
  for (let i = 0; i < 40; i++) sitter.update(1 / 30);
}

test('getting up eases from the seat to the stand spot instead of jumping there', () => {
  const { player, sitter } = rigUp();
  sitDown(player, sitter);
  const seatY = player.position.y;
  assert.ok(seatY < 1.3, 'seated eye is low');
  const spot = sitter.stand();
  assert.ok(spot && spot.x != null, 'returns the stand spot');
  assert.equal(sitter.isSeated(), false);
  assert.equal(sitter.isRising(), true);
  assert.ok(Math.abs(player.position.y - seatY) < 1e-6, 'still at the seat the moment you press stand');
  sitter.update(STAND_EASE / 3);
  assert.ok(player.position.y > seatY && player.position.y < 1.6, 'part way up');
  for (let i = 0; i < 30; i++) sitter.update(1 / 30);
  assert.equal(sitter.isRising(), false);
  assert.ok(Math.abs(player.position.y - 1.6) < 1e-6);
  assert.ok(Math.hypot(player.position.x - spot.x, player.position.z - spot.z) < 1e-6, 'ends on the stand spot');
});

test('standing for sleep or work, or with the motion turned off, is instant', () => {
  for (const opts of [{ instant: true }, {}]) {
    const { player, sitter } = rigUp(opts.instant ? {} : { smoothStand: () => false });
    sitDown(player, sitter);
    const spot = sitter.stand(opts);
    assert.equal(sitter.isRising(), false);
    assert.equal(player.position.y, 1.6);
    assert.ok(Math.hypot(player.position.x - spot.x, player.position.z - spot.z) < 1e-6);
  }
});

test('sitting again while getting up cancels the rise', () => {
  const { player, sitter } = rigUp();
  sitDown(player, sitter);
  sitter.stand();
  sitter.update(0.05);
  assert.ok(sitter.sit(SOFA_DEF.id));
  assert.equal(sitter.isRising(), false);
});
