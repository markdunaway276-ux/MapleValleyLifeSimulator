import * as THREE from 'three';
import { DESK_CENTER, DESK_INTERACT, DESK_SIZE, FLOOR_Y } from '../world/interior.js';
import { STREET, SURFACE_Y } from '../world/street.js';

export const KEEPSAKES = {
  mug: 'Favorite mug',
  lamp: 'Small lamp',
  plant: 'Houseplant'
};
export const BRIDGE_DATE = 'June 14, 1978';

const bridge = STREET.expansion.paths[3];
const postX = bridge.minX + 0.4;
export const bridgePoint = { x: postX, y: SURFACE_Y.walk + 0.76, z: bridge.minZ + 0.24 };
export const drawerPoint = { x: 2.48, y: FLOOR_Y + 0.73, z: -15.99 };
export const lampPoint = { ...DESK_INTERACT, y: FLOOR_Y + DESK_SIZE.height + 0.22 };

function mesh(group, geometry, color, x, y, z) {
  const part = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.72 }));
  part.position.set(x, y, z);
  group.add(part);
  return part;
}

export function createMoveInProps(scene) {
  const props = new THREE.Group();
  props.name = 'move-in-opening-props';
  scene.add(props);

  const drawer = new THREE.Group();
  drawer.position.set(drawerPoint.x, drawerPoint.y, drawerPoint.z - 0.11);
  mesh(drawer, new THREE.BoxGeometry(0.46, 0.15, 0.22), 0x89684e, 0, 0, 0);
  mesh(drawer, new THREE.BoxGeometry(0.16, 0.022, 0.028), 0x533b2e, 0, 0, 0.125);
  const paper = mesh(drawer, new THREE.BoxGeometry(0.17, 0.006, 0.11), 0xd7bc8a, 0.05, 0.081, -0.036);
  props.add(drawer);

  const marker = new THREE.Group();
  marker.position.set(postX, bridgePoint.y, bridge.minZ + 0.132);
  const leaf = new THREE.Shape();
  leaf.moveTo(0, -0.075);
  for (const [x, y] of [[0.01,-0.028],[0.059,-0.019],[0.042,0.001],[0.067,0.038],[0.03,0.031],
    [0.022,0.055],[0.013,0.034],[0,0.077],[-0.013,0.034],[-0.022,0.055],[-0.03,0.031],
    [-0.067,0.038],[-0.042,0.001],[-0.059,-0.019],[-0.01,-0.028]]) leaf.lineTo(x, y);
  leaf.closePath();
  mesh(marker, new THREE.ShapeGeometry(leaf), 0xc29148, 0, 0, 0);
  mesh(marker, new THREE.SphereGeometry(0.008, 8, 6), 0x6b5138, 0, 0.025, 0.005);
  props.add(marker);

  const desk = new THREE.Group();
  desk.position.set(DESK_CENTER.x - 0.08, FLOOR_Y + DESK_SIZE.height, DESK_CENTER.z);
  props.add(desk);
  const mug = new THREE.Group();
  mesh(mug, new THREE.CylinderGeometry(0.045, 0.04, 0.095, 14), 0x465f6f, 0, 0.048, 0);
  mesh(mug, new THREE.CircleGeometry(0.037, 14), 0x252b2d, 0, 0.096, 0).rotation.x = -Math.PI / 2;
  mesh(mug, new THREE.TorusGeometry(0.027, 0.007, 7, 14), 0x465f6f, 0.047, 0.05, 0);
  const plant = new THREE.Group();
  mesh(plant, new THREE.CylinderGeometry(0.055, 0.04, 0.09, 12), 0xb06c49, 0, 0.045, 0);
  mesh(plant, new THREE.CylinderGeometry(0.048, 0.048, 0.008, 12), 0x4b392c, 0, 0.09, 0);
  for (let i = 0; i < 5; i++) {
    const angle = i * 2.4;
    const blade = mesh(plant, new THREE.SphereGeometry(1, 8, 6), 0x527b49,
      Math.cos(angle) * 0.04, 0.13 + i * 0.012, Math.sin(angle) * 0.04);
    blade.scale.set(0.026, 0.059, 0.013);
    blade.rotation.set(0, angle, -0.55);
  }
  mug.position.z = plant.position.z = -0.23;
  const lamp = new THREE.Group();
  mesh(lamp, new THREE.CylinderGeometry(0.059, 0.064, 0.018, 12), 0x784d30, 0, 0.009, 0);
  mesh(lamp, new THREE.CylinderGeometry(0.011, 0.011, 0.17, 10), 0x784d30, 0, 0.094, 0);
  const shade = mesh(lamp, new THREE.CylinderGeometry(0.046, 0.079, 0.105, 16), 0xe4c796, 0, 0.198, 0);
  shade.material.emissive.setHex(0xffa951);
  lamp.position.z = 0.23;
  desk.add(mug, plant, lamp);

  return {
    update({ active, drawerRead, keepsake, lampOn }) {
      props.visible = active;
      drawer.position.z = drawerPoint.z + (drawerRead ? 0.045 : -0.11);
      paper.visible = drawerRead;
      mug.visible = keepsake === 'mug';
      plant.visible = keepsake === 'plant';
      lamp.visible = !!keepsake;
      lamp.position.z = keepsake === 'lamp' ? -0.23 : 0.23;
      shade.material.emissiveIntensity = lampOn ? 0.8 : 0;
    }
  };
}

export function drawBridgePhoto(canvas) {
  canvas.width = 320;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e2cfa4';
  ctx.fillRect(0, 0, 320, 176);
  ctx.fillStyle = '#c2ad82';
  ctx.fillRect(8, 8, 304, 135);
  ctx.fillStyle = '#726d50';
  ctx.beginPath();
  ctx.moveTo(8, 69);
  for (const [x, y] of [[55, 49], [92, 63], [144, 39], [199, 54], [247, 44], [312, 64], [312, 143], [8, 143]]) ctx.lineTo(x, y);
  ctx.fill();
  ctx.fillStyle = '#958c68';
  ctx.fillRect(8, 83, 304, 60);
  ctx.fillStyle = '#a99b73';
  for (let i = 0; i < 10; i++) ctx.fillRect(13 + (i * 31) % 220, 90 + i * 5, 54, 1);
  ctx.fillStyle = '#765638';
  ctx.beginPath();
  ctx.moveTo(45, 127);
  ctx.lineTo(259, 91);
  ctx.lineTo(292, 102);
  ctx.lineTo(80, 144);
  ctx.fill();
  ctx.strokeStyle = '#493f30';
  ctx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const x = 52 + i * 41;
    const y = 128 - i * 7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 29);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(52, 102);
  ctx.lineTo(257, 67);
  ctx.stroke();
  ctx.strokeStyle = '#8e342d';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(52, 106, 15, 26, -0.24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#463729';
  ctx.font = 'italic 16px Georgia';
  ctx.fillText('Maple Lane Pond  ·  west end of the footbridge', 14, 165);
}
