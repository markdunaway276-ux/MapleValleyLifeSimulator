// Run from the repo root with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./helpers/threeHook.mjs', import.meta.url));

const THREE = await import('three');
const { LOOK } = await import('../src/world/palette.js');
const { GradeShader } = await import('../src/world/post.js');
const { createVertexMaterial, useWorldGrit, useVertexEmissive } = await import('../src/world/surfaces.js');
const { buildValleyHorizon, buildStreetDetails, updateWetSurfaces, createAmbientParticles } = await import('../src/world/atmosphere.js');

function fakeShader() {
  return {
    vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
    fragmentShader: [
      '#include <common>',
      'void main() {',
      '#include <color_fragment>',
      '#include <roughnessmap_fragment>',
      '#include <normal_fragment_maps>',
      '#include <emissivemap_fragment>',
      '}'
    ].join('\n')
  };
}

test('createVertexMaterial composes vertex roughness, world grit, and vertex emissive hooks', () => {
  const m = useVertexEmissive(createVertexMaterial({ metalness: 0.04, emissive: 0xffffff }));
  assert.equal(m.userData.vertexRoughness, true);
  assert.equal(m.userData.worldGrit, true);
  assert.equal(m.userData.vertexEmissive, true);

  const shader = fakeShader();
  m.onBeforeCompile(shader);

  assert.match(shader.vertexShader, /attribute float aRough;/);
  assert.match(shader.vertexShader, /vGritWorldPos =/);
  assert.match(shader.vertexShader, /vGritWorldNormal =/);
  assert.match(shader.fragmentShader, /float roughnessFactor = roughness \* vRough;/);
  assert.match(shader.fragmentShader, /gritSplash/);
  assert.match(shader.fragmentShader, /gritMicro/);
  assert.doesNotMatch(shader.fragmentShader, /dFdx\(/);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance \*= vColor\.rgb;/);
  assert.match(shader.fragmentShader, /roofMatMask/);
  assert.match(shader.fragmentShader, /brickMask/);
  assert.match(shader.fragmentShader, /sidingMask/);
  assert.match(m.customProgramCacheKey(), /vertex-roughness-v1\|world-grit-v3:.*\|vertex-emissive-v2/);
});

test('useWorldGrit patches plain MeshStandardMaterial and is idempotent', () => {
  const m = new THREE.MeshStandardMaterial({ color: 0x989386, roughness: 0.95 });
  useWorldGrit(m, { strength: 1.1, groundGrime: 0.3 });
  const keyOnce = m.customProgramCacheKey();
  useWorldGrit(m, { strength: 0.5 });
  assert.equal(m.customProgramCacheKey(), keyOnce);

  const shader = fakeShader();
  m.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /float gritBaseRough = roughness;/);
  assert.match(shader.fragmentShader, /#include <roughnessmap_fragment>/);
  assert.match(shader.fragmentShader, /roughnessFactor = clamp\(roughnessFactor \+/);
});

test('GradeShader wires gritty grade uniforms including sharpen and highlight bloom', () => {
  assert.equal(GradeShader.uniforms.sharpen.value, LOOK.grade.sharpen);
  assert.equal(GradeShader.uniforms.bloom.value, LOOK.grade.bloom);
  assert.equal(GradeShader.uniforms.bloomThreshold.value, LOOK.grade.bloomThreshold);
  assert.ok(GradeShader.uniforms.resolution.value.isVector2);
  assert.match(GradeShader.fragmentShader, /sampleBloom\(vUv, px\)/);
  assert.match(GradeShader.fragmentShader, /edge \* sharpen/);
});

test('atmosphere builders add valley horizon, power lines, street clutter, wet roads, and fireflies', () => {
  const scene = new THREE.Scene();
  const road = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ roughness: 0.90 }));
  road.name = 'road';
  const walk = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ roughness: 0.90 }));
  walk.name = 'sidewalk-north';
  scene.add(road, walk);

  const horizon = buildValleyHorizon(scene, { shadows: true });
  assert.equal(horizon.name, 'valley-horizon');
  assert.equal(horizon.children.length, 0);

  const details = buildStreetDetails(scene, { shadows: true });
  assert.ok(details.getObjectByName('power-lines'));
  assert.ok(details.getObjectByName('street-clutter'));

  updateWetSurfaces(scene, 0);
  assert.ok(Math.abs(road.material.roughness - 0.90) < 1e-6);
  updateWetSurfaces(scene, 1);
  assert.ok(road.material.roughness < 0.35);
  assert.ok(road.material.envMapIntensity > 1.5);
  assert.ok(walk.material.roughness < 0.45);

  const particles = createAmbientParticles(scene, { shadows: true });
  particles.update(0.05, { playerPos: { x: 0, z: 0 }, minutes: 12 * 60, rain: 0 });
  assert.equal(particles.points.visible, false);
  particles.update(0.05, { playerPos: { x: 0, z: 0 }, minutes: 21 * 60, rain: 0 });
  assert.equal(particles.points.visible, true);
  particles.update(0.05, { playerPos: { x: 0, z: 0 }, minutes: 21 * 60, rain: 0.8 });
  assert.equal(particles.points.visible, false);
});

test('graphics overhaul: 3D instanced foliage, headless sky envMap guard, and pickup headlight beams work cleanly', async () => {
  const { buildGroundFoliage } = await import('../src/world/foliage.js');
  const { createSkyEnvMap } = await import('../src/world/envMap.js');
  const { createPlayerPickup } = await import('../src/world/pickup.js');

  const scene = new THREE.Scene();
  const foliage = buildGroundFoliage(scene, { shadows: true });
  assert.ok(foliage.group.getObjectByName('foliage-grass-tufts'));
  assert.ok(foliage.group.getObjectByName('foliage-fallen-leaves'));
  assert.ok(foliage.group.getObjectByName('foliage-wildflowers'));
  assert.ok(foliage.group.getObjectByName('foliage-drifting-leaves'));
  foliage.update(0.05, { playerPos: { x: 0, z: 0 }, rain: 0 });
  assert.equal(foliage.group.getObjectByName('foliage-drifting-leaves').visible, true);
  foliage.update(0.05, { playerPos: { x: 0, z: 0 }, rain: 0.9 });
  assert.equal(foliage.group.getObjectByName('foliage-drifting-leaves').visible, false);

  // Headless renderer without WebGL context safely no-ops.
  const env = createSkyEnvMap(null, scene, { shadows: true });
  assert.doesNotThrow(() => env.update({ skyTop: 0x4a7ea4, skyBottom: 0xc2d2dc }, 1));
  assert.doesNotThrow(() => env.dispose());

  // Pickup volumetric headlights toggle on at night and off at midday.
  const car = createPlayerPickup({ shadows: true });
  const headlights = car.getObjectByName('pickup-headlights');
  assert.ok(headlights);
  car.userData.updateHeadlights(12 * 60, 0, false);
  assert.equal(headlights.visible, false);
  car.userData.updateHeadlights(21 * 60, 0, true);
  assert.equal(headlights.visible, true);
});

test('living world bundle and live Look Presets work cleanly across time, rain, driving, and TV state', async () => {
  const { buildLivingWorld } = await import('../src/world/livingWorld.js');
  const { createDisplay, LOOK_PRESETS } = await import('../src/systems/display.js');

  const applied = { preset: null, strength: null, grain: null };
  const renderer = { toneMappingExposure: 1 };
  const post = {
    setPreset(p) { applied.preset = p; },
    setGradeStrength(v) { applied.strength = v; },
    setGrain(on) { applied.grain = on; }
  };
  const display = createDisplay({ renderer, post, storage: null });
  assert.equal(display.get().preset, 'classic');
  display.setPreset('autumn');
  assert.equal(display.get().preset, 'autumn');
  assert.equal(applied.preset, LOOK_PRESETS.autumn);
  assert.ok(renderer.toneMappingExposure > 1.08);
  display.setPreset('unknown-id');
  assert.equal(display.get().preset, 'classic');

  const scene = new THREE.Scene();
  const lw = buildLivingWorld(scene, { shadows: true });
  assert.ok(lw.group.getObjectByName('chimney-smoke'));
  assert.ok(lw.group.getObjectByName('pickup-exhaust'));
  assert.ok(lw.group.getObjectByName('rain-puddles'));
  assert.ok(lw.group.getObjectByName('sky-birds'));
  assert.ok(lw.group.getObjectByName('powerline-crows'));
  assert.ok(lw.group.getObjectByName('interior-sunbeams'));
  assert.ok(lw.group.getObjectByName('tv-wall-glow'));

  // Clear morning: chimney smoke, birds, and sunbeams visible; puddles hidden; TV off.
  lw.update(0.05, { minutes: 8 * 60 + 30, rain: 0, driving: false, tvOn: false });
  assert.equal(lw.group.getObjectByName('chimney-smoke').visible, true);
  assert.equal(lw.group.getObjectByName('sky-birds').visible, true);
  assert.equal(lw.group.getObjectByName('interior-sunbeams').visible, true);
  assert.equal(lw.group.getObjectByName('rain-puddles').visible, false);
  assert.equal(lw.group.getObjectByName('tv-wall-glow').intensity, 0);

  // Rainy night with TV on: puddles fill and show, birds hidden, TV bounce light active.
  for (let i = 0; i < 40; i++) lw.update(0.1, { minutes: 21 * 60, rain: 0.85, driving: false, tvOn: true });
  assert.equal(lw.group.getObjectByName('rain-puddles').visible, true);
  assert.equal(lw.group.getObjectByName('sky-birds').visible, false);
  assert.ok(lw.group.getObjectByName('tv-wall-glow').intensity > 2);

  // Driving with either a Three.js Object3D or car API wrapper never throws and activates exhaust.
  const carMesh = new THREE.Group();
  lw.update(0.05, { minutes: 12 * 60, rain: 0, car: carMesh, driving: true, tvOn: false });
  assert.equal(lw.group.getObjectByName('pickup-exhaust').visible, true);
  lw.update(0.05, { minutes: 12 * 60, rain: 0, car: { object: carMesh }, driving: true, tvOn: false });
  assert.equal(lw.group.getObjectByName('pickup-exhaust').visible, true);
});

test('valley graphics upgrades: normal relief, 3D mountains, night porch spills, waving flags, tree sway, and storm effects', async () => {
  const { buildValleyGraphics } = await import('../src/world/valleyGraphics.js');

  // Verify analytical normal relief in surfaces.js (with zero dFdx calls).
  const mat = createVertexMaterial();
  const sh = fakeShader();
  mat.onBeforeCompile(sh);
  assert.match(sh.fragmentShader, /reliefDist/);
  assert.doesNotMatch(sh.fragmentShader, /dFdx\(/);

  const scene = new THREE.Scene();
  const tree = new THREE.Group();
  tree.name = 'tree';
  scene.add(tree);

  const vg = buildValleyGraphics(scene, { shadows: true });
  assert.ok(vg.group.getObjectByName('valley-mountains-3d'));
  assert.ok(vg.group.getObjectByName('valley-pine-ridge'));
  assert.ok(vg.group.getObjectByName('night-porch-spills'));
  assert.ok(vg.group.getObjectByName('valley-flags'));
  assert.ok(vg.group.getObjectByName('rain-splashes'));
  assert.ok(vg.group.getObjectByName('storm-lightning'));

  // Midday dry: porch spills & rain splashes hidden, tree gently sways.
  vg.update(0.1, { playerPos: { x: 0, z: 0 }, minutes: 12 * 60, rain: 0 });
  assert.equal(vg.group.getObjectByName('night-porch-spills').visible, false);
  assert.equal(vg.group.getObjectByName('rain-splashes').visible, false);
  assert.notEqual(tree.rotation.z, 0);

  // Night storm: porch spills & rain splashes visible.
  vg.update(0.1, { playerPos: { x: 0, z: 0 }, minutes: 21 * 60, rain: 0.85 });
  assert.equal(vg.group.getObjectByName('night-porch-spills').visible, true);
  assert.equal(vg.group.getObjectByName('rain-splashes').visible, true);
});

test('Part 1 living town: AI traffic drives & yields for player, NPCs open umbrellas in rain, and park squirrels scurry', async () => {
  const { buildTownTraffic } = await import('../src/world/traffic.js');
  const { createNpc } = await import('../src/world/npc.js');
  const { buildLivingWorld } = await import('../src/world/livingWorld.js');

  const scene = new THREE.Scene();
  const traffic = buildTownTraffic(scene, { shadows: true });
  assert.equal(traffic.cars.length, 3);
  const car0 = traffic.cars[0];
  const startX = car0.x;

  // Hidden during opening drive.
  traffic.update(0.1, { minutes: 12 * 60, rain: 0, opening: true });
  assert.equal(traffic.root.visible, false);

  // Drives forward when road is clear.
  traffic.update(0.1, { minutes: 12 * 60, rain: 0, opening: false });
  assert.equal(traffic.root.visible, true);
  assert.ok(car0.x > startX);

  // Brakes & yields when player stands directly ahead in the same lane.
  const aheadX = car0.x + car0.dir * 4.5;
  traffic.update(0.1, { minutes: 21 * 60, rain: 0, playerPos: { x: aheadX, z: car0.z }, opening: false });
  assert.equal(car0.braking, true);
  assert.equal(car0.cones.visible, true);

  // Outdoor NPC pops open umbrella when raining and closes it when dry.
  const prevDoc = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      width: 64, height: 64,
      getContext: () => ({
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {},
        createRadialGradient: () => ({ addColorStop() {} }),
        fillRect() {}, clearRect() {}
      })
    })
  };
  try {
    const npc = createNpc({
      id: 'test-sam',
      name: 'Sam',
      patrol: { x0: -5, x1: 5, startX: 0, z: -2.5 },
      colors: { shirt: 0x446688, pants: 0x333333, shoes: 0x222222 }
    }, scene, { shadows: false });
    const umbrella = npc.group.getObjectByName('npc-umbrella');
    assert.ok(umbrella);
    npc.update(0.05, { minutes: 12 * 60, raining: false });
    assert.equal(umbrella.visible, false);
    npc.update(0.05, { minutes: 12 * 60, raining: true });
    assert.equal(umbrella.visible, true);
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }

  // Park squirrels scurry during dry daytime and hide in heavy rain.
  const lw = buildLivingWorld(scene, { shadows: true });
  const squirrels = lw.group.getObjectByName('park-squirrels');
  assert.ok(squirrels);
  lw.update(0.1, { minutes: 12 * 60, rain: 0 });
  assert.equal(squirrels.visible, true);
  for (const sq of squirrels.children) {
    assert.ok(sq.position.toArray().every(Number.isFinite), 'a real position (a NaN height hid them completely)');
    assert.ok(sq.position.y >= 0 && sq.position.y < 0.1, 'on the grass');
  }
  lw.update(0.1, { minutes: 12 * 60, rain: 0.85 });
  assert.equal(squirrels.visible, false);
});

test('Part 2 audio & camera: Maple FM Radio cycles stations/volume cleanly and Camera supports zoom & film filters', async () => {
  const { createRadio, RADIO_STATIONS } = await import('../src/systems/radio.js');
  const { CAMERA_FILTERS } = await import('../src/ui/phone/photos.js');

  assert.ok(RADIO_STATIONS.length >= 4);
  const radio = createRadio({ isMuted: () => false });
  assert.equal(radio.getState().stationId, 'off');
  assert.equal(radio.getState().playing, false);

  const s1 = radio.cycleStation();
  assert.equal(s1.stationId, 'acoustic');
  assert.equal(s1.playing, true);

  radio.setVolume(0.75);
  assert.equal(radio.getState().volume, 0.75);

  radio.setStation('off');
  assert.equal(radio.getState().playing, false);
  radio.dispose();

  assert.ok(CAMERA_FILTERS.length >= 4);
  assert.equal(CAMERA_FILTERS[0].id, 'none');
});

test('puddles fill in the rain, then shrink and dry over a few minutes (or go at once with the option off)', async () => {
  const { buildLivingWorld, stepPuddleWater, PUDDLES } = await import('../src/world/livingWorld.js');
  assert.ok(stepPuddleWater(0, 1, PUDDLES.fill) > 0.9, 'full after the fill time');
  assert.ok(Math.abs(stepPuddleWater(1, 0, PUDDLES.dry / 2) - 0.5) < 1e-9, 'drains linearly');
  assert.equal(stepPuddleWater(0.6, 0.4, 1000), 0.4, 'never below the rain still falling');

  const lw = buildLivingWorld(new THREE.Scene(), { shadows: false });
  const group = lw.group.getObjectByName('rain-puddles');
  assert.ok(group.children.length >= 20, 'more puddles than the original ten');
  const run = (secs, rain, opts = {}) => { for (let t = 0; t < secs; t += 0.1) lw.update(0.1, { minutes: 12 * 60, rain, ...opts }); };
  run(1, 0);
  run(30, 0.9);
  const shown = () => group.children.filter((m) => m.visible).length;
  const all = shown();
  assert.equal(all, group.children.length);
  const size0 = group.children[0].scale.x;
  run(60, 0);
  assert.equal(group.visible, true, 'still there a minute after the rain');
  assert.ok(group.children[0].scale.x < size0, 'shrinking');
  run(90, 0);
  assert.ok(shown() > 0 && shown() < all, 'the small ones dry first');
  run(PUDDLES.dry, 0);
  assert.equal(group.visible, false, 'dry in the end');

  run(30, 0.9, { puddlesDry: false });
  run(0.2, 0, { puddlesDry: false });
  assert.equal(group.visible, false, 'option off: gone when the rain stops');
});

test('ground foliage: fuller grass clumps, snow covers leaves and grass, paving gets cleared onto grass', async () => {
  const { buildGroundFoliage, createGrassTuftGeometry } = await import('../src/world/foliage.js');
  const tuft = createGrassTuftGeometry();
  assert.equal(tuft.attributes.position.count / 3, 21, 'seven two-segment blades');
  assert.ok(tuft.attributes.color, 'darker root, lighter tip');

  const scene = new THREE.Scene();
  // A paved slab in the middle of a lawn zone.
  const slab = new THREE.Mesh(new THREE.BoxGeometry(30, 0.1, 10), new THREE.MeshStandardMaterial());
  slab.position.set(0, 0.03, -16);
  scene.add(slab);
  const foliage = buildGroundFoliage(scene, { shadows: true });
  const grass = foliage.group.getObjectByName('foliage-grass-tufts');
  const leaves = foliage.group.getObjectByName('foliage-fallen-leaves');
  const flowers = foliage.group.getObjectByName('foliage-wildflowers');
  assert.ok(grass.count > 1500, 'lots of tufts on high quality');

  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  let onSlab = 0;
  let hidden = 0;
  for (const mesh of [grass, leaves, flowers]) {
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      if (m.elements[0] === 0 && m.elements[5] === 0 && m.elements[10] === 0) { hidden++; continue; }
      p.setFromMatrixPosition(m);
      if (Math.abs(p.x) < 15 && Math.abs(p.z + 16) < 5) onSlab++;
    }
  }
  assert.equal(onSlab, 0, 'nothing left on the paving');
  assert.ok(hidden < 5, 'moved onto grass rather than hidden');

  const full = { grass: grass.count, leaves: leaves.count, flowers: flowers.count };
  foliage.update(0.05, { playerPos: { x: 0, z: 0 }, snow: 0.3 });
  assert.ok(leaves.count < full.leaves && leaves.count > 0, 'a light snow covers some leaves');
  assert.equal(grass.count, full.grass);
  foliage.update(0.05, { playerPos: { x: 0, z: 0 }, snow: 1 });
  assert.equal(leaves.visible, false);
  assert.equal(flowers.visible, false);
  assert.ok(grass.count < full.grass * 0.2, 'deep snow: only a few tufts poke through');
  assert.equal(foliage.group.getObjectByName('foliage-drifting-leaves').visible, false);
  foliage.update(0.05, { playerPos: { x: 0, z: 0 }, snow: 0 });
  assert.equal(leaves.count, full.leaves, 'all back when it melts');
});
