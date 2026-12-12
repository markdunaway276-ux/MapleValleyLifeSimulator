// Run from the repo root with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

register(new URL('./helpers/threeHook.mjs', import.meta.url));

const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { createPlayerPickup, fitRidgeback } = await import('../src/world/pickup.js');
const { poseCarWheels } = await import('../src/world/props.js');

/** Load ridgeback.glb in Node: textures need a browser, so they are left out here. */
async function loadRidgeback() {
  const glb = readFileSync(new URL('../assets/models/vehicles/ridgeback.glb', import.meta.url));
  const jsonLength = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'));
  for (const material of json.materials || []) {
    const pbr = material.pbrMetallicRoughness || {};
    delete pbr.baseColorTexture;
    delete pbr.metallicRoughnessTexture;
    delete material.emissiveTexture;
    delete material.normalTexture;
  }
  delete json.textures;
  delete json.images;
  delete json.samplers;
  // rebuild the .glb with the trimmed JSON (the binary chunk is kept as it is)
  const binChunk = glb.subarray(20 + jsonLength);
  let text = JSON.stringify(json);
  while (Buffer.byteLength(text) % 4) text += ' ';
  const jsonChunk = Buffer.from(text);
  const out = Buffer.alloc(12 + 8 + jsonChunk.length + binChunk.length);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(jsonChunk.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jsonChunk.copy(out, 20);
  binChunk.copy(out, 20 + jsonChunk.length);
  const buffer = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
  return new Promise((resolve, reject) => new GLTFLoader().parse(buffer, '', resolve, reject));
}

test('the Ridgeback fits the player truck: wheels, tailgate, seat and size', async () => {
  const { scene: model } = await loadRidgeback();
  const car = createPlayerPickup({ shadows: false });
  assert.equal(fitRidgeback(car, model), true);

  const wheels = car.userData.wheels;
  assert.equal(wheels.length, 4);
  const [fl, fr, rl, rr] = wheels.map(w => w.pivot.position);
  assert.ok(fl.x > 1.5 && fr.x > 1.5, 'front wheels sit at the front (+x)');
  assert.ok(rl.x < -1.5 && rr.x < -1.5, 'rear wheels sit at the back');
  assert.ok(fl.z < 0 && rl.z < 0, 'left wheels are on the driver side (-z)');
  assert.ok(Math.abs(fl.x - rl.x - 3.69) < 0.02, 'wheelbase is 3.69 m');
  for (const p of [fl, fr, rl, rr]) assert.ok(Math.abs(p.y - 0.415) < 0.01, 'wheels touch the ground');

  // each wheel's mesh is centred on its pivot, so spinning around z rolls it in place
  const box = new THREE.Box3().setFromObject(wheels[0].wheel);
  const centre = box.getCenter(new THREE.Vector3()).sub(new THREE.Vector3().setFromMatrixPosition(wheels[0].pivot.matrixWorld));
  assert.ok(centre.length() < 0.05);
  assert.ok(box.max.y - box.min.y > 0.8, 'tyre is about 0.83 m tall');

  poseCarWheels(car, 0.3, 1);
  assert.equal(wheels[0].pivot.rotation.y, -0.3);
  assert.equal(wheels[2].pivot.rotation.y, 0);

  const gate = car.userData.tailgate;
  assert.ok(gate.position.x < -2.7 && gate.position.x > -3.0, 'tailgate hinge at the back of the bed');
  assert.ok(gate.children.length === 1, 'the Ridgeback tailgate replaces the stand-in panel');
  const gateBox = new THREE.Box3().setFromObject(gate);
  assert.ok(gateBox.max.y > gate.position.y + 0.4, 'tailgate stands up from its hinge');

  assert.ok(car.userData.seat.z < 0, 'driver sits on the left');
  assert.equal(car.userData.size.width, 5.95);
  assert.ok(car.userData.pickupGlass.size >= 1, 'windows are see-through');
  assert.equal(car.getObjectByName('ridgeback').parent, car);
});

test('a model without the Ridgeback parts is refused and changes nothing', () => {
  const car = createPlayerPickup({ shadows: false });
  const before = car.children.length;
  assert.equal(fitRidgeback(car, new THREE.Group()), false);
  assert.equal(car.children.length, before);
});
