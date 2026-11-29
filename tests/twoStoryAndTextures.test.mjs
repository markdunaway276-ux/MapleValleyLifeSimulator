import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./helpers/threeHook.mjs', import.meta.url));

const THREE = await import('three');
const { sharpenGltfTextures } = await import('../src/world/gltf.js');
const { houseFloorHeight } = await import('../src/world/houseUpgrades.js');
const { SECOND_FLOOR_Y, STAIRWELL, KENNEY_INNER } = await import('../src/world/interior.js');

test('sharpenGltfTextures raises anisotropy to 16 on all texture slots of loaded GLB meshes', () => {
  const scene = new THREE.Group();
  const map = new THREE.Texture();
  const normalMap = new THREE.Texture();
  assert.equal(map.anisotropy, 1);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ map, normalMap })
  );
  scene.add(mesh);

  sharpenGltfTextures({ scene });
  assert.equal(map.anisotropy, 16);
  assert.equal(normalMap.anisotropy, 16);
  assert.equal(map.minFilter, THREE.LinearMipmapLinearFilter);
  assert.equal(map.magFilter, THREE.LinearFilter);
});

test('houseFloorHeight ramps smoothly along the staircase and holds SECOND_FLOOR_Y upstairs', () => {
  const midX = (STAIRWELL.minX + STAIRWELL.maxX) / 2;
  const midZ = (STAIRWELL.minZ + STAIRWELL.maxZ) / 2;

  // Outdoors returns 0.
  assert.equal(houseFloorHeight(0, 5, 0), 0);
  // Downstairs living room returns 0.
  assert.equal(houseFloorHeight(-2.5, -7.8, 0), 0);
  // Bottom of stairs is 0, midpoint is half of SECOND_FLOOR_Y, top is SECOND_FLOOR_Y.
  assert.equal(houseFloorHeight(midX, STAIRWELL.maxZ, 0), 0);
  assert.ok(Math.abs(houseFloorHeight(midX, midZ, 1.0) - SECOND_FLOOR_Y / 2) < 0.05);
  assert.equal(houseFloorHeight(midX, STAIRWELL.minZ, SECOND_FLOOR_Y), SECOND_FLOOR_Y);
  // Walking around upstairs keeps SECOND_FLOOR_Y.
  assert.equal(houseFloorHeight(KENNEY_INNER.west + 1.0, -7.8, SECOND_FLOOR_Y), SECOND_FLOOR_Y);
});
