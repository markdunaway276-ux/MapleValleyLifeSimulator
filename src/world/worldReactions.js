import * as THREE from 'three';

/**
 * Round 5 — the world reacts to you.
 *
 *  - Bushes rustle: brushing past a shrub, a garden plant or a planter shakes it, a few
 *    leaves flutter off and you hear the leaves. Anything tagged `userData.rustle = true`
 *    (a mesh) or `userData.rustleSpots = [{ x, z, r, indices }]` (an InstancedMesh) counts.
 *  - Puddles splash: a step in a rain puddle throws up droplets and a ripple; landing a
 *    jump in one makes a big splash. Your next few steps leave wet footprints.
 *  - Footprints in snow: each step on settled snow leaves a print that slowly fills in.
 *
 * Steps come from the body's real foot landings when it is walking (playerRig.js), or from
 * the distance walked (first person, or while the body is loading).
 */

export const REACT = Object.freeze({
  rustleReach: 0.32,     // m beyond a bush's own radius that counts as brushing it
  rustleMinSpeed: 0.35,  // m/s
  rustleTilt: 0.16,      // rad at full shake
  rustleDecay: 3.2,      // per second
  rustleSoundGap: 0.32,  // s between rustle sounds
  stepLength: 0.72,      // m per step when counting by distance
  footSpacing: 0.11,     // m either side of the middle for distance steps
  snowFrom: 0.15,        // snow cover that takes prints
  snowPrintLife: 95,     // s
  wetSteps: 7,           // wet prints after a puddle
  wetPrintLife: 11,      // s
  maxPrints: 240,
  maxDrops: 72,
  maxRipples: 8,
  maxLeaves: 28,
  walkerHearing: 9       // m: neighbours' splashes and rustles are heard within this
});

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** True when a world point is inside a puddle mesh (a unit circle scaled into an ellipse). */
export function inPuddle(puddle, x, z, tmp = new THREE.Vector3()) {
  if (!puddle || !puddle.worldToLocal) return false;
  puddle.updateMatrixWorld?.(true);
  tmp.set(x, puddle.getWorldPosition ? puddle.getWorldPosition(tmp).y : 0, z);
  puddle.worldToLocal(tmp);
  return tmp.x * tmp.x + tmp.y * tmp.y <= 1;
}

/**
 * Turns movement into steps when the body's own foot landings aren't there: every
 * stepLength metres, alternating feet either side of the path.
 */
export function createStepCounter() {
  let walked = 0;
  let side = 'L';
  return {
    update(px, pz, dx, dz) {
      const d = Math.hypot(dx, dz);
      if (d < 1e-5 || d > 1.5) { if (d > 1.5) walked = 0; return null; }
      walked += d;
      if (walked < REACT.stepLength) return null;
      walked -= REACT.stepLength;
      side = side === 'L' ? 'R' : 'L';
      // Character's left is 90° anticlockwise from the walking direction (seen from above).
      const nx = -dz / d;
      const nz = dx / d;
      const o = side === 'L' ? -REACT.footSpacing : REACT.footSpacing;
      return { side, x: px - nx * o, z: pz - nz * o };
    },
    reset() { walked = 0; }
  };
}

/**
 * A shoe print in the XZ plane, toe toward -Z, about 28 cm long: the sole pad (wide at
 * the ball, narrowing to the arch) and a separate heel, the way a shoe dents snow.
 */
export function createFootprintGeometry() {
  const pad = (cz, halfLen, wide, narrow, n = 22) => {
    const shape = new THREE.Shape();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const t = (1 - Math.cos(a)) / 2;           // 0 at the front .. 1 at the back
      const w = wide + (narrow - wide) * t * t;   // wide at the toe, narrower toward the back
      const x = Math.sin(a) * w;
      const y = cz + Math.cos(a) * halfLen;       // shape +y = toe direction
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    return shape;
  };
  const sole = pad(0.045, 0.095, 0.05, 0.03);
  const heel = pad(-0.1, 0.042, 0.038, 0.036);
  const geo = new THREE.ShapeGeometry([sole, heel], 2);
  geo.rotateX(-Math.PI / 2); // shape +y -> world -z (forward)
  return geo;
}

/** Material whose instances fade with an `aFade` attribute (1 = full, 0 = gone). */
function fadingMaterial(color, opacity) {
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 0.9, metalness: 0, transparent: true, opacity, depthWrite: false,
    side: THREE.DoubleSide, // left prints are mirrored
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;');
  };
  mat.customProgramCacheKey = () => 'maple-fading-print';
  return mat;
}

/** Finds the things that react, under `root`. */
export function findRustlers(root) {
  const out = [];
  if (!root?.traverse) return out;
  const box = new THREE.Box3();
  const sphere = new THREE.Sphere();
  root.updateMatrixWorld?.(true);
  root.traverse((o) => {
    if (o.isInstancedMesh && Array.isArray(o.userData.rustleSpots)) {
      for (const spot of o.userData.rustleSpots) {
        out.push({ kind: 'instances', mesh: o, x: spot.x, z: spot.z, r: spot.r || 0.4, indices: spot.indices || [], amp: 0, phase: Math.random() * 6, dir: 0, base: null });
      }
    } else if (o.isMesh && o.userData.rustle) {
      box.setFromObject(o);
      if (box.isEmpty()) return;
      box.getBoundingSphere(sphere);
      out.push({ kind: 'mesh', mesh: o, x: sphere.center.x, z: sphere.center.z, r: Math.max(0.12, Math.min(1.2, sphere.radius)), top: box.max.y, amp: 0, phase: Math.random() * 6, dir: 0, baseRot: o.rotation.clone() });
    }
  });
  return out;
}

/** A fresh scan, keeping the entries (and rest poses) of bushes already known. */
function mergeRustlers(old, found) {
  const key = (r) => (r.kind === 'mesh' ? r.mesh.uuid : `${r.mesh.uuid}:${r.x}:${r.z}`);
  const known = new Map(old.map((r) => [key(r), r]));
  return found.map((r) => known.get(key(r)) || r);
}

export function createWorldReactions(scene, { quality = {} } = {}) {
  const group = new THREE.Group();
  group.name = 'world-reactions';
  scene?.add?.(group);
  const lite = quality && quality.shadows === false;
  const dummy = new THREE.Object3D();
  const tmp = new THREE.Vector3();
  const tmpM = new THREE.Matrix4();
  const tiltQ = new THREE.Quaternion();
  const tiltAxis = new THREE.Vector3();
  const counter = createStepCounter();

  // --- footprints -------------------------------------------------------------------
  const printGeo = createFootprintGeometry();
  const prints = {
    snow: makePrintMesh('snow-footprints', 0x8d99a8, 0.72),
    wet: makePrintMesh('wet-footprints', 0x15191d, 0.42)
  };
  function makePrintMesh(name, color, opacity) {
    const mesh = new THREE.InstancedMesh(printGeo, fadingMaterial(color, opacity), REACT.maxPrints);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    const fade = new THREE.InstancedBufferAttribute(new Float32Array(REACT.maxPrints), 1);
    mesh.geometry = printGeo.clone();
    mesh.geometry.setAttribute('aFade', fade);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < REACT.maxPrints; i++) mesh.setMatrixAt(i, zero);
    group.add(mesh);
    return { mesh, fade, born: new Float32Array(REACT.maxPrints).fill(-1), life: 1, next: 0, count: 0 };
  }

  function addPrint(kind, x, y, z, yaw, side, life) {
    const p = prints[kind];
    const i = p.next;
    p.next = (p.next + 1) % REACT.maxPrints;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw + (side === 'L' ? 0.06 : -0.06), 0);
    dummy.scale.set(side === 'L' ? -1 : 1, 1, 1);
    dummy.updateMatrix();
    p.mesh.setMatrixAt(i, dummy.matrix);
    p.mesh.instanceMatrix.needsUpdate = true;
    p.born[i] = clock;
    p.life = life;
    p.fade.setX(i, 1);
    p.fade.needsUpdate = true;
    p.count = Math.min(REACT.maxPrints, p.count + 1);
  }

  function fadePrints(kind, extraFade = 1) {
    const p = prints[kind];
    if (!p.count) return;
    let alive = 0;
    for (let i = 0; i < REACT.maxPrints; i++) {
      if (p.born[i] < 0) continue;
      const age = clock - p.born[i];
      // Full for most of its life, then fills in.
      const f = clamp01((p.life - age) / (p.life * 0.35)) * extraFade;
      if (f <= 0.001) {
        p.born[i] = -1;
        p.fade.setX(i, 0);
        p.mesh.setMatrixAt(i, tmpM.makeScale(0, 0, 0));
        p.mesh.instanceMatrix.needsUpdate = true;
      } else {
        p.fade.setX(i, f);
        alive++;
      }
    }
    p.count = alive;
    p.fade.needsUpdate = true;
  }

  // --- droplets, ripples and leaves ---------------------------------------------------
  const dropMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.02, 5, 4),
    new THREE.MeshStandardMaterial({ color: 0xc8d6e2, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }),
    REACT.maxDrops
  );
  dropMesh.name = 'puddle-droplets';
  dropMesh.frustumCulled = false;
  group.add(dropMesh);
  const drops = Array.from({ length: REACT.maxDrops }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));

  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xdfe9f2, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  const rippleGeo = new THREE.RingGeometry(0.86, 1, 28);
  rippleGeo.rotateX(-Math.PI / 2);
  const ripples = Array.from({ length: REACT.maxRipples }, () => {
    const m = new THREE.Mesh(rippleGeo, rippleMat.clone());
    m.name = 'puddle-ripple';
    m.visible = false;
    group.add(m);
    return { mesh: m, age: 0, life: 0, size: 0.4 };
  });

  const leafGeo = new THREE.PlaneGeometry(0.05, 0.034);
  const leafMesh = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), REACT.maxLeaves);
  leafMesh.name = 'rustle-leaves';
  leafMesh.frustumCulled = false;
  group.add(leafMesh);
  const leaves = Array.from({ length: REACT.maxLeaves }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, a: 0 }));
  const leafColor = new THREE.Color();
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < REACT.maxDrops; i++) dropMesh.setMatrixAt(i, hide);
  for (let i = 0; i < REACT.maxLeaves; i++) { leafMesh.setMatrixAt(i, hide); leafMesh.setColorAt(i, leafColor.setHex(0x4f7a3e)); }

  function spawnDrops(x, y, z, n, power) {
    for (let k = 0; k < n; k++) {
      const d = drops.find((p) => p.life <= 0);
      if (!d) return;
      const a = Math.random() * Math.PI * 2;
      const s = (0.35 + Math.random() * 0.7) * power;
      d.x = x; d.y = y + 0.02; d.z = z; d.floor = y;
      d.vx = Math.cos(a) * s; d.vz = Math.sin(a) * s;
      d.vy = (1.1 + Math.random() * 1.1) * power;
      d.life = 0.9;
    }
  }

  function spawnRipple(x, y, z, size) {
    const r = ripples.find((p) => p.age >= p.life) || ripples[0];
    r.age = 0;
    r.life = 0.75 + size * 0.5;
    r.size = size;
    r.mesh.position.set(x, y + 0.004, z);
    r.mesh.visible = true;
  }

  function spawnLeaves(x, y, z, n, color) {
    for (let k = 0; k < n; k++) {
      const i = leaves.findIndex((p) => p.life <= 0);
      if (i < 0) return;
      const l = leaves[i];
      const a = Math.random() * Math.PI * 2;
      l.x = x + Math.cos(a) * 0.12; l.y = y; l.z = z + Math.sin(a) * 0.12;
      l.vx = Math.cos(a) * 0.5; l.vz = Math.sin(a) * 0.5; l.vy = 0.5 + Math.random() * 0.5;
      l.spin = (Math.random() - 0.5) * 9;
      l.a = Math.random() * 6;
      l.life = 1.3 + Math.random() * 0.6;
      leafColor.copy(color || leafColor.setHex(0x4f7a3e)).offsetHSL(0, 0, (Math.random() - 0.5) * 0.08);
      leafMesh.setColorAt(i, leafColor);
    }
    if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  }

  // --- rustlers -------------------------------------------------------------------------
  let rustlers = [];
  let scanIn = 0;
  let soundGap = 0;
  const active = new Set();

  function shake(r, mag, awayX, awayZ) {
    r.amp = Math.max(r.amp, mag);
    const len = Math.hypot(awayX, awayZ) || 1;
    r.dirX = awayX / len;
    r.dirZ = awayZ / len;
    active.add(r);
  }

  function poseRustler(r) {
    const tilt = r.amp * REACT.rustleTilt * Math.sin(clock * 15 + r.phase);
    // Tilt about the horizontal axis across the push, so the bush leans away and back.
    tiltAxis.set(r.dirZ || 0, 0, -(r.dirX || 0));
    if (tiltAxis.lengthSq() < 1e-6) tiltAxis.set(1, 0, 0);
    tiltQ.setFromAxisAngle(tiltAxis.normalize(), tilt);
    if (r.kind === 'mesh') {
      r.mesh.rotation.copy(r.baseRot);
      r.mesh.quaternion.premultiply(tiltQ);
    } else {
      if (!r.base) r.base = r.indices.map((i) => { const m = new THREE.Matrix4(); r.mesh.getMatrixAt(i, m); return m; });
      const pos = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const sc = new THREE.Vector3();
      r.indices.forEach((idx, k) => {
        r.base[k].decompose(pos, q, sc);
        // Lean about the spot's base, a little more for higher parts.
        const lift = Math.max(0, pos.y);
        tmp.set(pos.x - r.x, lift, pos.z - r.z).applyQuaternion(tiltQ);
        pos.set(r.x + tmp.x, tmp.y, r.z + tmp.z);
        q.premultiply(tiltQ);
        r.mesh.setMatrixAt(idx, tmpM.compose(pos, q, sc));
      });
      r.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // --- puddles --------------------------------------------------------------------------
  let puddles = [];
  function findPuddles() {
    const g = scene?.getObjectByName?.('rain-puddles');
    puddles = g ? g.children.filter((m) => m.isMesh) : [];
    return g;
  }

  let clock = 0;
  let wetSteps = 0;
  let wasAirborne = false;
  let airTime = 0;

  function puddleAt(x, z) {
    const g = scene?.getObjectByName?.('rain-puddles');
    if (!g || !g.visible) return null;
    if (!puddles.length) findPuddles();
    for (const p of puddles) {
      if (p.visible === false) continue; // dried up
      const op = p.material?.opacity ?? 1;
      if (op < 0.12) continue;
      if (inPuddle(p, x, z, tmp)) return p;
    }
    return null;
  }

  /** Shake the bushes within reach of x, z (a walker moving at `speed` m/s). */
  function brush(x, z, speed, sfx) {
    for (const r of rustlers) {
      const dx = r.x - x;
      const dz = r.z - z;
      const reach = r.r + REACT.rustleReach;
      if (dx * dx + dz * dz > reach * reach) continue;
      const close = 1 - Math.hypot(dx, dz) / reach;
      const mag = clamp01(0.35 + speed / 4) * (0.6 + 0.4 * close);
      const fresh = r.amp < 0.25;
      shake(r, mag, dx, dz);
      if (fresh) {
        const leafCol = r.mesh.material?.color;
        spawnLeaves(r.x, (r.top ?? 0.5) - 0.05, r.z, lite ? 1 : 2 + Math.round(mag * 2), leafCol);
        if (sfx && soundGap <= 0) { sfx.play?.('rustle'); soundGap = REACT.rustleSoundGap; }
      }
    }
  }

  // Neighbours (and anything else walking) by id: { x, z, counter, wet }.
  const walkers = new Map();
  function updateWalkers(ctx, pos, opts, frameDt) {
    const list = Array.isArray(ctx.walkers) ? ctx.walkers : [];
    const seen = new Set();
    const snowCover = Number(ctx.snowCover) || 0;
    const dt = Math.max(1e-3, frameDt || 1 / 30);
    for (const w of list) {
      if (!w || w.id == null || !Number.isFinite(w.x) || !Number.isFinite(w.z)) continue;
      seen.add(w.id);
      let st = walkers.get(w.id);
      if (!st) { st = { x: w.x, z: w.z, counter: createStepCounter(), wet: 0 }; walkers.set(w.id, st); continue; }
      const dx = w.x - st.x;
      const dz = w.z - st.z;
      st.x = w.x;
      st.z = w.z;
      const moved = Math.hypot(dx, dz);
      if (moved > 2) { st.counter.reset(); continue; } // popped somewhere new
      if (moved < 1e-4) continue;
      const near = Math.hypot(w.x - pos.x, w.z - pos.z) < REACT.walkerHearing;
      const sfx = near ? ctx.sfx : null;
      if (opts.rustle !== false && moved / dt > REACT.rustleMinSpeed) brush(w.x, w.z, moved / dt, sfx);
      const step = st.counter.update(w.x, w.z, dx, dz);
      if (!step || w.indoor) continue;
      const gy = typeof ctx.groundAt === 'function' ? ctx.groundAt(step.x, step.z) : 0;
      const y = (Number.isFinite(gy) ? gy : 0) + 0.006;
      const yaw = Math.atan2(-dx, -dz);
      const puddle = opts.splashes !== false ? puddleAt(step.x, step.z) : null;
      if (puddle) {
        spawnDrops(step.x, puddle.position.y, step.z, lite ? 3 : 6, 0.8);
        spawnRipple(step.x, puddle.position.y, step.z, 0.35);
        sfx?.play?.('splash');
        st.wet = REACT.wetSteps;
        continue;
      }
      if (snowCover >= REACT.snowFrom && opts.footprints !== false) addPrint('snow', step.x, y, step.z, yaw, step.side, REACT.snowPrintLife);
      else if (st.wet > 0 && opts.splashes !== false) {
        addPrint('wet', step.x, y, step.z, yaw, step.side, REACT.wetPrintLife * (0.5 + st.wet / REACT.wetSteps / 2));
        st.wet--;
      }
    }
    for (const id of walkers.keys()) if (!seen.has(id)) walkers.delete(id);
  }

  return {
    group,
    /** Look again for bushes (call after building or growing plants). */
    rescan() { rustlers = mergeRustlers(rustlers, findRustlers(scene)); findPuddles(); return rustlers.length; },
    get rustlers() { return rustlers; },
    update(dt, ctx = {}) {
      dt = Math.max(0, Math.min(0.1, Number(dt) || 0));
      clock += dt;
      const opts = ctx.options || {};
      const pos = ctx.position;
      if (!pos) return;
      const groundY = typeof ctx.groundAt === 'function' ? ctx.groundAt(pos.x, pos.z) : 0;
      const speed = Number(ctx.speed) || 0;
      const onFoot = !ctx.driving && !ctx.sitting;
      if (soundGap > 0) soundGap -= dt;

      // Steps: real foot landings, or by distance.
      let steps = Array.isArray(ctx.steps) && ctx.steps.length ? ctx.steps : null;
      if (ctx.bodyStepping) counter.reset();
      else if (onFoot && !ctx.airborne) {
        const s = counter.update(pos.x, pos.z, ctx.dx || 0, ctx.dz || 0);
        if (s) steps = [s];
      }
      if (!onFoot) steps = null;

      // Landing a jump.
      if (ctx.airborne) airTime += dt;
      const landed = wasAirborne && !ctx.airborne && airTime > 0.16;
      if (!ctx.airborne) airTime = 0;
      wasAirborne = !!ctx.airborne;

      const yaw = Number(ctx.yaw) || 0;
      const snow = !ctx.indoor && (Number(ctx.snowCover) || 0) >= REACT.snowFrom && opts.footprints !== false;
      if (steps) {
        for (const st of steps) {
          const gy = typeof ctx.groundAt === 'function' ? ctx.groundAt(st.x, st.z) : groundY;
          const y = (Number.isFinite(gy) ? gy : 0) + 0.006;
          const puddle = opts.splashes !== false && !ctx.indoor ? puddleAt(st.x, st.z) : null;
          if (puddle) {
            spawnDrops(st.x, puddle.position.y, st.z, lite ? 5 : 9, 0.8 + Math.min(1, speed / 5) * 0.6);
            spawnRipple(st.x, puddle.position.y, st.z, 0.35 + Math.min(1, speed / 5) * 0.25);
            ctx.sfx?.play?.('splash');
            wetSteps = REACT.wetSteps;
            continue;
          }
          if (snow) addPrint('snow', st.x, y, st.z, yaw, st.side, REACT.snowPrintLife);
          else if (wetSteps > 0 && opts.splashes !== false) {
            addPrint('wet', st.x, y, st.z, yaw, st.side, REACT.wetPrintLife * (0.5 + wetSteps / REACT.wetSteps / 2));
            wetSteps--;
          }
        }
      }
      if (landed && onFoot && opts.splashes !== false && !ctx.indoor) {
        const p = puddleAt(pos.x, pos.z);
        if (p) {
          spawnDrops(pos.x, p.position.y, pos.z, lite ? 10 : 20, 1.5);
          spawnRipple(pos.x, p.position.y, pos.z, 0.8);
          spawnRipple(pos.x, p.position.y, pos.z, 0.45);
          ctx.sfx?.play?.('splash-big');
          wetSteps = REACT.wetSteps;
        }
      }

      // Bushes.
      if (scanIn <= 0) { scanIn = 6; rustlers = mergeRustlers(rustlers, findRustlers(scene)); }
      scanIn -= dt;
      if (opts.rustle !== false && onFoot && speed > REACT.rustleMinSpeed) brush(pos.x, pos.z, speed, ctx.sfx);

      // Neighbours walking about leave prints, splash and brush bushes too.
      updateWalkers(ctx, pos, opts, dt);

      for (const r of active) {
        r.amp *= Math.exp(-REACT.rustleDecay * dt);
        if (r.amp < 0.01) {
          r.amp = 0;
          poseRustler(r);
          active.delete(r);
        } else {
          poseRustler(r);
        }
      }

      // Particles.
      let anyDrop = false;
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        if (d.life <= 0) continue;
        d.life -= dt;
        d.vy -= 9.8 * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.y < (d.floor ?? groundY) - 0.02 || d.life <= 0) { d.life = 0; dropMesh.setMatrixAt(i, hide); anyDrop = true; continue; }
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.7 + d.life * 0.5);
        dummy.updateMatrix();
        dropMesh.setMatrixAt(i, dummy.matrix);
        anyDrop = true;
      }
      if (anyDrop) dropMesh.instanceMatrix.needsUpdate = true;
      for (const r of ripples) {
        if (r.age >= r.life) { r.mesh.visible = false; continue; }
        r.age += dt;
        const u = clamp01(r.age / r.life);
        r.mesh.scale.setScalar(0.05 + r.size * Math.sqrt(u));
        r.mesh.material.opacity = 0.55 * (1 - u);
      }
      let anyLeaf = false;
      for (let i = 0; i < leaves.length; i++) {
        const l = leaves[i];
        if (l.life <= 0) continue;
        l.life -= dt;
        // Flutter: drag and a side-to-side sway as it falls.
        l.vx *= Math.exp(-2.2 * dt); l.vz *= Math.exp(-2.2 * dt);
        l.vy = Math.max(-0.6, l.vy - 3.2 * dt);
        l.a += l.spin * dt;
        l.x += (l.vx + Math.sin(l.a) * 0.25) * dt; l.y += l.vy * dt; l.z += l.vz * dt;
        const floor = groundY + 0.01;
        if (l.y < floor) { l.y = floor; l.vy = 0; l.vx = 0; l.vz = 0; l.spin = 0; }
        if (l.life <= 0) { l.life = 0; leafMesh.setMatrixAt(i, hide); anyLeaf = true; continue; }
        dummy.position.set(l.x, l.y, l.z);
        dummy.rotation.set(l.y > floor ? Math.sin(l.a) * 0.9 : -Math.PI / 2, l.a, l.y > floor ? Math.cos(l.a * 0.7) * 0.6 : 0);
        dummy.scale.setScalar(Math.min(1, l.life * 2));
        dummy.updateMatrix();
        leafMesh.setMatrixAt(i, dummy.matrix);
        anyLeaf = true;
      }
      if (anyLeaf) leafMesh.instanceMatrix.needsUpdate = true;

      // Prints: snow prints fill in as the snow melts too.
      fadePrints('snow', clamp01(((Number(ctx.snowCover) || 0) - 0.05) / 0.2));
      fadePrints('wet');
    },
    /** For tests and the debug panel. */
    debug: () => ({
      snowPrints: prints.snow.count,
      wetPrints: prints.wet.count,
      drops: drops.filter((d) => d.life > 0).length,
      ripples: ripples.filter((r) => r.age < r.life).length,
      leaves: leaves.filter((l) => l.life > 0).length,
      shaking: active.size,
      wetSteps
    }),
    splashAt(x, z) { const p = puddleAt(x, z); if (p) { spawnDrops(x, p.position.y, z, 12, 1.2); spawnRipple(x, p.position.y, z, 0.5); } return !!p; },
    dispose() {
      group.removeFromParent();
    }
  };
}
