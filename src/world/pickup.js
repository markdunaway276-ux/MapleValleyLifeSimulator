import * as THREE from 'three';
import { loadGltf } from './gltf.js';
import { addWheelPivot, CAR_SEAT, createParkedCar } from './props.js';

const BODY_PAINT = 0x3e6651;
const WHEEL_RADIUS = 0.386;
const WHEEL_NAMES = ['wheel-fl', 'wheel-fr', 'wheel-rl', 'wheel-rr'];

// The Ridgeback: Mark's own truck, built in Blender (ridgeback_game_export.py).
// Its GLB faces +Z with wheel axles on X; the game's cars face +X with axles on Z,
// so the parts are turned a quarter turn when loaded. Sizes below are in the game's car frame.
const RIDGEBACK = {
  url: 'assets/models/vehicles/ridgeback.glb',
  wheelRadius: 0.415,
  size: { width: 5.95, depth: 2.1 },            // length (x) and width (z) for collisions
  seat: { x: 0.0, y: 1.66, z: -0.43 },           // driver's eye, high enough to see over the hood
  // The game's turning steering wheel sits on the Ridgeback's column; its own dash replaces the stand-in one.
  cockpit: { wheel: { x: 0.70, y: 1.09, z: -0.435, tilt: 0.39, scale: 0.185 / 0.158 }, ownDash: true },
  bed: { frontX: -1.16, length: 1.64, railY: 1.46, width: 1.9 },
  headlightLens: { x: 2.93, y: 1.05, z: 0.75 },  // glow spots on the headlights (light pool stays on the road)
  cargoShiftX: -0.35,                            // bed boxes/parcels sit 0.35 m further back
  wheels: { Wheel_FL: 'wheel-fl', Wheel_FR: 'wheel-fr', Wheel_RL: 'wheel-rl', Wheel_RR: 'wheel-rr' }
};
const TO_CAR_FRAME = new THREE.Matrix4().makeRotationY(Math.PI / 2);

/** Copy every mesh under `node` into the car frame, with `pivot` (car frame) as the origin. */
function bakeNode(node, pivot, shadows, glass) {
  const group = new THREE.Group();
  group.position.copy(pivot);
  const shift = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);
  node.traverse(object => {
    if (!object.isMesh) return;
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(shift, TO_CAR_FRAME).multiply(object.matrixWorld));
    const mesh = new THREE.Mesh(geometry, object.material);
    mesh.castShadow = shadows && !object.material.transparent;
    mesh.receiveShadow = shadows;
    if (object.material.transparent) {
      object.material.envMapIntensity = 1.65;
      glass.add(object.material);
    }
    group.add(mesh);
  });
  return group;
}

function carFramePosition(node) {
  return new THREE.Vector3().setFromMatrixPosition(node.matrixWorld).applyMatrix4(TO_CAR_FRAME);
}

export function createPlayerPickup({ shadows }) {
  const car = createParkedCar({ shadows });
  const fallback = new THREE.Group();
  fallback.add(...car.children.slice());
  car.add(fallback);
  car.userData.fallbackBody = fallback;
  const cargo = new THREE.Group();
  cargo.name = 'pickup-bed-cargo';
  cargo.visible = false;
  car.add(cargo);
  car.userData.pickupCargo = cargo;

  // Hinged dark vinyl tonneau bed cover pivoted at the cab edge (x = -0.96, y = 1.32).
  // Rotating negative around Z lifts the rear edge cleanly open to reveal the moving boxes.
  const bedCover = new THREE.Group();
  bedCover.name = 'pickup-bed-cover';
  bedCover.position.set(-0.96, 1.32, 0);
  bedCover.visible = false;
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.78, metalness: 0.08 });
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.82, metalness: 0.1 });
  const latchMat = new THREE.MeshStandardMaterial({ color: 0xbec5cc, roughness: 0.3, metalness: 0.75 });
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.045, 1.66), coverMat);
  lid.position.set(-0.78, 0.022, 0);
  lid.castShadow = lid.receiveShadow = !!shadows;
  bedCover.add(lid);
  for (const zOff of [-0.42, 0.42]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.015, 0.05), ribMat);
    rib.position.set(-0.78, 0.048, zOff);
    bedCover.add(rib);
  }
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.028, 0.22), latchMat);
  latch.position.set(-1.55, 0.025, 0);
  bedCover.add(latch);
  car.add(bedCover);
  car.userData.bedCover = bedCover;
  car.userData.setBedOpen = (ratio) => {
    const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
    bedCover.rotation.z = -clamped * 0.92;
  };

  // Hinged 3D tailgate pivoted along the lower rear sill (x = -2.51, y = 0.86).
  // Sized cleanly between the rear taillights (|z| < 0.71) so rotating +90° around Z
  // folds the real tailgate down flat with zero static tailgate ghost left behind.
  const tailgate = new THREE.Group();
  tailgate.name = 'pickup-tailgate';
  tailgate.position.set(-2.51, 0.86, 0);
  tailgate.visible = false;
  const gatePaintMat = new THREE.MeshStandardMaterial({ color: BODY_PAINT, roughness: 0.46, metalness: 0.22 });
  const gateLinerMat = new THREE.MeshStandardMaterial({ color: 0x242629, roughness: 0.86, metalness: 0.08 });
  const gateOuter = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 1.43), gatePaintMat);
  gateOuter.position.set(-0.02, 0.24, 0);
  gateOuter.castShadow = gateOuter.receiveShadow = !!shadows;
  const gateInner = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.45, 1.38), gateLinerMat);
  gateInner.position.set(0.02, 0.24, 0);
  gateInner.receiveShadow = !!shadows;
  const gateHandle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, 0.24), latchMat);
  gateHandle.position.set(-0.06, 0.40, 0);
  tailgate.add(gateOuter, gateInner, gateHandle);
  car.add(tailgate);
  car.userData.tailgate = tailgate;
  car.userData.setTailgateOpen = (ratio) => {
    const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
    tailgate.rotation.z = clamped * (Math.PI * 0.5);
  };

  // Keep driver-door animation hooks as safe no-ops while using the real sculpted GLB cab door.
  car.userData.setDriverDoorOpen = () => {};
  car.userData.animateDriverDoor = () => {};
  car.userData.updateDoorAnim = () => {};

  function stripStaticTailgate(mesh) {
    const geom = mesh.geometry;
    const pos = geom?.attributes?.position;
    if (!pos) return;
    const idx = geom.index;
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    const keep = [];
    let removed = 0;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
      const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
      const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
      // Static tailgate panel between the taillights (|z| < 0.705) above the rear bumper (y > 0.85).
      const isStaticTailgate = cx < -2.37 && cy > 0.85 && Math.abs(cz) < 0.705;
      if (isStaticTailgate) {
        removed++;
        continue;
      }
      keep.push(i0, i1, i2);
    }
    if (removed > 0) {
      geom.setIndex(keep);
    }
  }

  // Ground-projected dusk/night headlight light pool on the pavement + glowing lens halos (+X front).
  const headGroup = new THREE.Group();
  headGroup.name = 'pickup-headlights';
  const poolLen = 6.5;
  const poolWidth = 3.2;
  const poolGeo = new THREE.PlaneGeometry(poolLen, poolWidth);
  poolGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      color: { value: new THREE.Color(0xfff0cc) },
      opacity: { value: 0 }
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 color;
      uniform float opacity;
      varying vec2 vUv;
      void main() {
        // vUv.x goes 0 (bumper) -> 1 (far road); vUv.y is across width (0..1).
        float forward = smoothstep(0.0, 0.10, vUv.x) * pow(1.0 - vUv.x, 1.8);
        float spread = mix(0.22, 0.50, vUv.x);
        float lateral = smoothstep(spread, 0.0, abs(vUv.y - 0.5));
        float glow = forward * lateral * lateral;
        gl_FragColor = vec4(color, glow * opacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const pool = new THREE.Mesh(poolGeo, beamMat);
  pool.position.set(2.25 + poolLen / 2, 0.04, 0);
  headGroup.add(pool);

  const lensGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const lensMat = new THREE.MeshBasicMaterial({
    color: 0xfff3d4,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  for (const zOff of [-0.66, 0.66]) {
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.set(2.26, 0.78, zOff);
    headGroup.add(lens);
  }
  headGroup.visible = false;
  car.add(headGroup);
  car.userData.headlightGroup = headGroup;
  car.userData.updateHeadlights = (minutes, rain = 0, driving = false) => {
    const evening = THREE.MathUtils.smoothstep(minutes, 18 * 60 + 15, 19 * 60 + 20);
    const morning = 1 - THREE.MathUtils.smoothstep(minutes, 5 * 60 + 30, 6 * 60 + 30);
    const dark = Math.min(1, evening + morning);
    const strength = Math.max(dark, driving && rain > 0.25 ? 0.55 : 0);
    headGroup.visible = strength > 0.03;
    if (headGroup.visible) {
      const haze = 1 + Math.min(1, Number(rain) || 0) * 0.35;
      beamMat.uniforms.opacity.value = (driving ? 0.34 : 0.16) * strength * haze;
      lensMat.opacity = (driving ? 0.45 : 0.24) * strength * haze;
    }
  };

  const loadOldPickup = () => loadGltf('assets/models/vehicles/pickup.glb', ({ scene: pickup }) => {
    const body = pickup.getObjectByName('truck-body');
    const interior = pickup.getObjectByName('truck-interior');
    const wheels = WHEEL_NAMES.map(name => pickup.getObjectByName(name));
    if (!body || !interior || wheels.some(wheel => !wheel)) {
      console.warn('Pickup model is missing required parts');
      return;
    }

    const glass = new Set();
    pickup.traverse(object => {
      if (!object.isMesh) return;
      object.castShadow = shadows && !object.material.transparent;
      object.receiveShadow = shadows;
      if (object.material.name === 'body') {
        object.material.color.setHex(BODY_PAINT);
        object.material.roughness = 0.24;
        object.material.metalness = 0.42;
        object.material.envMapIntensity = 1.35;
        stripStaticTailgate(object);
      }
      if (object.material.name === 'black_m' || object.material.name === 'material') {
        object.material.envMapIntensity = 1.1;
        stripStaticTailgate(object);
      }
      if (object.material.name === 'interior') object.material.color.setHex(0x303031);
      if (object.material.name === 'd_glass') {
        object.material.envMapIntensity = 1.65;
        glass.add(object.material);
      }
    });
    car.userData.wheels = wheels.map(wheel => addWheelPivot(pickup, wheel, WHEEL_RADIUS));
    Object.assign(car.userData.seat, CAR_SEAT);
    car.userData.pickupGlass = glass;
    car.add(pickup);
    car.remove(fallback);
    cargo.visible = true;
    bedCover.visible = true;
    tailgate.visible = true;
  }, error => {
    console.warn('Pickup model unavailable; using the fallback vehicle:', error);
  });

  if (typeof window !== 'undefined') loadGltf(RIDGEBACK.url, ({ scene: model }) => {
    if (!fitRidgeback(car, model, { shadows })) {
      console.warn('Ridgeback model is missing parts; using the old pickup');
      loadOldPickup();
    }
  }, error => {
    console.warn('Ridgeback model unavailable; using the old pickup:', error);
    loadOldPickup();
  });
  return car;
}

/**
 * Swap the player's truck over to the Ridgeback model (a loaded glTF scene).
 * Returns false, changing nothing, if the model is missing parts.
 */
export function fitRidgeback(car, model, { shadows = false } = {}) {
  const { pickupCargo: cargo, bedCover, tailgate, headlightGroup: headGroup, fallbackBody: fallback } = car.userData;
  model.updateMatrixWorld(true);
  const bodyNode = model.getObjectByName('Ridgeback_Body');
  const wheelNodes = Object.keys(RIDGEBACK.wheels).map(name => model.getObjectByName(name));
  if (!bodyNode || wheelNodes.some(node => !node)) return false;
  const glass = new Set();
  const truck = new THREE.Group();
  truck.name = 'ridgeback';
  const origin = new THREE.Vector3();
  truck.add(bakeNode(bodyNode, origin, shadows, glass));
  const glassNode = model.getObjectByName('Ridgeback_Glass');
  if (glassNode) truck.add(bakeNode(glassNode, origin, shadows, glass));

  // Real tailgate on the game's tailgate hinge (rotation.z folds it down).
  const gateNode = model.getObjectByName('Ridgeback_Tailgate');
  if (gateNode) {
    const hinge = carFramePosition(gateNode);
    const gate = bakeNode(gateNode, hinge, shadows, glass);
    gate.position.set(0, 0, 0);
    tailgate.position.copy(hinge);
    for (const child of tailgate.children.slice()) tailgate.remove(child);
    tailgate.add(gate);
  }

  car.userData.wheels = wheelNodes.map((node, i) => {
    const wheel = bakeNode(node, carFramePosition(node), shadows, glass);
    wheel.name = WHEEL_NAMES[i];
    return addWheelPivot(truck, wheel, RIDGEBACK.wheelRadius);
  });

  // Fit the bed cover, bed cargo, headlight beams, seat and steering-wheel grips.
  const { bed } = RIDGEBACK;
  bedCover.position.set(bed.frontX, bed.railY, 0);
  bedCover.scale.set(bed.length / 1.56, 1, bed.width / 1.66);
  cargo.position.x = RIDGEBACK.cargoShiftX;
  const lens = RIDGEBACK.headlightLens;
  for (const child of headGroup.children) {
    if (child.geometry?.type === 'SphereGeometry') child.position.set(lens.x, lens.y, Math.sign(child.position.z) * lens.z);
    else child.position.x += lens.x - 2.26;   // road light pool starts at the new bumper
  }
  Object.assign(car.userData.seat, RIDGEBACK.seat);
  Object.assign(car.userData.size, RIDGEBACK.size);
  car.userData.cockpitPose = RIDGEBACK.cockpit;
  car.userData.pickupGlass = glass;
  car.add(truck);
  car.remove(fallback);
  cargo.visible = true;
  bedCover.visible = true;
  tailgate.visible = true;
  return true;
}
