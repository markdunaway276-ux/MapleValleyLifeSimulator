import * as THREE from 'three';
import { getOptionColor } from '../data/appearance.js';

/**
 * Shared 3D wearable accessories (cap, beanie, glasses, backpack) and
 * MakeHuman outfit color tinting used by both the live player rig
 * (`playerRig.js`) and the Phone Style 3D character viewer (`style.js`).
 */

/** Maps Style app `outfit` option IDs to CUSTOM_BODIES keys in characterModel.js. */
export const OUTFIT_BODIES = Object.freeze({
  casual: 'foundation',
  maria: 'maria',
  mariaLight: 'maria',
  classicCasual: 'surviver',
  workwear: 'clerk',
  street: 'sam',
  cozy: 'june',
  classic: 'dottie'
});

export function outfitToBody(outfitId) {
  return OUTFIT_BODIES[outfitId] || 'foundation';
}

/**
 * Applies Skin, Shirt, Pants, Hair, and Shoes colors from `look` onto any
 * loaded character model (both Quaternius shader-painted bodies and custom
 * MakeHuman/MPFB clothed meshes).
 */
export function applyAppearanceToModel(root, look) {
  if (!root || !look) return;
  const shirtHex = getOptionColor('shirt', look.shirt);
  const pantsHex = getOptionColor('pants', look.pants);
  const skinHex = getOptionColor('skin', look.skin);
  const hairHex = getOptionColor('hair', look.hair);
  const shoesHex = getOptionColor('shoes', look.shoes);
  const hideOuterJacket = look.outfit === 'mariaLight';

  // Compute model Y bounds once for splitting single-mesh suits into shirt vs pants.
  const box = new THREE.Box3().setFromObject(root);
  const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
  const height = Math.max(0.5, (box.max.y - minY) || 1.7);
  const waistY = minY + height * 0.52;

  root.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material) return;
    if (mesh.userData?.isAccessory) return;
    const mat = mesh.material;
    const name = `${mesh.name || ''} ${mat.name || ''}`.toLowerCase();

    // Toggle Maria's Cyber Pop outer jacket on/off via the Style app!
    if (/jeack_cloa3|cloa3/.test(name)) {
      mesh.visible = !hideOuterJacket;
      return;
    }

    // 1. Quaternius shader-painted bodies
    const clothes = mat.userData?.clothes;
    if (clothes) {
      clothes.cShirt?.value.set(shirtHex);
      clothes.cPants?.value.set(pantsHex);
      clothes.cSkin?.value.set(skinHex);
      clothes.cShoes?.value.set(shoesHex);
      return;
    }

    // 2. MakeHuman hair / eyebrows
    if (/hair|braid|bob|ponytail|short|eyebrow/.test(name)) {
      if (mat.color) mat.color.set(hairHex);
      return;
    }

    // 3. MakeHuman shoes / boots
    if (/shoe|boot|sneaker|foot/.test(name)) {
      if (mat.color) mat.color.set(shoesHex);
      return;
    }

    // 4. MakeHuman pants / trousers / jeans / skirt
    if (/pant|jean|trouser|skirt|short_pant/.test(name)) {
      if (mat.color) mat.color.set(pantsHex);
      return;
    }

    // 5. MakeHuman top / shirt / jacket / sweater / coat / vest
    if (/shirt|jacket|sweater|coat|vest|hoodie|top|blouse|tshirt/.test(name)) {
      if (mat.color) mat.color.set(shirtHex);
      return;
    }

    // 6. Full-body MakeHuman suit mesh (e.g. female_casualsuit02): tint shirt vs pants
    // softly via a lightweight vertex-height shader uniform so both swatches work!
    if (/suit|outfit|clothes|dress/.test(name)) {
      if (!mat.userData.suitSplit) {
        const uShirt = { value: new THREE.Color(shirtHex) };
        const uPants = { value: new THREE.Color(pantsHex) };
        const uWaist = { value: waistY };
        const prev = mat.onBeforeCompile;
        mat.onBeforeCompile = (shader, renderer) => {
          if (prev) prev(shader, renderer);
          shader.uniforms.uSuitShirt = uShirt;
          shader.uniforms.uSuitPants = uPants;
          shader.uniforms.uSuitWaist = uWaist;
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying float vSuitLocalY;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSuitLocalY = position.y;');
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vSuitLocalY;\nuniform vec3 uSuitShirt;\nuniform vec3 uSuitPants;\nuniform float uSuitWaist;')
            .replace('#include <color_fragment>', `#include <color_fragment>
              float suitTop = smoothstep(uSuitWaist - 0.06, uSuitWaist + 0.06, vSuitLocalY);
              vec3 suitTint = mix(uSuitPants, uSuitShirt, suitTop);
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * suitTint * 1.35, 0.72);`);
        };
        mat.customProgramCacheKey = () => 'makehuman-suit-split-v1';
        mat.userData.suitSplit = { uShirt, uPants, uWaist };
        mat.needsUpdate = true;
      } else {
        mat.userData.suitSplit.uShirt.value.set(shirtHex);
        mat.userData.suitSplit.uPants.value.set(pantsHex);
      }
    }
  });
}

function buildCap(accentHex, shadows) {
  const g = new THREE.Group();
  g.name = 'acc-cap';
  const mat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.78 });
  const brimMat = new THREE.MeshStandardMaterial({ color: 0x1f242c, roughness: 0.82 });
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), mat);
  crown.scale.set(1.0, 0.92, 1.08);
  crown.position.set(0, 0.075, -0.005);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.014, 0.115), brimMat);
  brim.position.set(0, 0.078, 0.105);
  brim.rotation.x = 0.08;
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), brimMat);
  button.position.set(0, 0.175, -0.005);
  g.add(crown, brim, button);
  g.traverse((o) => {
    if (o.isMesh) {
      o.userData.isAccessory = true;
      o.castShadow = !!shadows;
    }
  });
  return g;
}

function buildBeanie(accentHex, shadows) {
  const g = new THREE.Group();
  g.name = 'acc-beanie';
  const knitMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.94 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.96 });
  cuffMat.color.multiplyScalar(0.84);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), knitMat);
  dome.scale.set(1.0, 1.06, 1.06);
  dome.position.set(0, 0.075, -0.01);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.024, 8, 20), cuffMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, 0.076, -0.008);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), cuffMat);
  pom.position.set(0, 0.205, -0.02);
  g.add(dome, cuff, pom);
  g.traverse((o) => {
    if (o.isMesh) {
      o.userData.isAccessory = true;
      o.castShadow = !!shadows;
    }
  });
  return g;
}

function buildGlasses(shadows) {
  const g = new THREE.Group();
  g.name = 'acc-glasses';
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x222022, roughness: 0.35, metalness: 0.55 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xb8d4e8, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.32
  });
  for (const sx of [-0.036, 0.036]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 8, 18), frameMat);
    rim.position.set(sx, 0.036, 0.098);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 14), lensMat);
    lens.position.set(sx, 0.036, 0.097);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.005, 0.11), frameMat);
    arm.position.set(sx + (sx < 0 ? -0.022 : 0.022), 0.040, 0.044);
    g.add(rim, lens, arm);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.005, 0.005), frameMat);
  bridge.position.set(0, 0.040, 0.098);
  g.add(bridge);
  g.traverse((o) => {
    if (o.isMesh) {
      o.userData.isAccessory = true;
      o.castShadow = !!shadows;
    }
  });
  return g;
}

function buildBackpack(accentHex, shadows) {
  const g = new THREE.Group();
  g.name = 'acc-backpack';
  const bagMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.86 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.78 });
  const main = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.14), bagMat);
  main.position.set(0, 0.02, -0.15);
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.05), trimMat);
  pocket.position.set(0, -0.07, -0.23);
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.06, 0.15), trimMat);
  flap.position.set(0, 0.20, -0.15);
  for (const sx of [-0.10, 0.10]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.34, 0.16), trimMat);
    strap.position.set(sx, 0.03, -0.06);
    g.add(strap);
  }
  g.add(main, pocket, flap);
  g.traverse((o) => {
    if (o.isMesh) {
      o.userData.isAccessory = true;
      o.castShadow = !!shadows;
    }
  });
  return g;
}

// Short hair cut from the character's own scalp: the head's skin triangles above a
// hairline, pushed out a few millimetres along their normals, so the hair follows the
// real skull instead of sitting on it like a helmet. Built once per body, in the head
// bone's space. Returns null when the body has no skinned head we can read.
const HAIR_LIFT = 0.0055;
const HAIR_VOLUME = 0.009;
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();

/** Hairline height above eye level, by how far forward (+) or back (-) of the head centre. */
export function hairlineAt(forward) {
  const points = [[-0.07, -0.075], [-0.02, 0.004], [0.03, 0.016], [0.07, 0.048], [0.12, 0.05]];
  if (forward <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [f1, h1] = points[i];
    if (forward <= f1) {
      const [f0, h0] = points[i - 1];
      return h0 + (h1 - h0) * ((forward - f0) / (f1 - f0));
    }
  }
  return points[points.length - 1][1];
}

function boneIndex(mesh, bone) {
  return mesh.skeleton ? mesh.skeleton.bones.indexOf(bone) : -1;
}

function buildFittedHair(root, headBone, hairHex, shadows) {
  let skin = null;
  let eyes = null;
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    if (!eyes && /^eyes?$/i.test(o.name)) eyes = o;
    if (!skin && /body|skin/i.test(`${o.name} ${o.material?.name || ''}`) && boneIndex(o, headBone) >= 0) skin = o;
  });
  if (!skin || !eyes || boneIndex(eyes, headBone) < 0) return null;
  const pos = skin.geometry.getAttribute('position');
  const nor = skin.geometry.getAttribute('normal');
  const index = skin.geometry.getIndex();
  if (!pos || !nor || !index) return null;

  // Everything below is in the skeleton's bind space (bindMatrix × vertex), where the
  // head bone's inverse bind matrix takes us into the head bone's own space.
  const toHead = skin.skeleton.boneInverses[boneIndex(skin, headBone)].clone().multiply(skin.bindMatrix);
  const toBind = skin.bindMatrix;
  const normalToHead = new THREE.Matrix3().getNormalMatrix(toHead);
  const normalToBind = new THREE.Matrix3().getNormalMatrix(toBind);

  const headCentre = new THREE.Vector3().setFromMatrixPosition(
    skin.skeleton.boneInverses[boneIndex(skin, headBone)].clone().invert());
  const eyeBox = new THREE.Box3();
  const ep = eyes.geometry.getAttribute('position');
  for (let i = 0; i < ep.count; i++) eyeBox.expandByPoint(_v.fromBufferAttribute(ep, i).applyMatrix4(eyes.bindMatrix));
  const eyeCentre = eyeBox.getCenter(new THREE.Vector3());
  const forward = new THREE.Vector3(eyeCentre.x - headCentre.x, 0, eyeCentre.z - headCentre.z);
  if (forward.lengthSq() < 1e-6) return null;
  forward.normalize();

  // How far above the hairline each vertex is (negative: bare skin). Head vertices only.
  let topY = -Infinity;
  const above = new Float32Array(pos.count).fill(-1);
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i).applyMatrix4(toBind);
    const dx = _v.x - headCentre.x;
    const dz = _v.z - headCentre.z;
    if (Math.hypot(dx, dz) > 0.17 || _v.y < eyeCentre.y - 0.12) continue;
    const f = dx * forward.x + dz * forward.z;
    above[i] = _v.y - eyeCentre.y - hairlineAt(f);
    if (above[i] > 0 && _v.y > topY) topY = _v.y;
  }

  const positions = [];
  const normals = [];
  const indices = [];
  const remap = new Map();
  const _p = new THREE.Vector3();
  const _q = new THREE.Vector3();
  const emit = (p, n) => {
    const bindY = _q.copy(p).applyMatrix4(toBind).y;
    const bindNy = _q.copy(n).applyMatrix3(normalToBind).normalize().y;
    const crown = THREE.MathUtils.smoothstep(bindY, eyeCentre.y + 0.03, topY);
    // Volume grows toward the crown and only outward/upward, so the sides stay close.
    const lift = HAIR_LIFT + HAIR_VOLUME * crown * Math.max(0.35, bindNy);
    _p.copy(p).applyMatrix4(toHead);
    _q.copy(n).applyMatrix3(normalToHead).normalize();
    _p.addScaledVector(_q, lift);
    positions.push(_p.x, _p.y, _p.z);
    normals.push(_q.x, _q.y, _q.z);
    return positions.length / 3 - 1;
  };
  const corner = (i) => {
    let k = remap.get(i);
    if (k == null) {
      k = emit(new THREE.Vector3().fromBufferAttribute(pos, i), new THREE.Vector3().fromBufferAttribute(nor, i));
      remap.set(i, k);
    }
    return k;
  };
  // A point on the hairline between a kept and a cut corner (shared by both triangles on that edge).
  const edges = new Map();
  const cut = (a, b) => {
    const key = a < b ? a + ':' + b : b + ':' + a;
    let k = edges.get(key);
    if (k == null) {
      const t = above[a] / (above[a] - above[b]);
      const p = new THREE.Vector3().fromBufferAttribute(pos, a).lerp(new THREE.Vector3().fromBufferAttribute(pos, b), t);
      const n = new THREE.Vector3().fromBufferAttribute(nor, a).lerp(new THREE.Vector3().fromBufferAttribute(nor, b), t).normalize();
      k = emit(p, n);
      edges.set(key, k);
    }
    return k;
  };
  for (let t = 0; t < index.count; t += 3) {
    const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    const inside = tri.map((i) => above[i] >= 0);
    const count = inside[0] + inside[1] + inside[2];
    if (count === 0) continue;
    if (count === 3) { indices.push(corner(tri[0]), corner(tri[1]), corner(tri[2])); continue; }
    // Clip the triangle along the hairline, keeping its winding.
    const poly = [];
    for (let j = 0; j < 3; j++) {
      const a = tri[j];
      const b = tri[(j + 1) % 3];
      if (inside[j]) poly.push(corner(a));
      if (inside[j] !== inside[(j + 1) % 3]) poly.push(cut(a, b));
    }
    for (let j = 1; j + 1 < poly.length; j++) indices.push(poly[0], poly[j], poly[j + 1]);
  }
  if (indices.length < 60) return null;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshStandardMaterial({
    color: hairHex, roughness: 0.86, metalness: 0,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'acc-fitted-hair';
  mesh.userData.isAccessory = true;
  mesh.castShadow = !!shadows;
  mesh.frustumCulled = false;
  return mesh;
}

// Shoes for a body that comes barefoot. Each foot is measured in slices from heel to toe
// (bind pose: width, centre and height of the skin below the ankle), and a rounded sneaker
// is lofted through those slices, a little larger than the foot, with a light sole band.
// Behind the ball of the foot it follows the foot bone, in front the toe bone, so it bends
// with the foot like the skin underneath.
export const SHOE = Object.freeze({
  top: 0.088,       // collar height above the ground (bind pose), tucked under the jeans hem
  lift: 0.009,      // how much bigger than the foot
  sole: 0.016,      // sole band height
  soleFlare: 0.003, // the sole sticks out a touch past the upper
  slices: 26,       // heel-to-toe sections
  bend: 0.025       // half-width of the foot/toe bone blend around the ball of the foot
});
const SOLE_COLOR = new THREE.Color(0xe8e2d6);

function bindPositionOf(skin, bone) {
  const i = skin.skeleton.bones.indexOf(bone);
  return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(skin.skeleton.boneInverses[i].clone().invert());
}

function measureFoot(skin, footBone, ballBone, otherFootBone, ground) {
  const pos = skin.geometry.getAttribute('position');
  const bind = skin.bindMatrix;
  const ankle = bindPositionOf(skin, footBone);
  const ball = bindPositionOf(skin, ballBone);
  const other = bindPositionOf(skin, otherFootBone);
  if (!ankle || !ball || !other) return null;
  const fwd = new THREE.Vector3(ball.x - ankle.x, 0, ball.z - ankle.z);
  if (fwd.lengthSq() < 1e-6) return null;
  fwd.normalize();
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
  // This foot's vertices: below the collar, nearer this ankle than the other one.
  const pts = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(bind);
    const h = v.y - ground;
    if (h > SHOE.top) continue;
    const dMine = Math.hypot(v.x - ankle.x, v.z - ankle.z);
    const dOther = Math.hypot(v.x - other.x, v.z - other.z);
    if (dMine > dOther || dMine > 0.3) continue;
    pts.push({ u: (v.x - ankle.x) * fwd.x + (v.z - ankle.z) * fwd.z, w: (v.x - ankle.x) * side.x + (v.z - ankle.z) * side.z, h });
  }
  if (pts.length < 30) return null;
  let uMin = Infinity;
  let uMax = -Infinity;
  for (const p of pts) { if (p.u < uMin) uMin = p.u; if (p.u > uMax) uMax = p.u; }
  const n = SHOE.slices;
  const slices = Array.from({ length: n }, () => ({ lo: Infinity, hi: -Infinity, top: 0, count: 0 }));
  for (const p of pts) {
    const k = Math.min(n - 1, Math.max(0, Math.floor(((p.u - uMin) / (uMax - uMin)) * n)));
    const sl = slices[k];
    sl.lo = Math.min(sl.lo, p.w); sl.hi = Math.max(sl.hi, p.w); sl.top = Math.max(sl.top, p.h); sl.count++;
  }
  // Fill empty slices from neighbours, then soften the profile so the shoe reads as one shape.
  for (let k = 0; k < n; k++) {
    if (slices[k].count) continue;
    const near = slices[k - 1]?.count ? slices[k - 1] : slices[k + 1];
    if (near) Object.assign(slices[k], { lo: near.lo, hi: near.hi, top: near.top, count: 1 });
  }
  // A smooth outline that still covers the foot: the widest/tallest of each slice and its
  // neighbours, then averaged along the foot.
  const at = (k) => slices[Math.min(n - 1, Math.max(0, k))];
  const envHalf = slices.map((_, k) => Math.max(...[-1, 0, 1].map((d) => (at(k + d).hi - at(k + d).lo) / 2)));
  const envTop = slices.map((_, k) => Math.max(...[-1, 0, 1].map((d) => at(k + d).top)));
  const mean = (arr, k, r) => {
    let sum = 0; let c = 0;
    for (let d = -r; d <= r; d++) { const j = k + d; if (j >= 0 && j < n) { sum += arr[j]; c++; } }
    return sum / c;
  };
  const centres = slices.map((sl) => (sl.lo + sl.hi) / 2);
  const soft = slices.map((_, k) => ({
    centre: mean(centres, k, 2),
    half: Math.max(mean(envHalf, k, 2), (at(k).hi - at(k).lo) / 2),
    top: Math.max(mean(envTop, k, 2), at(k).top)
  }));
  const ballU = (ball.x - ankle.x) * fwd.x + (ball.z - ankle.z) * fwd.z;
  return { ankle, fwd, side, uMin, uMax, slices: soft, ballU };
}

// Half a cross-section, bottom centre to top centre: [sideways fraction, height in metres or
// fraction of the slice height, flare?]. Heights under 1 metre given as 'abs' are absolute.
function sectionPoints(half, height) {
  const s = SHOE.sole;
  const f = SHOE.soleFlare;
  return [
    [0, 0], [0.8 * half, 0], [half + f, 0.004], [half + f, s], [half, s + 0.0015],
    [half, Math.max(s + 0.004, 0.45 * height)], [0.93 * half, 0.75 * height],
    [0.72 * half, 0.93 * height], [0.38 * half, height], [0, height]
  ];
}

export function buildFittedShoes(skin, shoeHex) {
  if (!skin?.isSkinnedMesh || !skin.skeleton) return null;
  const pos = skin.geometry.getAttribute('position');
  if (!pos) return null;
  const bone = (name) => skin.skeleton.bones.find((b) => b.name === name) || null;
  const footL = bone('foot_l');
  const footR = bone('foot_r');
  const ballL = bone('ball_l');
  const ballR = bone('ball_r');
  if (!footL || !footR || !ballL || !ballR) return null;
  const bind = skin.bindMatrix;
  const toMesh = bind.clone().invert(); // not bindMatrixInverse: "attached" meshes overwrite that every frame
  const v = new THREE.Vector3();
  let ground = Infinity;
  for (let i = 0; i < pos.count; i++) ground = Math.min(ground, v.fromBufferAttribute(pos, i).applyMatrix4(bind).y);

  const positions = [];
  const colors = [];
  const skinIndex = [];
  const skinWeight = [];
  const indices = [];
  const upper = new THREE.Color(shoeHex);
  const bones = skin.skeleton.bones;

  for (const [foot, ball, other] of [[footL, ballL, footR], [footR, ballR, footL]]) {
    const m = measureFoot(skin, foot, ball, other, ground);
    if (!m) return null;
    const fi = bones.indexOf(foot);
    const bi = bones.indexOf(ball);
    const n = m.slices.length;
    const u0 = m.uMin - SHOE.lift;
    const u1 = m.uMax + SHOE.lift;
    const rings = [];
    const addVertex = (u, w, h) => {
      const p = m.ankle.clone().addScaledVector(m.fwd, u).addScaledVector(m.side, w);
      p.y = ground + h;
      p.applyMatrix4(toMesh);
      positions.push(p.x, p.y, p.z);
      const c = upper.clone().lerp(SOLE_COLOR, 1 - THREE.MathUtils.smoothstep(h, SHOE.sole, SHOE.sole + 0.0012));
      colors.push(c.r, c.g, c.b);
      const toe = THREE.MathUtils.smoothstep(u, m.ballU - SHOE.bend, m.ballU + SHOE.bend);
      skinIndex.push(fi, bi, 0, 0);
      skinWeight.push(1 - toe, toe, 0, 0);
      return positions.length / 3 - 1;
    };
    // Sections: rounded heel and toe (shrinking end rings), the measured foot in between.
    const sections = [];
    const ends = [[0.86, 0.004], [0.5, 0.010]]; // [scale, how far past the foot]
    for (const [k, du] of ends) sections.push({ u: u0 - du, scale: k, sl: m.slices[0] });
    for (let k = 0; k < n; k++) sections.push({ u: u0 + ((k + 0.5) / n) * (u1 - u0), scale: 1, sl: m.slices[k] });
    for (const [k, du] of ends) sections.push({ u: u1 + du, scale: k, sl: m.slices[n - 1] });
    // Order heel → toe.
    sections.sort((a, b) => a.u - b.u);
    for (const sec of sections) {
      const half = (sec.sl.half + SHOE.lift) * sec.scale;
      const height = Math.max(SHOE.sole + 0.012, (sec.sl.top + SHOE.lift) * (0.55 + 0.45 * sec.scale));
      const pts = sectionPoints(half, height);
      const ring = [];
      for (let j = 0; j < pts.length; j++) ring.push(addVertex(sec.u, sec.sl.centre + pts[j][0], pts[j][1]));
      for (let j = pts.length - 2; j >= 1; j--) ring.push(addVertex(sec.u, sec.sl.centre - pts[j][0], pts[j][1]));
      rings.push(ring);
    }
    // Skin between rings.
    for (let r = 0; r + 1 < rings.length; r++) {
      const a = rings[r];
      const b = rings[r + 1];
      for (let j = 0; j < a.length; j++) {
        const j2 = (j + 1) % a.length;
        indices.push(a[j], b[j], b[j2], a[j], b[j2], a[j2]);
      }
    }
    // Close heel and toe with strips across the ring (left side to right side, bottom to
    // top), so the sole band wraps round the ends in a clean line.
    const last = rings.length - 1;
    for (const [ring, flip] of [[rings[0], true], [rings[last], false]]) {
      const len = ring.length;
      const top = len / 2;
      const right = (j) => ring[j];
      const left = (j) => (j === 0 || j === top ? ring[j] : ring[len - j]);
      for (let j = 0; j < top; j++) {
        const quad = [right(j), right(j + 1), left(j + 1), left(j)];
        const tris = [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]];
        for (const t of tris) {
          if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
          if (flip) indices.push(t[0], t[2], t[1]); else indices.push(t[0], t[1], t[2]);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, side: THREE.DoubleSide });
  const shoes = new THREE.SkinnedMesh(geo, mat);
  shoes.name = 'acc-fitted-shoes';
  shoes.userData.isAccessory = true;
  shoes.castShadow = skin.castShadow;
  shoes.frustumCulled = false;
  // Same place in the model as the body mesh, so the shared bind matrix lines up.
  shoes.position.copy(skin.position);
  shoes.quaternion.copy(skin.quaternion);
  shoes.scale.copy(skin.scale);
  shoes.updateMatrixWorld(true);
  shoes.bind(skin.skeleton, skin.bindMatrix);
  return shoes;
}

function buildStyledHair(hairHex, shadows) {
  const g = new THREE.Group();
  g.name = 'acc-foundation-hair';
  const mat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.88 });
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.114, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), mat);
  crown.scale.set(1.02, 0.96, 1.09);
  crown.position.set(0, 0.068, -0.012);
  const sweep = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.048, 0.095), mat);
  sweep.position.set(0.012, 0.145, 0.048);
  sweep.rotation.set(0.22, 0.12, -0.08);
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.106, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), mat);
  back.scale.set(1.0, 1.05, 0.85);
  back.position.set(0, 0.042, -0.042);
  back.rotation.x = -0.35;
  g.add(crown, sweep, back);
  g.traverse((o) => {
    if (o.isMesh) {
      o.userData.isAccessory = true;
      o.castShadow = !!shadows;
    }
  });
  return g;
}

/**
 * Attaches/updates the active wearable accessory (`cap`, `beanie`, `glasses`,
 * `backpack`, or `none`) on a rigged character's skeleton. Returns the list of
 * head-mounted accessory objects so first-person mode can hide them cleanly.
 */
export function attachAccessories(root, accessoryId, { shirtColor = '#4a90d9', hairColor = '#2e231c', shoeColor = '#2b2e33', bodyKey = null, shadows = false } = {}) {
  if (!root) return { headAccessories: [], cleanup: () => {} };
  // Shoes for bodies that come barefoot (Human Foundation): rebuilt with the current colour.
  const oldShoes = root.getObjectByName('acc-fitted-shoes');
  if (oldShoes) { oldShoes.removeFromParent(); oldShoes.geometry.dispose(); oldShoes.material.dispose(); }
  if (bodyKey === 'foundation' || (!bodyKey && !!root.getObjectByName('HumanBody') && !!root.getObjectByName('StarterOutfit'))) {
    let skin = null;
    root.traverse((o) => { if (!skin && o.isSkinnedMesh && o.name === 'HumanBody') skin = o; });
    const shoes = skin && buildFittedShoes(skin, shoeColor);
    if (shoes) { shoes.castShadow = !!shadows; skin.parent.add(shoes); }
  }
  const headBone = root.getObjectByName('Head') || root.getObjectByName('head') || root.getObjectByName('neck02');
  const spineBone = root.getObjectByName('spine_03') || root.getObjectByName('spine_02') || root.getObjectByName('spine_01');

  // Remove any previously mounted accessories.
  for (const bone of [headBone, spineBone]) {
    if (!bone) continue;
    for (const mountName of ['maple-accessory-mount', 'maple-hair-mount']) {
      const prev = bone.getObjectByName(mountName);
      if (prev) prev.removeFromParent();
    }
  }

  const headAccessories = [];
  // Give Human Foundation clean styled 3D hair whenever not wearing a hat.
  const wearingHat = accessoryId === 'cap' || accessoryId === 'beanie';
  const isFoundation = bodyKey === 'foundation' || (!bodyKey && !!root.getObjectByName('male_casualsuit01'));
  if (headBone && isFoundation && !wearingHat) {
    const hairMount = new THREE.Group();
    hairMount.name = 'maple-hair-mount';
    hairMount.add(buildFittedHair(root, headBone, hairColor, shadows) || buildStyledHair(hairColor, shadows));
    headBone.add(hairMount);
    headAccessories.push(hairMount);
  }

  if (!accessoryId || accessoryId === 'none') {
    return {
      headAccessories,
      cleanup() {
        for (const bone of [headBone, spineBone]) {
          for (const mountName of ['maple-accessory-mount', 'maple-hair-mount']) {
            const prev = bone?.getObjectByName(mountName);
            if (prev) prev.removeFromParent();
          }
        }
      }
    };
  }

  if (headBone && (accessoryId === 'cap' || accessoryId === 'beanie' || accessoryId === 'glasses')) {
    const mount = new THREE.Group();
    mount.name = 'maple-accessory-mount';
    const item = accessoryId === 'cap'
      ? buildCap(shirtColor, shadows)
      : accessoryId === 'beanie'
        ? buildBeanie(shirtColor, shadows)
        : buildGlasses(shadows);
    mount.add(item);
    headBone.add(mount);
    headAccessories.push(mount);
  } else if (spineBone && accessoryId === 'backpack') {
    const mount = new THREE.Group();
    mount.name = 'maple-accessory-mount';
    mount.add(buildBackpack(shirtColor, shadows));
    spineBone.add(mount);
  }

  return {
    headAccessories,
    cleanup() {
      for (const bone of [headBone, spineBone]) {
        for (const mountName of ['maple-accessory-mount', 'maple-hair-mount']) {
          const prev = bone?.getObjectByName(mountName);
          if (prev) prev.removeFromParent();
        }
      }
    }
  };
}
