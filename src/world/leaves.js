import * as THREE from 'three';

/**
 * Realistic fallen leaves, shared by the lawn scatter, the wind-blown leaves and the yard
 * leaf piles.
 *
 * - A 2×2 sheet of hand-drawn leaves (canvas, no image files): a red-orange maple, a gold
 *   birch, a brown oak and a dry, crumpled maple. Each has its real outline (lobes, saw
 *   teeth), veins, a stem, colour that fades from the stem and a few spots.
 * - A cupped, slightly curled leaf card (cut out of the sheet with alpha), so leaves catch
 *   the light like real ones instead of lying as flat coloured shapes.
 * - Per-instance: which leaf (`aCell`) and a gentle tint (instance colour), so a pile reads
 *   as many different leaves in natural browns, rusts and golds.
 *
 * Without a canvas (tests, very old browsers) the material falls back to plain colour.
 */

/** Which picture on the sheet: [column, row]. */
export const LEAF_KIND = Object.freeze({ maple: [0, 0], birch: [1, 0], oak: [0, 1], dry: [1, 1] });

/** How often each kind turns up: on a lawn, and in a raked pile (mostly brown). */
export const LEAF_MIX = Object.freeze({
  lawn: [['maple', 0.34], ['birch', 0.22], ['oak', 0.24], ['dry', 0.20]],
  pile: [['maple', 0.20], ['birch', 0.12], ['oak', 0.36], ['dry', 0.32]]
});

export function pickLeafKind(mix, r) {
  let acc = 0;
  for (const [kind, w] of mix) { acc += w; if (r <= acc) return kind; }
  return mix[mix.length - 1][0];
}

/** A soft per-leaf tint (multiplies the drawn colours): mostly brightness, a little warmth. */
export function leafTint(rand, out = new THREE.Color()) {
  const b = 0.72 + rand() * 0.34;
  const warm = (rand() - 0.5) * 0.08;
  return out.setRGB(Math.min(1, b + warm), b, Math.max(0, b - warm * 1.5));
}

// ---------------------------------------------------------------------------------------
// The leaf sheet

const CELL = 256;
let sheet;

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Outline points of a leaf in a cell, stem at the bottom, tip at the top. */
function outline(kind, rand) {
  const pts = [];
  const cx = CELL / 2;
  if (kind === 'maple' || kind === 'dry') {
    // Five pointed lobes with saw teeth; the base sits a little below the centre.
    const cy = CELL * 0.56;
    const R = CELL * 0.43;
    const n = 220;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;          // 0 = up (tip), clockwise
      const rel = ((a + Math.PI) % (Math.PI * 2)) - Math.PI; // -π..π, 0 at the tip
      // Lobes at 0, ±72°, ±144° (the bottom pair short); notch at the stem.
      const lobe = Math.pow(Math.abs(Math.cos(rel * 2.5)), 0.55);
      const lowSide = Math.abs(rel) > 2.1 ? 0.55 : Math.abs(rel) > 1.0 ? 0.92 : 1;
      const stemNotch = Math.abs(rel) > 2.85 ? 0.35 : 1;
      const teeth = 1 + 0.06 * Math.max(0, Math.sin(a * 38));
      const wobble = 1 + (rand() - 0.5) * 0.03;
      const r = R * (0.38 + 0.62 * lobe) * lowSide * stemNotch * teeth * wobble;
      pts.push([cx + Math.sin(a) * r, cy - Math.cos(a) * r]);
    }
  } else if (kind === 'oak') {
    // Oblong with rounded lobes down each side.
    const top = CELL * 0.07;
    const bottom = CELL * 0.86;
    const W = CELL * 0.27;
    const n = 90;
    const side = (sign) => {
      const out = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n; // 0 base → 1 tip
        const body = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), 0.75) * (0.75 + 0.25 * t);
        const lobes = 0.62 + 0.38 * Math.pow(Math.abs(Math.sin(t * Math.PI * 4.5 + 0.4)), 0.7);
        const w = W * body * lobes * (1 + (rand() - 0.5) * 0.04);
        out.push([cx + sign * w, bottom - (bottom - top) * t]);
      }
      return out;
    };
    pts.push(...side(1), ...side(-1).reverse());
  } else {
    // Birch: an oval with a pointed tip and fine teeth.
    const top = CELL * 0.2;
    const bottom = CELL * 0.8;
    const W = CELL * 0.21;
    const n = 110;
    const side = (sign) => {
      const out = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const body = Math.pow(Math.sin(Math.PI * t), 0.65) * (1.05 - 0.45 * t * t);
        const teeth = 1 + 0.035 * Math.max(0, Math.sin(t * 95));
        out.push([cx + sign * W * body * teeth, bottom - (bottom - top) * t]);
      }
      return out;
    };
    pts.push(...side(1), ...side(-1).reverse());
  }
  return pts;
}

const PALETTES = {
  maple: { base: '#c2521f', mid: '#d4802f', edge: '#8f2c18', vein: 'rgba(250,205,120,0.55)', spot: 'rgba(90,30,15,0.35)' },
  birch: { base: '#c99a34', mid: '#d8b452', edge: '#93682a', vein: 'rgba(250,235,170,0.5)', spot: 'rgba(120,80,20,0.3)' },
  oak: { base: '#8a5a2b', mid: '#a5723a', edge: '#5e3a1b', vein: 'rgba(210,170,110,0.45)', spot: 'rgba(50,30,15,0.35)' },
  dry: { base: '#7b4a24', mid: '#9b6534', edge: '#4c2b14', vein: 'rgba(200,150,95,0.4)', spot: 'rgba(40,22,10,0.45)' }
};

function drawLeaf(ctx, kind, ox, oy, rand) {
  const pal = PALETTES[kind];
  const pts = outline(kind, rand);
  ctx.save();
  ctx.translate(ox, oy);
  const shape = () => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };
  shape();
  ctx.save();
  ctx.clip();
  // Colour fades from the stem outwards.
  const g = ctx.createRadialGradient(CELL / 2, CELL * 0.78, CELL * 0.04, CELL / 2, CELL * 0.5, CELL * 0.52);
  g.addColorStop(0, pal.mid);
  g.addColorStop(0.55, pal.base);
  g.addColorStop(1, pal.edge);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CELL, CELL);
  // Mottling and a few spots.
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = i % 3 ? 'rgba(255,220,150,0.045)' : 'rgba(60,25,10,0.06)';
    ctx.beginPath();
    ctx.arc(rand() * CELL, rand() * CELL, 4 + rand() * 12, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < (kind === 'dry' ? 9 : 4); i++) {
    ctx.fillStyle = pal.spot;
    ctx.beginPath();
    ctx.arc(CELL * (0.3 + rand() * 0.4), CELL * (0.25 + rand() * 0.5), 1.5 + rand() * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Veins.
  ctx.strokeStyle = pal.vein;
  ctx.lineCap = 'round';
  const base = kind === 'maple' || kind === 'dry' ? [CELL / 2, CELL * 0.62] : [CELL / 2, kind === 'birch' ? CELL * 0.8 : CELL * 0.84];
  const tips = kind === 'maple' || kind === 'dry'
    ? [0, 72, -72, 140, -140].map((d) => {
      const a = (d * Math.PI) / 180;
      return [CELL / 2 + Math.sin(a) * CELL * 0.4, CELL * 0.56 - Math.cos(a) * CELL * 0.4];
    })
    : [[CELL / 2, kind === 'birch' ? CELL * 0.21 : CELL * 0.1]];
  ctx.lineWidth = 3.2;
  for (const [tx, ty] of tips) {
    ctx.beginPath();
    ctx.moveTo(base[0], base[1]);
    ctx.quadraticCurveTo((base[0] + tx) / 2 + (rand() - 0.5) * 8, (base[1] + ty) / 2, tx, ty);
    ctx.stroke();
  }
  ctx.lineWidth = 1.4;
  for (const [tx, ty] of tips) {
    for (let k = 1; k <= 4; k++) {
      const t = k / 5;
      const px = base[0] + (tx - base[0]) * t;
      const py = base[1] + (ty - base[1]) * t;
      const dx = tx - base[0];
      const dy = ty - base[1];
      const len = Math.hypot(dx, dy) || 1;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + (-dy / len) * s * 26 + dx / len * 14, py + (dx / len) * s * 26 + dy / len * 14);
        ctx.stroke();
      }
    }
  }
  if (kind === 'dry') {
    // Crumpled: light creases and dark cracks.
    for (let i = 0; i < 7; i++) {
      ctx.strokeStyle = i % 2 ? 'rgba(230,190,130,0.25)' : 'rgba(30,15,5,0.35)';
      ctx.lineWidth = 1 + rand() * 1.5;
      ctx.beginPath();
      ctx.moveTo(rand() * CELL, rand() * CELL);
      ctx.lineTo(rand() * CELL, rand() * CELL);
      ctx.stroke();
    }
  }
  ctx.restore();
  // A darker rim.
  shape();
  ctx.strokeStyle = 'rgba(40,18,8,0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Stem.
  ctx.strokeStyle = PALETTES[kind].edge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(base[0], base[1]);
  ctx.quadraticCurveTo(CELL / 2 + 2, CELL * 0.85, CELL / 2 + 6, CELL * 0.93);
  ctx.stroke();
  ctx.restore();
}

/** The shared 2×2 leaf sheet, or null where there is no canvas. */
export function leafSheet() {
  if (sheet !== undefined) return sheet;
  sheet = null;
  try {
    if (typeof document === 'undefined') return sheet;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = CELL * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.beginPath !== 'function' || typeof ctx.quadraticCurveTo !== 'function') return sheet;
    const rand = mulberry(1234);
    for (const [kind, [cx, cy]] of Object.entries(LEAF_KIND)) drawLeaf(ctx, kind, cx * CELL, cy * CELL, rand);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.flipY = false; // row 0 of the canvas = v 0
    tex.needsUpdate = true;
    sheet = tex;
  } catch {
    sheet = null;
  }
  return sheet;
}

/** A leaf-litter tile for the inside of a raked pile: many small brown leaves overlapping. */
let litter;
export function leafLitterTexture() {
  if (litter !== undefined) return litter;
  litter = null;
  try {
    if (typeof document === 'undefined') return litter;
    const src = leafSheet();
    if (!src) return litter;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#4a2f18';
    ctx.fillRect(0, 0, 256, 256);
    const rand = mulberry(77);
    const cells = Object.values(LEAF_KIND);
    for (let i = 0; i < 140; i++) {
      const [cx, cy] = cells[Math.floor(rand() * cells.length)];
      const size = 40 + rand() * 36;
      const x = rand() * 256;
      const y = rand() * 256;
      for (const [wx, wy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
        ctx.save();
        ctx.translate(x + wx, y + wy);
        ctx.rotate(rand() * Math.PI * 2);
        ctx.globalAlpha = 0.85;
        ctx.filter = `brightness(${0.55 + rand() * 0.45})`;
        ctx.drawImage(src.image, cx * CELL, cy * CELL, CELL, CELL, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    litter = tex;
  } catch {
    litter = null;
  }
  return litter;
}

// ---------------------------------------------------------------------------------------
// Geometry and material

/**
 * A leaf card `size` long (tip toward -Z), cupped along the midrib and curling up at the tip
 * and edges. UVs cover one cell of the sheet (the shader moves them to the right cell).
 */
export function createLeafCard(size = 0.09, { cup = 0.12, curl = 0.1 } = {}) {
  const geo = new THREE.PlaneGeometry(size, size, 4, 4);
  geo.rotateX(-Math.PI / 2); // lie flat: +Y up, v runs along -Z (tip)
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / size;  // -0.5..0.5 across
    const z = -p.getZ(i) / size; // -0.5 stem .. 0.5 tip
    const y = (x * x * 4) * cup * size + Math.max(0, z) ** 2 * 4 * curl * size;
    p.setY(i, y);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Standard material for leaf cards: the leaf sheet, cut out with alpha, both sides lit.
 * Instanced meshes pick their leaf with an `aCell` attribute (see setLeafKinds).
 */
export function createLeafMaterial({ roughness = 0.8 } = {}) {
  const map = leafSheet();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map,
    alphaTest: map ? 0.5 : 0,
    roughness,
    metalness: 0,
    side: THREE.DoubleSide
  });
  if (!map) mat.color.setHex(0xa0582a);
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = vMapUv * 0.5 + aCell * 0.5;\n#endif');
  };
  mat.customProgramCacheKey = () => 'maple-leaf-cells';
  return mat;
}

/** Gives each instance a leaf kind (`aCell`) from a mix; returns the kinds chosen. */
export function setLeafKinds(mesh, count, mix, rand) {
  const cells = new Float32Array(count * 2);
  const kinds = [];
  for (let i = 0; i < count; i++) {
    const kind = pickLeafKind(mix, rand());
    const [cx, cy] = LEAF_KIND[kind];
    cells[i * 2] = cx;
    cells[i * 2 + 1] = cy;
    kinds.push(kind);
  }
  mesh.geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
  return kinds;
}
