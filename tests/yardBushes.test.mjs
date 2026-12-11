// Run from the repo root with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./helpers/threeHook.mjs', import.meta.url));
const THREE = await import('three');
const { planYardBushes, buildYardBushes, PARK_BUSHES } = await import('../src/world/yardBushes.js');
const { findRustlers } = await import('../src/world/worldReactions.js');
const { STREET } = await import('../src/world/street.js');

const LOTS = [
  { x: -13, z: -10.8, rotY: 0, width: 7.5, depth: 9, porch: { depth: 1.4, width: 3.2 } },
  { x: 13.2, z: 10, rotY: Math.PI, width: 7.8, depth: 9 }
];

test('hedges line the house fronts either side of the door, bushes sit in the yards and the park', () => {
  const { hedges, bushes } = planYardBushes(LOTS);
  assert.ok(hedges.length >= 8, 'hedge pieces on both houses');
  for (const h of hedges) {
    const lot = LOTS.find((l) => Math.abs(h.x - l.x) < l.width / 2);
    const f = lot.rotY === 0 ? 1 : -1;
    assert.ok((h.z - (lot.z + f * lot.depth / 2)) * f > 0, 'in front of the wall, not inside');
    const doorGap = lot.porch ? lot.porch.width / 2 : 0.9;
    assert.ok(Math.abs(h.x - lot.x) > doorGap, 'the way to the door stays open');
  }
  const yard = bushes.filter((b) => !PARK_BUSHES.some(([x, z]) => x === b.x && z === b.z));
  assert.ok(yard.length >= 2);
  const sidewalkEdge = STREET.roadWidth / 2 + STREET.sidewalkWidth;
  for (const b of yard) assert.ok(Math.abs(b.z - STREET.roadCenterZ) - b.r > sidewalkEdge, 'clear of the sidewalk');
  assert.equal(bushes.length - yard.length, PARK_BUSHES.length);
});

test('a blocked spot (an extension, a porch post) gets no bush', () => {
  const all = planYardBushes(LOTS);
  const some = planYardBushes(LOTS, { blocked: (x) => x > 0 });
  assert.ok(some.hedges.length < all.hedges.length);
  assert.ok(some.hedges.every((h) => h.x <= 0) && some.bushes.every((b) => b.x <= 0));
});

test('every hedge piece and bush rustles', () => {
  const scene = new THREE.Scene();
  const { mesh, plan } = buildYardBushes(scene, LOTS, { quality: { shadows: true } });
  assert.equal(mesh.name, 'yard-bushes');
  const spots = findRustlers(scene).filter((r) => r.mesh === mesh);
  assert.equal(spots.length, plan.hedges.length + plan.bushes.length);
  const used = new Set(spots.flatMap((r) => r.indices));
  assert.equal(used.size, mesh.count, 'each lump belongs to one bush');
});
