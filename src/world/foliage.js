import * as THREE from 'three';
import { STREET, DRIVEWAY, GARAGE_LOT, SURFACE_Y } from './street.js';
import { createLeafCard, createLeafMaterial, setLeafKinds, leafTint, LEAF_MIX } from './leaves.js';

/**
 * 3D instanced ground detail for Maple Lane:
 * - Wind-swaying 3D grass tufts across lawns & Maple Lane Park
 * - Scattered fallen autumn leaves (maple, birch, oak, dry) from the shared leaf sheet
 * - Sunlit clover & wildflower clusters along lawn edges and the pond bank
 * - Gently drifting wind-blown maple leaves floating through the breeze
 *
 * Uses only 4 draw calls total, scales counts cleanly for mobile, and avoids
 * roads, sidewalks, driveways, building footprints, paths, and pond water.
 */

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function inRect(x, z, r, pad = 0) {
  return x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad;
}

function isBlockedGround(x, z, colliders) {
  // Keep clear of main road + both sidewalks.
  const roadHalf = STREET.roadWidth / 2 + STREET.sidewalkWidth + 0.55;
  if (Math.abs(z - STREET.roadCenterZ) < roadHalf) return true;

  // Keep clear of main house driveway and garage lot.
  if (DRIVEWAY && Math.abs(x - DRIVEWAY.x) < DRIVEWAY.width / 2 + 0.65 && z < DRIVEWAY.maxZ + 0.4 && z > DRIVEWAY.minZ - 0.5) return true;
  if (GARAGE_LOT && inRect(x, z, GARAGE_LOT, 0.5)) return true;

  // Keep clear of Maple Lane Park roads, paved paths, pond water, and playground mulch.
  const exp = STREET.expansion;
  if (exp) {
    for (const r of exp.roads || []) if (inRect(x, z, r, 0.55)) return true;
    for (const p of exp.paths || []) if (inRect(x, z, p, 0.45)) return true;
    if (exp.plaza && inRect(x, z, exp.plaza, 0.4)) return true;
    if (exp.playground && inRect(x, z, exp.playground, 0.5)) return true;
    if (exp.pond) {
      const cx = (exp.pond.minX + exp.pond.maxX) / 2;
      const cz = (exp.pond.minZ + exp.pond.maxZ) / 2;
      const rx = (exp.pond.maxX - exp.pond.minX) / 2 + 0.6;
      const rz = (exp.pond.maxZ - exp.pond.minZ) / 2 + 0.6;
      const dx = (x - cx) / rx;
      const dz = (z - cz) / rz;
      if (dx * dx + dz * dz < 1.0) return true;
    }
  }

  // Keep clear of building colliders (houses, shops, sheds, trailers, dumpsters).
  if (colliders?.houses) {
    for (const h of colliders.houses) {
      const hw = (h.width || 2) / 2 + 0.55;
      const hd = (h.depth || 2) / 2 + 0.55;
      if (Math.abs(x - h.x) < hw && Math.abs(z - h.z) < hd) return true;
    }
  }
  return false;
}

/**
 * Paved ground the street rules don't know about (the gas station forecourt, parking lots,
 * courts, model floors): opaque, flat meshes lying just above the grass.
 */
function pavedSurfaces(scene, skip) {
  const out = [];
  if (!scene?.traverse) return out;
  const box = new THREE.Box3();
  scene.updateMatrixWorld?.(true);
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.name === 'ground') return;
    for (let q = o; q; q = q.parent) if (q === skip || q.visible === false) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((m) => !m || m.transparent || m.visible === false)) return;
    box.setFromObject(o);
    if (box.isEmpty() || box.max.y > 0.45 || box.min.y < -0.3) return;
    if ((box.max.x - box.min.x) * (box.max.z - box.min.z) < 0.3) return;
    out.push({ mesh: o, box: box.clone() });
  });
  return out;
}

const _ray = new THREE.Raycaster();
const _down = new THREE.Vector3(0, -1, 0);
const _from = new THREE.Vector3();

/** True when a paved mesh lies just above the grass at x, z. */
function pavedAt(x, z, paved) {
  for (const p of paved) {
    if (x < p.box.min.x || x > p.box.max.x || z < p.box.min.z || z > p.box.max.z) continue;
    _ray.set(_from.set(x, 0.5, z), _down);
    _ray.far = 0.6;
    const hit = _ray.intersectObject(p.mesh, false)[0];
    if (hit && hit.point.y > 0.002) return true;
  }
  return false;
}

/**
 * Moves instances that sit on paving to a fresh grass spot from `respot()` (a few tries),
 * or hides (zero-scales) them when none is found. Returns how many were on paving.
 */
function clearPavedInstances(mesh, paved, respot = null) {
  if (!mesh || !paved.length) return 0;
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  let moved = 0;
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    if (m.elements[0] === 0 && m.elements[5] === 0 && m.elements[10] === 0) continue;
    pos.setFromMatrixPosition(m);
    if (mesh.parent) pos.applyMatrix4(mesh.parent.matrixWorld);
    if (!pavedAt(pos.x, pos.z, paved)) continue;
    moved++;
    let spot = null;
    for (let tries = 0; respot && tries < 6 && !spot; tries++) {
      const pt = respot();
      if (pt && !pavedAt(pt.x, pt.z, paved)) spot = pt;
    }
    if (spot) {
      m.elements[12] += spot.x - pos.x;
      m.elements[14] += spot.z - pos.z;
      mesh.setMatrixAt(i, m);
    } else {
      mesh.setMatrixAt(i, zero);
    }
  }
  if (moved) mesh.instanceMatrix.needsUpdate = true;
  return moved;
}

/** 0 at `a`, 1 at `b`, smooth in between. */
function ramp(v, a, b) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * A soft grass tuft: seven bent blades of two segments each (21 tris) fanned round the
 * centre, darker at the root and lighter at the tip. uv.y is the height along the blade
 * (the wind sway uses it).
 */
export function createGrassTuftGeometry() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const blades = 7;
  const rand = makeRng(7177);
  const push = (x, y, z, nx, nz, v, shade) => {
    positions.push(x, y, z);
    const l = Math.hypot(nx * 0.35, 1, nz * 0.35);
    normals.push((nx * 0.35) / l, 1 / l, (nz * 0.35) / l);
    uvs.push(0.5, v);
    colors.push(shade, shade * 1.02, shade * 0.96);
  };
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + rand() * 0.6;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const w = 0.026 + rand() * 0.012;          // half width at the root
    const h = 0.16 + rand() * 0.13;            // blade height
    const out = 0.02 + rand() * 0.03;          // root offset from the centre
    const bend = 0.05 + rand() * 0.07;         // how far the tip leans outwards
    // Root, middle and tip points, leaning out along (ca, sa); the blade's face is across it.
    const px = -sa;
    const pz = ca;
    const rx = ca * out;
    const rz = sa * out;
    const mx = rx + ca * bend * 0.35;
    const mz = rz + sa * bend * 0.35;
    const tx = rx + ca * bend;
    const tz = rz + sa * bend;
    const mw = w * 0.7;
    const r0 = [rx - px * w, 0, rz - pz * w];
    const r1 = [rx + px * w, 0, rz + pz * w];
    const m0 = [mx - px * mw, h * 0.55, mz - pz * mw];
    const m1 = [mx + px * mw, h * 0.55, mz + pz * mw];
    const t = [tx, h, tz];
    const nx = ca;
    const nz = sa;
    const s0 = 0.7;
    const s1 = 0.92;
    const s2 = 1.08;
    push(...r0, nx, nz, 0, s0); push(...r1, nx, nz, 0, s0); push(...m1, nx, nz, 0.55, s1);
    push(...r0, nx, nz, 0, s0); push(...m1, nx, nz, 0.55, s1); push(...m0, nx, nz, 0.55, s1);
    push(...m0, nx, nz, 0.55, s1); push(...m1, nx, nz, 0.55, s1); push(...t, nx, nz, 1, s2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

/** Builds a tiny 3-bloom wildflower/clover cluster (6 tris). */
function createFlowerGeometry() {
  const positions = [];
  const normals = [];
  const offsets = [
    [0, 0.12, 0, 0.036],
    [0.06, 0.09, 0.04, 0.028],
    [-0.05, 0.10, -0.05, 0.030]
  ];
  for (const [ox, oy, oz, r] of offsets) {
    // Tilted diamond petal cap.
    positions.push(
      ox - r, oy, oz,
      ox, oy + r * 0.45, oz + r,
      ox + r, oy, oz,

      ox + r, oy, oz,
      ox, oy + r * 0.45, oz - r,
      ox - r, oy, oz
    );
    for (let k = 0; k < 6; k++) normals.push(0, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

export function buildGroundFoliage(scene, quality = {}) {
  const hi = !!quality.shadows;
  const group = new THREE.Group();
  group.name = 'ground-foliage';

  const colliders = scene?.userData?.colliders;
  const rand = makeRng(20261127);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // Sampling zones: main Maple Lane lawns + Maple Lane Park grounds.
  const zones = [
    { minX: -48, maxX: 50, minZ: -26, maxZ: -6.5, weight: 0.40 },
    { minX: -48, maxX: 50, minZ: 10.5, maxZ: 28, weight: 0.30 },
    { minX: 54, maxX: 98, minZ: -12, maxZ: 34, weight: 0.30 }
  ];

  function pickSpot() {
    for (let tries = 0; tries < 24; tries++) {
      let r = rand();
      let zDef = zones[0];
      for (const z of zones) {
        if (r <= z.weight) { zDef = z; break; }
        r -= z.weight;
      }
      const x = zDef.minX + rand() * (zDef.maxX - zDef.minX);
      const z = zDef.minZ + rand() * (zDef.maxZ - zDef.minZ);
      if (!isBlockedGround(x, z, colliders)) return { x, z };
    }
    return null;
  }

  // --- 1. Wind-swaying 3D Grass Tufts (in little clumps) ---
  const clumpCount = hi ? 640 : 240;
  const grassCount = clumpCount * 4;
  const grassGeo = createGrassTuftGeometry();
  const windUniform = { value: 0 };
  const snowUniform = { value: 0 };
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0,
    side: THREE.DoubleSide
  });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.uniforms.uSnow = snowUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;\nuniform float uSnow;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float sway = sin(uWindTime * 1.65 + instPos.x * 0.35 + instPos.z * 0.28) * 0.045;
        transformed.x += sway * uv.y * uv.y;
        transformed.z += sway * 0.55 * uv.y * uv.y;
        transformed.y *= 1.0 - uSnow * 0.7;`);
    // Light both sides of a blade like the lawn under it (the normals point mostly up),
    // instead of flipping the back face's normal into the ground and drawing it dark.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal *= faceDirection;');
  };
  grassMat.customProgramCacheKey = () => 'grass-wind-v2';

  const grassPalette = [0x587a3f, 0x638447, 0x4e6f39, 0x728448, 0x5b7640];
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassMesh.name = 'foliage-grass-tufts';
  grassMesh.receiveShadow = hi;
  let placedGrass = 0;
  for (let c = 0; c < clumpCount; c++) {
    const pt = pickSpot();
    if (!pt) continue;
    const n = 2 + Math.floor(rand() * 3);
    const base = Math.floor(rand() * grassPalette.length);
    for (let k = 0; k < n && placedGrass < grassCount; k++) {
      const a = rand() * Math.PI * 2;
      const r = k === 0 ? 0 : 0.08 + rand() * 0.16;
      const x = pt.x + Math.cos(a) * r;
      const z = pt.z + Math.sin(a) * r;
      if (k > 0 && isBlockedGround(x, z, colliders)) continue;
      const s = 0.75 + rand() * 0.6;
      dummy.position.set(x, SURFACE_Y.grass + 0.002, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(s, 0.8 + rand() * 0.6, s);
      dummy.updateMatrix();
      grassMesh.setMatrixAt(placedGrass, dummy.matrix);
      // Mostly one green per clump, now and then a neighbouring shade.
      color.setHex(grassPalette[(base + (rand() < 0.3 ? 1 : 0)) % grassPalette.length]);
      grassMesh.setColorAt(placedGrass, color);
      placedGrass++;
    }
  }
  grassMesh.count = placedGrass;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  group.add(grassMesh);

  // --- 2. Fallen Autumn Maple Leaves ---
  const leafCount = hi ? 420 : 150;
  const leafGeo = createLeafCard(0.15, { cup: 0.1, curl: 0.12 });
  const leafMat = createLeafMaterial({ roughness: 0.82 });
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leafMesh.name = 'foliage-fallen-leaves';
  leafMesh.receiveShadow = hi;
  let placedLeaves = 0;
  for (let i = 0; i < leafCount; i++) {
    const pt = pickSpot();
    if (!pt) continue;
    const s = 0.7 + rand() * 0.9;
    dummy.position.set(pt.x, SURFACE_Y.grass + 0.008 + rand() * 0.006, pt.z);
    dummy.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    leafMesh.setMatrixAt(placedLeaves, dummy.matrix);
    leafMesh.setColorAt(placedLeaves, leafTint(rand, color));
    placedLeaves++;
  }
  leafMesh.count = placedLeaves;
  setLeafKinds(leafMesh, leafCount, LEAF_MIX.lawn, rand);
  leafMesh.instanceMatrix.needsUpdate = true;
  if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  group.add(leafMesh);

  // --- 3. Wildflowers & Clover Clusters ---
  const flowerCount = hi ? 130 : 50;
  const flowerGeo = createFlowerGeometry();
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0,
    side: THREE.DoubleSide
  });
  const flowerPalette = [0xf4eedc, 0xf2cf58, 0xd6c2eb, 0xf6c688, 0xeef2d8];
  const flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  flowerMesh.name = 'foliage-wildflowers';
  let placedFlowers = 0;
  for (let i = 0; i < flowerCount; i++) {
    const pt = pickSpot();
    if (!pt) continue;
    const s = 0.8 + rand() * 0.65;
    dummy.position.set(pt.x, SURFACE_Y.grass + 0.005, pt.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    flowerMesh.setMatrixAt(placedFlowers, dummy.matrix);
    color.setHex(flowerPalette[Math.floor(rand() * flowerPalette.length)]);
    flowerMesh.setColorAt(placedFlowers, color);
    placedFlowers++;
  }
  flowerMesh.count = placedFlowers;
  flowerMesh.instanceMatrix.needsUpdate = true;
  if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
  group.add(flowerMesh);

  // --- 4. Gently Drifting Wind-Blown Maple Leaves ---
  const driftCount = hi ? 32 : 14;
  const driftGeo = createLeafCard(0.15, { cup: 0.16, curl: 0.14 });
  const driftMat = createLeafMaterial({ roughness: 0.78 });
  const driftMesh = new THREE.InstancedMesh(driftGeo, driftMat, driftCount);
  driftMesh.name = 'foliage-drifting-leaves';
  driftMesh.frustumCulled = false;
  const driftSeeds = [];
  for (let i = 0; i < driftCount; i++) {
    driftSeeds.push({
      ox: (rand() - 0.5) * 32,
      oy: 0.5 + rand() * 5.2,
      oz: (rand() - 0.5) * 32,
      phase: rand() * Math.PI * 2,
      speed: 0.35 + rand() * 0.45,
      scale: 0.8 + rand() * 0.6
    });
    driftMesh.setColorAt(i, leafTint(rand, color));
  }
  setLeafKinds(driftMesh, driftCount, LEAF_MIX.lawn, rand);
  if (driftMesh.instanceColor) driftMesh.instanceColor.needsUpdate = true;
  group.add(driftMesh);

  scene.add(group);

  // Move anything that landed on paving onto grass. Some buildings are loaded models that
  // arrive a little later, so check again a few seconds in.
  const full = new Map([[grassMesh, placedGrass], [leafMesh, placedLeaves], [flowerMesh, placedFlowers]]);
  let snowShown = -1;
  const settle = () => {
    const paved = pavedSurfaces(scene, group);
    let n = 0;
    for (const [m, count] of full) {
      m.count = count;
      n += clearPavedInstances(m, paved, pickSpot);
    }
    snowShown = -1;
    applySnow(snowUniform.value);
    return n;
  };

  /**
   * Settled snow covers the ground detail: fallen leaves and flowers go first (a random
   * share of them, so they thin out rather than vanish at once), grass flattens and thins.
   */
  function applySnow(snow) {
    const v = Math.max(0, Math.min(1, Number(snow) || 0));
    if (Math.abs(v - snowShown) < 0.01) return;
    snowShown = v;
    snowUniform.value = v;
    leafMesh.count = Math.round(full.get(leafMesh) * (1 - ramp(v, 0.08, 0.55)));
    flowerMesh.count = Math.round(full.get(flowerMesh) * (1 - ramp(v, 0.05, 0.4)));
    grassMesh.count = Math.round(full.get(grassMesh) * (1 - 0.85 * ramp(v, 0.35, 0.9)));
    leafMesh.visible = leafMesh.count > 0;
    flowerMesh.visible = flowerMesh.count > 0;
    grassMesh.visible = grassMesh.count > 0;
  }
  settle();
  const settleAt = [3, 12];

  let clock = 0;
  return {
    group,
    settle,
    applySnow,
    update(delta, { playerPos, rain = 0, snow = 0 } = {}) {
      const dt = Math.max(0, Math.min(0.1, Number(delta) || 0));
      clock += dt;
      windUniform.value = clock;
      if (settleAt.length && clock >= settleAt[0]) {
        settleAt.shift();
        settle();
      }
      applySnow(snow);

      // Suppress drifting leaves in heavy rain.
      const showDrift = rain < 0.65 && snow < 0.3;
      driftMesh.visible = showDrift;
      if (!showDrift) return;

      const px = playerPos ? playerPos.x : 0;
      const pz = playerPos ? playerPos.z : 0;
      const span = 32;
      for (let i = 0; i < driftCount; i++) {
        const d = driftSeeds[i];
        const fall = ((d.oy - clock * d.speed * 0.65) % 5.5 + 5.5) % 5.5 + 0.15;
        const wx = px + ((((d.ox + clock * 0.95 + Math.sin(clock * 1.4 + d.phase) * 0.9) + span / 2) % span + span) % span) - span / 2;
        const wz = pz + ((((d.oz + clock * 0.35 + Math.cos(clock * 1.1 + d.phase) * 0.8) + span / 2) % span + span) % span) - span / 2;
        dummy.position.set(wx, fall, wz);
        dummy.rotation.set(
          Math.sin(clock * 2.1 + d.phase) * 0.85,
          clock * 1.3 + d.phase,
          Math.cos(clock * 1.8 + d.phase) * 0.75
        );
        dummy.scale.setScalar(d.scale);
        dummy.updateMatrix();
        driftMesh.setMatrixAt(i, dummy.matrix);
      }
      driftMesh.instanceMatrix.needsUpdate = true;
    }
  };
}
