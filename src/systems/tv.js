/**
 * Small front-room TV: a stand-and-set prop facing the sofa, a generic
 * on/off interactable, a cheap animated screen, a desktop-only glow, and
 * a quiet looping tune. Registered from main.js (like Cook and the wall
 * switch) so older highlighter counts stay stable.
 */
import * as THREE from 'three';
import { TV_CENTER, TV_SIZE, TV_INTERACT, TV_COLLIDER, TV_YAW } from '../world/interior.js';
import { PROPS } from '../world/palette.js';
import { bevelBox } from '../world/shapes.js';

export { TV_CENTER, TV_SIZE, TV_INTERACT, TV_COLLIDER, TV_YAW };

export const TV_SCREEN_W = 256;
export const TV_SCREEN_H = 144;
/** Screen updates at 12 Hz so broadcasts look smooth while staying cheap on mobile. */
export const TV_UPDATE_HZ = 12;
export const TV_UPDATE_INTERVAL = 1 / TV_UPDATE_HZ;

const OFF_COLOR = 0x101218;
const SCREEN_W = 0.62;
const SCREEN_H = 0.34;
const CHANNEL_SEC = 22;
const NEWS_TICKER = 'MAPLE LANE FORECAST: PLEASANT  •  SATURDAY FARMERS MARKET AT MAPLE LANE PARK  •  SUNDAY POND FISHING DERBY  •  ROUTE 9 CLEAR  •  ';

export function tvPrompt(on, isMobile) {
  const v = on ? 'turn TV off' : 'turn TV on';
  return isMobile ? ('Tap to ' + v) : ('Press E to ' + v);
}

export function tvCollider(object) {
  const c = TV_COLLIDER;
  return { id: 'main-int-tv', minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ, object };
}

function makeScreenCanvas() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = TV_SCREEN_W;
    canvas.height = TV_SCREEN_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    return { canvas, ctx };
  } catch {
    return null;
  }
}

function drawNewsChannel(ctx, w, h, t) {
  // Studio backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#142a4f');
  bg.addColorStop(0.65, '#1e4278');
  bg.addColorStop(1, '#10213d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Studio window / map card behind anchor
  ctx.fillStyle = '#255594';
  ctx.fillRect(14, 16, 94, 56);
  ctx.strokeStyle = '#6fb0ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 16, 94, 56);
  // Stylized weather sun + cloud graphic
  ctx.fillStyle = '#f6c84c';
  ctx.beginPath();
  ctx.arc(44, 40, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8f2ff';
  ctx.beginPath();
  ctx.arc(62, 46, 9, 0, Math.PI * 2);
  ctx.arc(73, 45, 10, 0, Math.PI * 2);
  ctx.arc(83, 48, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d7ecff';
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText('MAPLE LANE', 22, 66);

  // Animated news anchor
  const nod = Math.sin(t * 2.4) * 2;
  const gesture = Math.sin(t * 3.8) * 5;
  ctx.fillStyle = '#1b2638';
  ctx.beginPath();
  ctx.ellipse(174, 108, 30, 28, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  // Collar & tie
  ctx.fillStyle = '#f0f4f8';
  ctx.beginPath();
  ctx.moveTo(166, 86); ctx.lineTo(182, 86); ctx.lineTo(174, 102); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c83e3b';
  ctx.fillRect(172, 90, 4, 14);
  // Head & hair
  ctx.fillStyle = '#e2b592';
  ctx.beginPath();
  ctx.arc(174, 66 + nod, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3b2b22';
  ctx.beginPath();
  ctx.arc(174, 62 + nod, 14.5, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  // Moving hand / pen
  ctx.fillStyle = '#e2b592';
  ctx.beginPath();
  ctx.arc(146, 101 + gesture * 0.5, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // News desk
  ctx.fillStyle = '#2d3b52';
  ctx.fillRect(0, 104, w, 16);
  ctx.fillStyle = '#5da4f5';
  ctx.fillRect(0, 104, w, 2);

  // Lower-third banner & scrolling ticker
  ctx.fillStyle = '#b92b27';
  ctx.fillRect(0, 118, 56, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('MVN 4', 9, 135);

  ctx.fillStyle = '#0e1726';
  ctx.fillRect(56, 118, w - 56, 26);
  ctx.save();
  ctx.beginPath();
  ctx.rect(58, 118, w - 60, 26);
  ctx.clip();
  ctx.fillStyle = '#f2f6fc';
  ctx.font = '11px sans-serif';
  const scroll = (t * 42) % 520;
  ctx.fillText(NEWS_TICKER + NEWS_TICKER, 60 - scroll, 135);
  ctx.restore();
}

function drawNatureChannel(ctx, w, h, t) {
  // Golden-hour sky
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, '#3a68a8');
  sky.addColorStop(0.55, '#7ea8cc');
  sky.addColorStop(1, '#f0b878');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.62);

  // Setting sun
  ctx.fillStyle = '#ffe29a';
  ctx.beginPath();
  ctx.arc(182, 58, 16, 0, Math.PI * 2);
  ctx.fill();

  // Drifting clouds
  ctx.fillStyle = 'rgba(255,248,238,0.75)';
  for (let i = 0; i < 3; i++) {
    const cx = ((t * (7 + i * 3) + i * 95) % (w + 60)) - 30;
    const cy = 24 + i * 14;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 22, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 12, cy - 3, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant ridge
  ctx.fillStyle = '#3f5a6e';
  ctx.beginPath();
  ctx.moveTo(0, 88);
  ctx.lineTo(48, 62);
  ctx.lineTo(108, 78);
  ctx.lineTo(164, 56);
  ctx.lineTo(222, 76);
  ctx.lineTo(w, 66);
  ctx.lineTo(w, 92);
  ctx.lineTo(0, 92);
  ctx.closePath();
  ctx.fill();

  // Lake water with shimmering ripples
  const lake = ctx.createLinearGradient(0, 88, 0, h);
  lake.addColorStop(0, '#4c7799');
  lake.addColorStop(1, '#203b54');
  ctx.fillStyle = lake;
  ctx.fillRect(0, 88, w, h - 88);
  ctx.fillStyle = 'rgba(255,226,154,0.45)';
  for (let i = 0; i < 6; i++) {
    const ry = 94 + i * 8;
    const rw = 26 - i * 2 + Math.sin(t * 3 + i) * 5;
    ctx.fillRect(182 - rw / 2 + Math.sin(t * 2 + i * 1.4) * 3, ry, rw, 2);
  }

  // Pine silhouettes along left shore
  ctx.fillStyle = '#1d3328';
  for (let i = 0; i < 5; i++) {
    const px = 14 + i * 19;
    const sway = Math.sin(t * 1.4 + i) * 1.5;
    const ph = 32 + (i % 3) * 10;
    ctx.beginPath();
    ctx.moveTo(px + sway, 98 - ph);
    ctx.lineTo(px - 11, 102);
    ctx.lineTo(px + 11, 102);
    ctx.closePath();
    ctx.fill();
  }

  // Gliding birds
  ctx.strokeStyle = '#1f2c3d';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 2; i++) {
    const bx = ((t * 18 + i * 44) % (w + 40)) - 20;
    const by = 32 + i * 11 + Math.sin(t * 4 + i) * 3;
    const wing = Math.sin(t * 9 + i) * 3;
    ctx.beginPath();
    ctx.moveTo(bx - 6, by + wing);
    ctx.quadraticCurveTo(bx - 2, by - 3, bx, by);
    ctx.quadraticCurveTo(bx + 2, by - 3, bx + 6, by + wing);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(12,20,30,0.62)';
  ctx.fillRect(10, 120, 124, 18);
  ctx.fillStyle = '#e8f4e8';
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText('MAPLE WILDLIFE', 18, 133);
}

function drawCookingChannel(ctx, w, h, t) {
  // Warm kitchen tile backdrop
  ctx.fillStyle = '#f2dec2';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(160,120,84,0.22)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 96); ctx.stroke(); }
  for (let y = 0; y < 96; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  // Counter & stovetop
  ctx.fillStyle = '#5c4738';
  ctx.fillRect(0, 94, w, 50);
  ctx.fillStyle = '#262a30';
  ctx.fillRect(58, 96, 140, 16);

  // Skillet & handle
  ctx.fillStyle = '#1f2329';
  ctx.fillRect(178, 86, 48, 6);
  ctx.beginPath();
  ctx.ellipse(128, 92, 54, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  // Sizzling food inside skillet
  ctx.fillStyle = '#d98a36';
  ctx.beginPath();
  ctx.ellipse(128, 90, 44, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5fa34d';
  for (let i = 0; i < 6; i++) {
    const sx = 98 + i * 12 + Math.sin(t * 5 + i) * 1.5;
    const sy = 88 + (i % 2) * 3;
    ctx.beginPath();
    ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rising steam wisps
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) {
    const phase = (t * 0.9 + i * 0.25) % 1;
    const sx = 104 + i * 16 + Math.sin(t * 3 + i * 2) * 5;
    const sy = 80 - phase * 52;
    ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.7;
    ctx.beginPath();
    ctx.moveTo(sx, sy + 12);
    ctx.quadraticCurveTo(sx + 6, sy + 4, sx - 2, sy - 6);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Show banner
  ctx.fillStyle = '#8f3a2b';
  ctx.fillRect(0, 118, w, 26);
  ctx.fillStyle = '#fff5e4';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('MAPLE KITCHEN  •  COZY SKILLET', 18, 135);
}

function paintScreen(ctx, canvas, t, on) {
  if (!ctx || !canvas) return;
  const w = canvas.width, h = canvas.height;
  if (!on) {
    ctx.fillStyle = '#0e1016';
    ctx.fillRect(0, 0, w, h);
    // Subtle dark screen reflection
    const sheen = ctx.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, 'rgba(255,255,255,0.04)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.02)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  const slot = Math.floor(t / CHANNEL_SEC) % 3;
  const localT = t % CHANNEL_SEC;

  // Brief channel-change static snow between shows
  if (localT < 0.22 && t > 1) {
    ctx.fillStyle = '#1b1f26';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      const gx = ((i * 37 + Math.floor(t * 97)) % w);
      const gy = ((i * 53 + Math.floor(t * 61)) % h);
      const v = 110 + ((i * 29) % 130);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(gx, gy, 5, 2);
    }
  } else if (slot === 0) {
    drawNewsChannel(ctx, w, h, t);
  } else if (slot === 1) {
    drawNatureChannel(ctx, w, h, t);
  } else {
    drawCookingChannel(ctx, w, h, t);
  }

  // Channel OSD badge in top-right corner
  const chLabel = slot === 0 ? 'CH 04' : (slot === 1 ? 'CH 07' : 'CH 12');
  ctx.fillStyle = 'rgba(10,14,22,0.58)';
  ctx.fillRect(w - 46, 8, 38, 16);
  ctx.fillStyle = '#a8f0c0';
  ctx.font = 'bold 10px monospace';
  ctx.fillText(chLabel, w - 42, 19);

  // Subtle CRT/LCD scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
}

export function createTv({ on = false, shadows = false } = {}) {
  const group = new THREE.Group();
  group.name = 'tv';
  group.rotation.y = TV_YAW;

  const standMat = new THREE.MeshLambertMaterial({ color: PROPS.tvStand });
  const bodyMat = new THREE.MeshLambertMaterial({ color: PROPS.tvBody });
  const stand = new THREE.Mesh(bevelBox(0.28, 0.42, 0.2, { max: 0.03 }), standMat);
  stand.name = 'tv-stand';
  stand.position.set(0, 0.21, 0);
  stand.castShadow = false;
  stand.receiveShadow = false;
  group.add(stand);

  const neck = new THREE.Mesh(bevelBox(0.06, 0.12, 0.06, { max: 0.015 }), standMat);
  neck.position.set(0, 0.48, 0);
  neck.castShadow = false;
  neck.receiveShadow = false;
  group.add(neck);

  const body = new THREE.Mesh(bevelBox(TV_SIZE.width, 0.4, 0.08, { segments: 2, max: 0.03 }), bodyMat);
  body.name = 'tv-body';
  body.position.set(0, 0.7, 0);
  body.castShadow = false;
  body.receiveShadow = false;
  group.add(body);

  const surface = makeScreenCanvas();
  let tex = null;
  if (surface) {
    paintScreen(surface.ctx, surface.canvas, 0, on);
    tex = new THREE.CanvasTexture(surface.canvas);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
  }
  const screenMat = new THREE.MeshBasicMaterial({
    color: on ? 0xffffff : OFF_COLOR,
    map: tex || null
  });
  const screen = new THREE.Mesh(new THREE.BoxGeometry(SCREEN_W, SCREEN_H, 0.012), screenMat);
  screen.name = 'tv-screen';
  screen.position.set(0, 0.7, 0.046);
  screen.castShadow = false;
  screen.receiveShadow = false;
  group.add(screen);

  let glow = null;
  if (shadows) {
    glow = new THREE.PointLight(0x88b4ff, 0, 2.8, 2);
    glow.name = 'tv-light';
    glow.castShadow = false;
    glow.position.set(0, 0.7, 0.35);
    group.add(glow);
  }

  let lit = !!on;
  let acc = TV_UPDATE_INTERVAL;
  let clock = 0;

  function paint(force) {
    if (surface) paintScreen(surface.ctx, surface.canvas, clock, lit);
    if (tex) {
      tex.needsUpdate = true;
    }
    if (lit) {
      // Keep screenMat white so the crisp 256x144 broadcast renders in full color.
      screenMat.color.setHex(0xffffff);
      if (glow) {
        const slot = Math.floor(clock / CHANNEL_SEC) % 3;
        const glowHex = slot === 0 ? 0x7eb2ff : (slot === 1 ? 0x9ec4e8 : 0xe8c89c);
        glow.color.setHex(glowHex);
        glow.intensity = 0.38 + 0.04 * Math.sin(clock * 2.1);
      }
    } else {
      screenMat.color.setHex(OFF_COLOR);
      if (glow) {
        glow.intensity = 0;
      }
    }
    void force;
  }

  function setOn(value) {
    lit = !!value;
    acc = TV_UPDATE_INTERVAL;
    paint(true);
    return lit;
  }

  function update(delta) {
    if (!lit) return;
    const dt = Math.max(0, Number(delta) || 0);
    clock += dt;
    acc += dt;
    if (acc < TV_UPDATE_INTERVAL) return;
    acc = 0;
    paint();
  }

  paint(true);

  group.userData.kind = 'tv';
  group.userData.id = 'tv';
  group.userData.isTv = true;
  group.userData.highlightMesh = body;
  group.userData.screen = screen;
  group.userData.glow = glow;
  group.userData.canvas = surface && surface.canvas;
  // Local +z is the screen front; after yaw -90° that faces the sofa (-x).
  group.userData.interactLocal = new THREE.Vector3(0, TV_INTERACT.y - TV_CENTER.y, 0.22);
  group.userData.getPrompt = (isMobile) => {
    const sc = group.userData.scene || (group.parent && group.parent.parent) || null;
    const api = sc && sc.userData && sc.userData.tvSet;
    const isOn = api && typeof api.isOn === 'function' ? api.isOn() : lit;
    return tvPrompt(isOn, isMobile);
  };
  group.userData.setOn = setOn;
  group.userData.updateScreen = update;
  group.userData.isScreenOn = () => lit;
  group.userData.interact = (ctx = {}) => {
    const sc = ctx.scene || group.userData.scene || (group.parent && group.parent.parent) || null;
    const api = ctx.tv || (sc && sc.userData && sc.userData.tvSet);
    let next;
    if (api && typeof api.toggle === 'function') next = api.toggle();
    else next = setOn(!lit);
    if (typeof ctx.save === 'function') ctx.save();
    return next;
  };
  return group;
}

/** Attach the TV to scene.userData.interactables once the interior exists. */
export function registerTvInteractable(scene) {
  if (!scene || !scene.userData) return null;
  const tv = scene.userData.tv;
  if (!tv) return null;
  const list = scene.userData.interactables || (scene.userData.interactables = []);
  if (!list.some((e) => e && (e.id === 'tv' || e.object === tv))) {
    list.push({ id: 'tv', kind: 'tv', object: tv, range: 2.1 });
  }
  return tv;
}

/**
 * On/off state for the front-room TV. The looping tune lives on sfx.setTv.
 */
export function createTvSet({
  scene,
  sfx = null,
  save = null,
  getPosition = null
} = {}) {
  let on = !!(scene && scene.userData && scene.userData.tvOn);

  function source() {
    return scene && scene.userData && scene.userData.tv;
  }

  function applyVisual() {
    const obj = source();
    if (obj && obj.userData && typeof obj.userData.setOn === 'function') obj.userData.setOn(on);
    if (scene && scene.userData) scene.userData.tvOn = on;
  }

  function applySound(opts = {}) {
    if (!sfx || typeof sfx.setTv !== 'function') return;
    const pos = opts.position || (typeof getPosition === 'function' ? getPosition() : null);
    sfx.setTv(on, {
      x: TV_CENTER.x,
      z: TV_CENTER.z,
      listenerX: pos && pos.x,
      listenerZ: pos && pos.z,
      indoor: opts.indoor
    });
  }

  function refresh(opts = {}) {
    applyVisual();
    applySound(opts);
    return on;
  }

  function isOn() { return on; }

  function setOn(value, opts = {}) {
    on = !!value;
    refresh(opts);
    return on;
  }

  function toggle(opts = {}) {
    return setOn(!on, opts);
  }

  function update(delta, opts = {}) {
    const obj = source();
    if (obj && obj.userData && typeof obj.userData.updateScreen === 'function') {
      obj.userData.updateScreen(delta);
    }
    applySound(opts);
  }

  function serialize() {
    return { on };
  }

  function apply(data) {
    if (data == null) return refresh();
    if (typeof data === 'boolean') on = data;
    else if (typeof data.on === 'boolean') on = data.on;
    else if (data.tv != null) {
      const raw = data.tv;
      on = typeof raw === 'boolean' ? raw : !!(raw && raw.on);
    }
    return refresh();
  }

  const api = { isOn, setOn, toggle, update, serialize, apply, refresh };
  if (scene) {
    if (!scene.userData) scene.userData = {};
    scene.userData.tvSet = api;
    scene.userData.tvOn = on;
  }
  refresh();
  return api;
}
