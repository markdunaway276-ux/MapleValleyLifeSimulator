import * as THREE from 'three';
import { Parts } from './parts.js';
import { STREET, SURFACE_Y, NORTH_FRONTAGE_OFFSET } from './street.js';
import { createVertexMaterial } from './surfaces.js';
import { createContactBlob } from './contact.js';
import { placeGltfProp } from './modelProps.js';

/**
 * Environmental polish for Maple Lane:
 * - Distant rolling valley hills along the horizon (eliminates flat world edge)
 * - Utility poles with catenary overhead power lines + gritty street clutter
 *   (dumpsters, curb storm drains, wall AC units)
 * - Dynamic rain wetness on road & sidewalks
 * - Golden-hour dust motes & night fireflies
 */

/**
 * Horizon valley ridges are now rendered seamlessly inside the camera-centered
 * sky dome shader (scene.js) so they never block Route 9 or clip on mobile.
 */
export function buildValleyHorizon(scene) {
  const group = new THREE.Group();
  group.name = 'valley-horizon';
  scene.add(group);
  return group;
}

/**
 * Small-town silhouette details: wooden utility poles with sagging overhead
 * power lines, commercial dumpsters, curb storm drains, and AC condensers.
 */
export function buildStreetDetails(scene, quality = {}) {
  const group = new THREE.Group();
  group.name = 'street-details';

  const parts = new Parts(true);
  const northWalkOuter = STREET.roadCenterZ + STREET.roadWidth / 2 + STREET.sidewalkWidth + 0.35;
  const poleXs = [-46, -24, -4, 18, 44, 62];
  const poleHeight = 7.4;
  const crossY = poleHeight - 0.55;
  const wireOffsets = [-0.62, 0.0, 0.62];

  // Utility poles + crossarms + ceramic insulators along the north utility strip.
  for (const x of poleXs) {
    parts.surface('woodRaw');
    parts.cylinder(0x4b3b2d, 0.105, 0.145, poleHeight, x, poleHeight / 2, northWalkOuter, 0, 0, 0, 8);
    parts.box(0x524133, 0.14, 0.13, 1.55, x, crossY, northWalkOuter);
    // Diagonal metal brace under crossarm.
    parts.surface('metal');
    parts.box(0x3a3e42, 0.04, 0.04, 0.72, x, crossY - 0.24, northWalkOuter - 0.28, 0.55, 0, 0);
    parts.box(0x3a3e42, 0.04, 0.04, 0.72, x, crossY - 0.24, northWalkOuter + 0.28, -0.55, 0, 0);
    for (const wz of wireOffsets) {
      parts.cylinder(0x5d6e74, 0.032, 0.04, 0.09, x, crossY + 0.1, northWalkOuter + wz, 0, 0, 0, 6);
    }
    scene.userData.colliders?.addTree?.({ id: 'utility-pole-' + x, x, z: northWalkOuter, radius: 0.18 });
  }

  // Sagging overhead power lines connecting consecutive utility poles.
  const wirePoints = [];
  const segsPerSpan = 10;
  for (let i = 0; i < poleXs.length - 1; i++) {
    const x0 = poleXs[i];
    const x1 = poleXs[i + 1];
    const span = x1 - x0;
    const sag = Math.min(0.85, span * 0.028);
    for (const wz of wireOffsets) {
      const z = northWalkOuter + wz;
      for (let s = 0; s < segsPerSpan; s++) {
        const t0 = s / segsPerSpan;
        const t1 = (s + 1) / segsPerSpan;
        const y0 = crossY + 0.14 - 4 * sag * t0 * (1 - t0);
        const y1 = crossY + 0.14 - 4 * sag * t1 * (1 - t1);
        wirePoints.push(
          x0 + span * t0, y0, z,
          x0 + span * t1, y1, z
        );
      }
    }
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePoints, 3));
  const wires = new THREE.LineSegments(
    wireGeo,
    new THREE.LineBasicMaterial({ color: 0x1b1e22, transparent: true, opacity: 0.85 })
  );
  wires.name = 'power-lines';
  group.add(wires);

  // Commercial dumpsters tucked beside the Market and Laundromat.
  const dumpsters = [
    { id: 'dumpster-market', x: 22.1, z: 2.8 + NORTH_FRONTAGE_OFFSET + 4.8, ry: Math.PI / 2 },
    { id: 'dumpster-laundromat', x: 24.4, z: -11.4, ry: 0 }
  ];
  for (const d of dumpsters) {
    parts.setFrame(d.x, 0, d.z, d.ry);
    parts.surface('metal');
    parts.box(0x2d4234, 1.55, 1.05, 1.05, 0, 0.56, 0);
    // Side lift pockets
    parts.box(0x233429, 0.14, 0.24, 1.12, -0.78, 0.52, 0);
    parts.box(0x233429, 0.14, 0.24, 1.12, 0.78, 0.52, 0);
    // Slightly ajar dark rubber lids
    parts.surface('rubber');
    parts.box(0x1f2124, 0.74, 0.06, 1.08, -0.39, 1.12, 0, 0.04, 0, 0.05);
    parts.box(0x1f2124, 0.74, 0.06, 1.08, 0.39, 1.11, 0, 0, 0, -0.02);
    // Casters
    parts.box(0x18191b, 0.12, 0.08, 0.12, -0.62, 0.04, -0.4);
    parts.box(0x18191b, 0.12, 0.08, 0.12, 0.62, 0.04, -0.4);
    parts.box(0x18191b, 0.12, 0.08, 0.12, -0.62, 0.04, 0.4);
    parts.box(0x18191b, 0.12, 0.08, 0.12, 0.62, 0.04, 0.4);
    parts.resetFrame();

    if (typeof document !== 'undefined') {
      const blob = createContactBlob({ rx: 1.05, rz: 0.78, strength: 0.85 }, { shadows: !!quality.shadows });
      blob.position.set(d.x, 0.014, d.z);
      group.add(blob);
    }
    scene.userData.colliders?.addHouse?.({ id: d.id, x: d.x, z: d.z, width: 1.65, depth: 1.15, rotY: d.ry });
  }

  // Wall-mounted AC condenser units on the Market and Clinic flanks.
  const acUnits = [
    { x: 22.8, y: 0.45, z: 2.8 + NORTH_FRONTAGE_OFFSET + 8.5, ry: Math.PI / 2 },
    { x: -26.7, y: 0.45, z: 3.1 + NORTH_FRONTAGE_OFFSET + 4.4, ry: -Math.PI / 2 }
  ];
  for (const ac of acUnits) {
    parts.setFrame(ac.x, ac.y, ac.z, ac.ry);
    parts.surface('metal');
    parts.box(0x7c827e, 0.76, 0.62, 0.38, 0, 0, 0);
    parts.box(0x282d30, 0.44, 0.44, 0.04, -0.1, 0, 0.19);
    parts.box(0x525856, 0.16, 0.48, 0.04, 0.24, 0, 0.19);
    parts.resetFrame();
  }

  // Realistic curbside utility cabinets along the north utility strip (clear of sidewalks & drives).
  const utilityBoxes = [
    { id: 'utility-box-clinic', x: -22.5, z: northWalkOuter + 0.15, rotY: Math.PI },
    { id: 'utility-box-market', x: 20.6, z: northWalkOuter + 0.15, rotY: Math.PI },
    { id: 'utility-box-park', x: 50.8, z: northWalkOuter + 0.15, rotY: Math.PI }
  ];
  for (const ub of utilityBoxes) {
    placeGltfProp(group, './assets/models/props/utility-box.glb', {
      name: ub.id,
      x: ub.x,
      y: 0,
      z: ub.z,
      rotY: ub.rotY,
      targetHeight: 1.12,
      shadows: !!quality.shadows
    });
    if (typeof document !== 'undefined') {
      const blob = createContactBlob({ rx: 0.62, rz: 0.36, strength: 0.75 }, { shadows: !!quality.shadows });
      blob.position.set(ub.x, 0.014, ub.z);
      group.add(blob);
    }
    scene.userData.colliders?.addHouse?.({ id: ub.id, x: ub.x, z: ub.z, width: 0.96, depth: 0.48, rotY: ub.rotY });
  }

  // Wall-mounted electrical power/meter boxes on the Market & Clinic flanks.
  const powerBoxes = [
    { name: 'power-box-market', x: 22.92, y: 1.15, z: 2.8 + NORTH_FRONTAGE_OFFSET + 6.8, rotY: -Math.PI / 2 },
    { name: 'power-box-clinic', x: -26.82, y: 1.15, z: 3.1 + NORTH_FRONTAGE_OFFSET + 3.0, rotY: Math.PI / 2 }
  ];
  for (const pb of powerBoxes) {
    placeGltfProp(group, './assets/models/props/power-box.glb', {
      name: pb.name,
      x: pb.x,
      y: pb.y,
      z: pb.z,
      rotY: pb.rotY,
      targetHeight: 0.56,
      shadows: !!quality.shadows
    });
  }

  // Realistic orange/white traffic cones near curbside utility service shoulders.
  const cones = [
    { name: 'traffic-cone-1', x: 21.55, z: northWalkOuter - 0.12 },
    { name: 'traffic-cone-2', x: 19.95, z: northWalkOuter - 0.16 },
    { name: 'traffic-cone-3', x: -43.5, z: -2.95 }
  ];
  for (const cone of cones) {
    placeGltfProp(group, './assets/models/props/traffic-cone.glb', {
      name: cone.name,
      x: cone.x,
      y: SURFACE_Y.walk,
      z: cone.z,
      targetHeight: 0.72,
      shadows: !!quality.shadows
    });
  }

  // Curbside storm-drain grates along both gutters.
  const southGutterZ = STREET.roadCenterZ - STREET.roadWidth / 2 + 0.26;
  const northGutterZ = STREET.roadCenterZ + STREET.roadWidth / 2 - 0.26;
  parts.surface('metal');
  for (const x of [-18, 6, 28]) {
    for (const z of [southGutterZ, northGutterZ]) {
      parts.box(0x232629, 0.72, 0.016, 0.34, x, SURFACE_Y.road + 0.004, z);
      for (let b = -3; b <= 3; b++) {
        parts.box(0x3a3f44, 0.035, 0.02, 0.28, x + b * 0.088, SURFACE_Y.road + 0.008, z);
      }
    }
  }

  const mesh = new THREE.Mesh(parts.merge(), createVertexMaterial({ metalness: 0.18 }));
  mesh.name = 'street-clutter';
  mesh.castShadow = !!quality.shadows;
  mesh.receiveShadow = !!quality.shadows;
  group.add(mesh);

  // Realistic CC0 curbside benches and trash cans along Maple Lane's north sidewalk.
  const curbBenchSpots = [
    { name: 'street-bench-market', x: 26.5, z: northWalkOuter + 0.18 },
    { name: 'street-bench-post', x: 53.5, z: northWalkOuter + 0.18 }
  ];
  for (const b of curbBenchSpots) {
    placeGltfProp(group, './assets/models/props/park-bench.glb', {
      name: b.name,
      x: b.x,
      y: SURFACE_Y.walk,
      z: b.z,
      rotY: Math.PI,
      fitSize: [1.75, 0.92, 0.60],
      shadows: !!quality.shadows
    });
  }
  const curbTrashSpots = [
    { name: 'street-trash-market', x: 28.1, z: northWalkOuter + 0.12 },
    { name: 'street-trash-post', x: 55.2, z: northWalkOuter + 0.12 }
  ];
  for (const t of curbTrashSpots) {
    placeGltfProp(group, './assets/models/props/trash-can.glb', {
      name: t.name,
      x: t.x,
      y: SURFACE_Y.walk,
      z: t.z,
      targetHeight: 0.90,
      shadows: !!quality.shadows
    });
  }

  scene.add(group);
  return group;
}

/**
 * Darkens and glosses up the asphalt road and sidewalks when raining so
 * streetlights and sky reflect off wet pavement.
 */
export function updateWetSurfaces(scene, rainAmount, snowCover = 0) {
  const wet = Math.max(0, Math.min(1, Number(rainAmount) || 0));
  const snow = Math.max(0, Math.min(1, Number(snowCover) || 0));
  // Roads get a light slushy dusting (traffic keeps them mostly clear);
  // sidewalks whiten more; the lawn takes full snow through its shader.
  for (const name of ['road', 'country-asphalt']) {
    const road = scene?.getObjectByName?.(name);
    if (road?.material) {
      road.material.roughness = 0.90 - Math.max(wet * 0.72, snow * 0.3);
      road.material.envMapIntensity = 0.45 + wet * 1.45;
      const c = (1 - wet * 0.30) * (1 - snow * 0.3) + snow * 0.3 * 1.55;
      road.material.color.setRGB(c, c, c * (1 + wet * 0.05 + snow * 0.03));
    }
  }
  for (const name of ['sidewalk-north', 'sidewalk-south']) {
    const walk = scene?.getObjectByName?.(name);
    if (walk?.material) {
      walk.material.roughness = 0.90 - wet * 0.58;
      walk.material.envMapIntensity = 0.35 + wet * 1.05;
      const c = (1 - wet * 0.22) * (1 - snow * 0.6) + snow * 0.6 * 1.3;
      walk.material.color.setRGB(c, c, c * (1 + wet * 0.04 + snow * 0.03));
    }
  }
  const ground = scene?.getObjectByName?.('ground');
  const u = ground?.material?.userData?.snow;
  if (u) u.value = snow;
}

/**
 * Ambient golden-hour dust motes & warm nighttime fireflies floating near the
 * player. Single Points draw call, mobile-safe.
 */
function makeSoftParticleTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.28, 'rgba(255, 252, 235, 0.75)');
  g.addColorStop(0.62, 'rgba(255, 240, 190, 0.20)');
  g.addColorStop(1, 'rgba(255, 240, 190, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createAmbientParticles(scene, quality = {}) {
  const count = quality.shadows ? 75 : 38;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);
  const spanX = 34;
  const spanZ = 34;

  for (let i = 0; i < count; i++) {
    seeds[i * 3] = (Math.random() - 0.5) * spanX;
    seeds[i * 3 + 1] = 0.45 + Math.random() * 2.8;
    seeds[i * 3 + 2] = (Math.random() - 0.5) * spanZ;
    positions[i * 3] = seeds[i * 3];
    positions[i * 3 + 1] = seeds[i * 3 + 1];
    positions[i * 3 + 2] = seeds[i * 3 + 2];
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: 0xffe4a0,
    size: quality.shadows ? 0.14 : 0.17,
    map: makeSoftParticleTexture(),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'ambient-particles';
  points.frustumCulled = false;
  scene.add(points);

  let t = 0;
  return {
    points,
    update(delta, { playerPos, minutes = 600, rain = 0 } = {}) {
      t += Math.max(0, Math.min(0.1, Number(delta) || 0));
      // Strongest at golden hour / dusk / night; suppressed in rain.
      const evening = THREE.MathUtils.smoothstep(minutes, 16 * 60 + 30, 19 * 60 + 30);
      const morning = 1 - THREE.MathUtils.smoothstep(minutes, 5 * 60, 7 * 60 + 30);
      const night = Math.min(1, evening + morning);
      const golden = Math.exp(-(((minutes - (17 * 60 + 30)) / 95) ** 2));
      const dry = Math.max(0, 1 - rain * 2.5);
      const vis = Math.max(night * 0.72, golden * 0.48) * dry;
      points.visible = vis > 0.02;
      if (!points.visible) return;

      // Warm amber-green fireflies at night, soft gold dust in golden hour.
      mat.color.setHex(night > 0.55 ? 0xd8f078 : 0xffdf9e);
      mat.opacity = vis * (0.72 + 0.28 * Math.sin(t * 2.2));

      const px = playerPos ? playerPos.x : 0;
      const pz = playerPos ? playerPos.z : 0;
      const attr = geo.attributes.position;
      for (let i = 0; i < count; i++) {
        const sx = seeds[i * 3];
        const sy = seeds[i * 3 + 1];
        const sz = seeds[i * 3 + 2];
        const x = px + ((((sx + Math.sin(t * 0.35 + i) * 1.4) + spanX / 2) % spanX + spanX) % spanX) - spanX / 2;
        const z = pz + ((((sz + Math.cos(t * 0.28 + i * 1.3) * 1.4) + spanZ / 2) % spanZ + spanZ) % spanZ) - spanZ / 2;
        const y = sy + Math.sin(t * 0.8 + i * 2.1) * 0.28;
        attr.setXYZ(i, x, y, z);
      }
      attr.needsUpdate = true;
    }
  };
}
