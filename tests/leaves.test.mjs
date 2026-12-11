// Run from the repo root with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./helpers/threeHook.mjs', import.meta.url));

const THREE = await import('three');
const { createLeafCard, createLeafMaterial, setLeafKinds, pickLeafKind, leafTint, leafSheet, LEAF_KIND, LEAF_MIX } = await import('../src/world/leaves.js');

test('leaf cards are cupped cut-outs with UVs', () => {
  const geo = createLeafCard(0.15, { cup: 0.12, curl: 0.1 });
  assert.ok(geo.getAttribute('uv'));
  assert.ok(geo.getAttribute('normal'));
  const p = geo.getAttribute('position');
  let centre = Infinity;
  let edge = -Infinity;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getX(i)) < 1e-6 && Math.abs(p.getZ(i)) < 1e-6) centre = p.getY(i);
    if (Math.abs(Math.abs(p.getX(i)) - 0.075) < 1e-6) edge = Math.max(edge, p.getY(i));
  }
  assert.ok(edge > centre, 'edges curl up above the midrib');
});

test('each leaf instance picks a kind from the mix, and tints stay natural', () => {
  const mesh = new THREE.InstancedMesh(createLeafCard(), createLeafMaterial(), 40);
  let s = 1;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const kinds = setLeafKinds(mesh, 40, LEAF_MIX.pile, rand);
  const cells = mesh.geometry.getAttribute('aCell');
  assert.equal(cells.count, 40);
  kinds.forEach((k, i) => assert.deepEqual([cells.getX(i), cells.getY(i)], LEAF_KIND[k]));
  assert.equal(pickLeafKind(LEAF_MIX.lawn, 0), 'maple');
  assert.equal(pickLeafKind(LEAF_MIX.lawn, 0.999), 'dry');
  for (let i = 0; i < 50; i++) {
    const c = leafTint(rand);
    assert.ok(c.r <= 1 && c.g >= 0.7 && c.b >= 0);
  }
});

test('without a canvas the leaves fall back to plain colour', () => {
  assert.equal(leafSheet(), null);
  const mat = createLeafMaterial();
  assert.equal(mat.map, null);
  assert.equal(mat.alphaTest, 0);
});
