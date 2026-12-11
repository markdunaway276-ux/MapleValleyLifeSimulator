// Run from the repo root with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./helpers/threeHook.mjs', import.meta.url));

const THREE = await import('three');
const { createNpc } = await import('../src/world/npc.js');
const { createColliderWorld } = await import('../src/systems/collision.js');
const { VENDING_SPAWN, VENDING_SIZE } = await import('../src/world/vending.js');
const { SAM_PATROL } = await import('../src/data/npcs.js');

function fakeDocument() {
  const prev = globalThis.document;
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
  return () => { if (prev === undefined) delete globalThis.document; else globalThis.document = prev; };
}

function streetWithVending() {
  const scene = new THREE.Scene();
  const colliders = createColliderWorld();
  scene.userData.colliders = colliders;
  colliders.addHouse({ id: 'vending', x: VENDING_SPAWN.x, z: VENDING_SPAWN.z,
    width: VENDING_SIZE.width, depth: VENDING_SIZE.depth, rotY: 0 });
  return scene;
}

function walk(npc, seconds) {
  for (let t = 0; t < seconds; t += 0.05) npc.update(0.05, { minutes: 9 * 60, raining: false });
}

const SAM = (startX) => ({
  id: 'walk-sam', name: 'Sam',
  patrol: { x0: SAM_PATROL.x0, x1: SAM_PATROL.x1, startX, z: SAM_PATROL.z, speed: 0 },
  colors: { shirt: 0x446688, pants: 0x333333, shoes: 0x222222 }
});

test('Sam\'s walk to the front door follows the sidewalk and does not get stuck on the vending machine', () => {
  const restore = fakeDocument();
  try {
    const scene = streetWithVending();
    const sam = createNpc(SAM(-10.5), { scene, shadows: false });
    let arrived = false;
    const lane = -3.5;
    sam.walkTo(0, -4.55, {
      speed: 1.55, endYaw: 0, holdUntilTalked: true,
      via: [{ x: sam.position.x, z: lane }, { x: 0, z: lane }],
      onArrive: () => { arrived = true; }
    });
    walk(sam, 20);
    assert.ok(arrived, 'Sam reaches the door');
    assert.ok(Math.hypot(sam.position.x, sam.position.z + 4.55) < 0.1);
  } finally { restore(); }
});

test('a scripted walk that is blocked skips on to its next point instead of walking on the spot', () => {
  const restore = fakeDocument();
  try {
    const scene = streetWithVending();
    const sam = createNpc(SAM(-10.5), { scene, shadows: false });
    let arrived = false;
    // The first point is inside the vending machine: unreachable.
    sam.walkTo(-3, -3.5, { speed: 1.55, via: [{ x: VENDING_SPAWN.x, z: VENDING_SPAWN.z }], onArrive: () => { arrived = true; } });
    walk(sam, 15);
    assert.ok(arrived, 'gave up on the blocked point and finished the walk');
  } finally { restore(); }
});

test('the starting character\'s hair is cut from the scalp, so it hugs the head instead of floating on it', async () => {
  const { attachAccessories, hairlineAt } = await import('../src/world/characterAccessories.js');
  // A round head (radius 0.1) on a one-bone skeleton, eyes in front (-Z), like the real body.
  const head = new THREE.Bone();
  head.name = 'head';
  head.position.set(0, 1.64, 0);
  const root = new THREE.Group();
  root.add(head);
  root.updateMatrixWorld(true);
  const skinned = (name, geo, matName) => {
    const n = geo.getAttribute('position').count;
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0), 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0)), 4));
    const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ name: matName }));
    mesh.name = name;
    root.add(mesh);
    mesh.bind(new THREE.Skeleton([head]));
    return mesh;
  };
  skinned('HumanBody', new THREE.SphereGeometry(0.1, 32, 24).translate(0, 1.70, 0), 'Skin');
  skinned('Eyes', new THREE.SphereGeometry(0.012, 6, 4).translate(0, 1.68, -0.092), 'Eyes');

  const { headAccessories } = attachAccessories(root, 'none', { hairColor: '#2e231c', bodyKey: 'foundation' });
  assert.equal(headAccessories.length, 1);
  const hair = headAccessories[0].getObjectByName('acc-fitted-hair');
  assert.ok(hair, 'fitted hair, not the old blocky hair');
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(hair);
  const centre = new THREE.Vector3(0, 1.70, 0);
  const p = hair.geometry.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(hair.matrixWorld);
    const r = v.distanceTo(centre);
    assert.ok(r > 0.1 && r < 0.1 + 0.02, 'every hair point sits just above the scalp: ' + r.toFixed(3));
  }
  assert.ok(box.max.y > 1.80, 'covers the top of the head');
  assert.ok(box.min.y > 1.68 - 0.08, 'stops above the neck');
  // The forehead stays clear: nothing in front of the eyes, low down.
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(hair.matrixWorld);
    if (v.z < -0.07) assert.ok(v.y > 1.68 + 0.035, 'no hair over the eyes');
  }
  assert.ok(hairlineAt(0.1) > hairlineAt(0) && hairlineAt(0) > hairlineAt(-0.1), 'hairline high at the front, low at the nape');
});
