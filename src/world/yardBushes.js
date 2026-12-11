import * as THREE from 'three';
import { STREET } from './street.js';

/**
 * Hedges along the front of the street houses, round bushes at their front corners and a few
 * in the park. One InstancedMesh of leafy lumps (5–6 per bush, 2 per hedge piece); each
 * bush or hedge piece is a rustle spot for world/worldReactions.js, so brushing past it
 * shakes it. No colliders: you push through them like the porch shrubs.
 */

/** Park spots on open grass (clear of the pond, paths, plaza, playground and roads). */
export const PARK_BUSHES = Object.freeze([
  [68.6, 20.5], [68.6, 26.5], [65.6, 23.5], [45.5, 16], [48.5, 20.5], [66.5, 44]
]);

const LEAF_GREENS = [0x3f5a36, 0x4d6a40, 0x456238, 0x5a7047, 0x3b5232];

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Where the bushes go, from the house lots: `{ hedges: [{x, z, along}], bushes: [{x, z, r}] }`.
 * A hedge piece is about 0.85 m long, `along` is 'x' (they run along the house front).
 * `blocked(x, z, r)` (the collision world's overlaps) keeps them off extensions and posts.
 */
export function planYardBushes(lots, { blocked = null, roadCenterZ = STREET.roadCenterZ, roadWidth = STREET.roadWidth, sidewalkWidth = STREET.sidewalkWidth } = {}) {
  const hedges = [];
  const bushes = [];
  const free = (x, z, r) => !(typeof blocked === 'function' && blocked(x, z, r));
  for (const lot of lots || []) {
    const f = lot.rotY === 0 ? 1 : -1;
    const wall = lot.z + f * (lot.depth / 2);
    const porchHalf = lot.porch ? lot.porch.width / 2 + 0.75 : 1.0;
    const hz = wall + f * 0.42;
    // Hedge pieces either side of the door / porch, along the front wall.
    for (const side of [-1, 1]) {
      for (let off = porchHalf + 0.45; off <= lot.width / 2 - 0.4; off += 0.85) {
        const x = lot.x + side * off;
        if (free(x, hz, 0.3)) hedges.push({ x, z: hz, along: 'x' });
      }
    }
    // A round bush at each front corner of the house (the front yards are shallow), just
    // beside the wall so the walking gaps between the lots stay open.
    const edge = roadCenterZ - f * (roadWidth / 2 + sidewalkWidth);
    const z = wall - f * 0.35;
    if ((edge - z) * f > 0.9) {
      for (const side of [-1, 1]) {
        const x = lot.x + side * (lot.width / 2 + 0.7);
        if (free(x, z, 0.45)) bushes.push({ x, z, r: 0.48 });
      }
    }
  }
  for (const [x, z] of PARK_BUSHES) if (free(x, z, 0.5)) bushes.push({ x, z, r: 0.55 });
  return { hedges, bushes };
}

export function buildYardBushes(scene, lots, { quality = {}, colliders = null } = {}) {
  const hi = !!quality.shadows;
  const plan = planYardBushes(lots, { blocked: colliders?.overlaps ? (x, z, r) => !!colliders.overlaps(x, z, r) : null });
  const perBush = hi ? 6 : 4;
  const total = plan.hedges.length * 2 + plan.bushes.length * perBush;
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, hi ? 2 : 1),
    new THREE.MeshStandardMaterial({ roughness: 0.93, flatShading: false }),
    Math.max(1, total)
  );
  mesh.name = 'yard-bushes';
  const rand = makeRng(5150);
  const lump = new THREE.Object3D();
  const color = new THREE.Color();
  const spots = [];
  let n = 0;
  const add = (x, y, z, sx, sy, sz) => {
    lump.position.set(x, y, z);
    lump.rotation.set(0, rand() * Math.PI * 2, 0);
    lump.scale.set(sx, sy, sz);
    lump.updateMatrix();
    mesh.setMatrixAt(n, lump.matrix);
    color.setHex(LEAF_GREENS[Math.floor(rand() * LEAF_GREENS.length)]);
    color.offsetHSL(0, 0, (rand() - 0.5) * 0.04);
    mesh.setColorAt(n, color);
    return n++;
  };
  // Hedge pieces: two overlapping squashed lumps, so a row reads as one clipped hedge.
  for (const h of plan.hedges) {
    const idx = [];
    for (const k of [-1, 1]) {
      idx.push(add(h.x + k * 0.21, 0.34 + rand() * 0.04, h.z + (rand() - 0.5) * 0.04,
        0.34 + rand() * 0.04, 0.36 + rand() * 0.05, 0.3));
    }
    spots.push({ x: h.x, z: h.z, r: 0.42, indices: idx });
  }
  // Round bushes: a tall centre lump and a ring of smaller ones.
  for (const b of plan.bushes) {
    const idx = [add(b.x, b.r * 0.95, b.z, b.r * 0.85, b.r * 0.95, b.r * 0.85)];
    for (let k = 1; k < perBush; k++) {
      const a = (k / (perBush - 1)) * Math.PI * 2 + rand() * 0.5;
      const d = b.r * (0.45 + rand() * 0.15);
      const s = b.r * (0.55 + rand() * 0.15);
      idx.push(add(b.x + Math.cos(a) * d, s * 0.85, b.z + Math.sin(a) * d, s, s * 0.9, s));
    }
    spots.push({ x: b.x, z: b.z, r: b.r, indices: idx });
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.userData.rustleSpots = spots;
  mesh.castShadow = hi;
  mesh.receiveShadow = hi;
  scene.add(mesh);
  return { mesh, plan };
}
