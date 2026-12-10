import * as THREE from 'three';
import { KENNEY_INNER, FLOOR_Y, CEILING_Y, SECOND_FLOOR_Y, STAIRWELL, HOUSE_SCALE_XZ, HOUSE_CENTER_Z } from './interior.js';
import { applyPbrSurface } from './pbrTextures.js';

const sx = (x) => x * HOUSE_SCALE_XZ;
const sz = (z) => HOUSE_CENTER_Z + (z + 10) * HOUSE_SCALE_XZ;

/**
 * Pure floor-elevation query for the two-story main house.
 * Returns 0 on the ground floor / outdoors, smoothly ramps along the
 * hardwood staircase (STAIRWELL), and returns SECOND_FLOOR_Y upstairs.
 */
export function houseFloorHeight(x, z, currentFloorY = 0) {
  const K = KENNEY_INNER;
  const inMainFootprint = (x >= K.west && x <= K.east && z >= K.back && z <= K.notchWall)
    || (x >= K.west && x <= K.frontRoomEast && z >= K.notchWall && z <= K.front);
  if (!inMainFootprint) return 0;

  const S = STAIRWELL;
  const onStairsX = x >= S.minX - 0.1 && x <= S.maxX + 0.1;
  if (onStairsX && z <= S.maxZ + 0.15 && z >= S.minZ - 0.15) {
    // Linear ramp from z = S.maxZ (bottom, 0) up to z = S.minZ (top, SECOND_FLOOR_Y).
    const t = THREE.MathUtils.clamp((S.maxZ - z) / (S.maxZ - S.minZ), 0, 1);
    return t * SECOND_FLOOR_Y;
  }
  if (currentFloorY >= 1.8) return SECOND_FLOOR_Y;
  return 0;
}

/**
 * Interior visual & interactive upgrades for the player's main house:
 *  1. Crisp baseboards, crown moulding, doorway casings & curtained windows
 *  2. Cozy interactive living-room hearth fireplace with flickering embers
 *  3. Kitchen upper cabinets, stainless sink & faucet, hanging cookware rack & under-cabinet light
 *  4. Bedroom standing wardrobe mirror, nightstand lamp & alarm clock
 *  5. Bathroom backlit vanity mirror, chrome rain showerhead & folded towel rack
 */
export function buildHouseInteriorUpgrades(quality, lightPool = null) {
  const group = new THREE.Group();
  group.name = 'main-house-interior-upgrades';
  const K = KENNEY_INNER;
  const fy = FLOOR_Y;
  const cy = CEILING_Y;

  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.55 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4e33, roughness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a24b, metalness: 0.78, roughness: 0.28 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd4dde6, metalness: 0.85, roughness: 0.22 });
  const curtainMat = new THREE.MeshStandardMaterial({ color: 0x7e9682, roughness: 0.92, side: THREE.DoubleSide });
  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd2, roughness: 0.5 });

  // -------------------------------------------------------------------------
  // 1. Baseboards, crown moulding, doorway casings & curtained windows
  // -------------------------------------------------------------------------
  const addTrimStrip = (w, d, x, z) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.11, d), trimMat);
    base.position.set(x, fy + 0.055, z);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d + 0.01), trimMat);
    crown.position.set(x, cy - 0.04, z);
    group.add(base, crown);
  };
  // West wall, back wall, east wall, and kitchen front wall.
  addTrimStrip(0.03, K.front - K.back, K.west + 0.015, (K.front + K.back) / 2);
  addTrimStrip(K.east - K.west, 0.03, (K.west + K.east) / 2, K.back + 0.015);
  addTrimStrip(0.03, K.notchWall - K.back, K.east - 0.015, (K.notchWall + K.back) / 2);
  addTrimStrip(K.frontRoomEast - K.west, 0.03, (K.west + K.frontRoomEast) / 2, K.front - 0.015);
  addTrimStrip(0.03, K.front - K.notchWall, K.frontRoomEast - 0.015, (K.front + K.notchWall) / 2);

  // Doorway casings around the bedroom opening (-2.35..-0.65 at K.notchWall) & bathroom opening (-1.85..-0.85 at -14.45).
  const addCasing = (x0, x1, z, topY) => {
    const h = topY - fy;
    for (const x of [x0, x1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.19), trimMat);
      post.position.set(x, fy + h / 2, z);
      group.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.14, 0.08, 0.19), trimMat);
    lintel.position.set((x0 + x1) / 2, topY + 0.02, z);
    group.add(lintel);
  };
  addCasing(-2.35, -0.65, K.notchWall, cy - 0.12);
  addCasing(-1.85, -0.85, -14.45, 2.12 + fy);

  // Wooden window sills, brass curtain rods & soft draped curtains on all 4 windows.
  const addWindowDress = (facing, wallCoord, c0, c1) => {
    const span = Math.abs(c1 - c0);
    const mid = (c0 + c1) / 2;
    const winBot = 1.10;
    const winTop = 1.88;
    const rodY = winTop + 0.14;
    const isZ = facing[1] === 'z';
    const sign = facing[0] === '+' ? 1 : -1;

    const sill = new THREE.Mesh(
      new THREE.BoxGeometry(isZ ? span + 0.18 : 0.12, 0.04, isZ ? 0.12 : span + 0.18),
      woodMat
    );
    sill.position.set(isZ ? mid : wallCoord + sign * 0.05, winBot - 0.02, isZ ? wallCoord + sign * 0.05 : mid);
    group.add(sill);

    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, span + 0.42, 10), brassMat);
    if (isZ) rod.rotation.z = Math.PI / 2;
    else rod.rotation.x = Math.PI / 2;
    rod.position.set(isZ ? mid : wallCoord + sign * 0.06, rodY, isZ ? wallCoord + sign * 0.06 : mid);
    group.add(rod);

    const panelH = rodY - (winBot - 0.28);
    const panelW = 0.28;
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(
        new THREE.BoxGeometry(isZ ? panelW : 0.045, panelH, isZ ? 0.045 : panelW),
        curtainMat
      );
      const offset = side * (span / 2 + 0.04);
      p.position.set(
        isZ ? mid + offset : wallCoord + sign * 0.065,
        rodY - panelH / 2 - 0.01,
        isZ ? wallCoord + sign * 0.065 : mid + offset
      );
      group.add(p);
    }
  };
  addWindowDress('-z', K.front, sx(-3.6741), sx(-2.1859));  // living room front-left
  addWindowDress('+x', K.west, sz(-11.0737), sz(-9.5922));  // bedroom west
  addWindowDress('+z', K.back, sx(-3.6741), sx(-2.1859));   // bedroom back
  addWindowDress('+z', K.back, sx(2.25), sx(3.7333));       // kitchen back

  // -------------------------------------------------------------------------
  // 2. Cozy Interactive Living Room Fireplace (against P1 partition, facing +z)
  // -------------------------------------------------------------------------
  const fpX = -3.82;
  const fpZ = K.notchWall + 0.24;
  const fireplace = new THREE.Group();
  fireplace.name = 'house-fireplace';
  fireplace.position.set(fpX, fy, fpZ);

  const brickMat = new THREE.MeshStandardMaterial({ color: 0x8d4a3a, roughness: 0.88 });
  const hearthMat = new THREE.MeshStandardMaterial({ color: 0x6b645c, roughness: 0.82 });
  const fireboxMat = new THREE.MeshStandardMaterial({ color: 0x1b1715, roughness: 0.95 });

  const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.10, 0.56), hearthMat);
  hearth.position.set(0, 0.05, 0.08);
  const surround = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.12, 0.36), brickMat);
  surround.position.set(0, 0.62, -0.02);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.92, cy - fy - 1.2, 0.28), brickMat);
  chimney.position.set(0, 1.18 + (cy - fy - 1.2) / 2, -0.04);
  const mantel = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.09, 0.44), woodMat);
  mantel.position.set(0, 1.22, 0.02);
  const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.66, 0.20), fireboxMat);
  cavity.position.set(0, 0.44, 0.09);

  // Firewood logs inside the firebox.
  const logMat = new THREE.MeshStandardMaterial({ color: 0x4b3222, roughness: 0.92 });
  const logGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.48, 8);
  logGeo.rotateZ(Math.PI / 2);
  const log1 = new THREE.Mesh(logGeo, logMat);
  log1.position.set(0, 0.18, 0.12);
  log1.rotation.y = 0.14;
  const log2 = new THREE.Mesh(logGeo, logMat);
  log2.position.set(0.02, 0.24, 0.11);
  log2.rotation.y = -0.22;

  // Flickering flames + glowing ember bed.
  const emberMat = new THREE.MeshStandardMaterial({ color: 0x3b180c, emissive: 0xff5a1f, emissiveIntensity: 1.4, roughness: 0.9 });
  const emberBed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.16), emberMat);
  emberBed.position.set(0, 0.13, 0.12);
  const flames = [];
  const flameColors = [0xff6b1a, 0xffaa2b, 0xffe066];
  for (let i = 0; i < 3; i++) {
    const fMat = new THREE.MeshBasicMaterial({ color: flameColors[i], transparent: true, opacity: 0.88 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.075 - i * 0.012, 0.26 - i * 0.03, 8), fMat);
    cone.position.set((i - 1) * 0.11, 0.30, 0.12);
    fireplace.add(cone);
    flames.push({ mesh: cone, mat: fMat, phase: i * 1.9, baseH: 0.26 - i * 0.03 });
  }

  // Mantel decor: brass clock + warm pillar candle.
  const mClock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.09), brassMat);
  mClock.position.set(0, 1.35, 0.04);
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.038, 0.16, 10), new THREE.MeshStandardMaterial({ color: 0xf7eed8, roughness: 0.7 }));
  candle.position.set(0.46, 1.34, 0.04);

  let fireLight;
  if (lightPool) {
    fireLight = lightPool.addPoint({ x: fpX, y: fy + 0.55, z: fpZ + 0.55, color: 0xff9340, intensity: 10, distance: 6.5, decay: 2 });
  } else {
    fireLight = new THREE.PointLight(0xff9340, 10, 6.5, 2);
    fireLight.position.set(0, 0.55, 0.55);
    fireplace.add(fireLight);
  }

  fireplace.add(hearth, surround, chimney, mantel, cavity, log1, log2, emberBed, mClock, candle);
  group.add(fireplace);

  let fireLit = true;
  let warmedToday = false;
  const fireplaceObject = new THREE.Group();
  fireplaceObject.name = 'house-fireplace-interact';
  fireplaceObject.position.set(fpX, fy + 0.75, fpZ + 0.32);
  fireplaceObject.userData.getPrompt = (mobile) => (mobile ? 'Tap to ' : 'Press E to ') + (fireLit ? 'extinguish fireplace' : 'light fireplace');
  fireplaceObject.userData.interact = (ctx) => {
    fireLit = !fireLit;
    if (fireLit && !warmedToday) {
      warmedToday = true;
      ctx?.needs?.add?.('energy', 8);
      ctx?.needs?.add?.('mood', 10);
      ctx?.toast?.('Lit the hearth fireplace — cozy and warm! (+8 Energy)');
    } else {
      ctx?.toast?.(fireLit ? 'Lit the fireplace.' : 'Put out the fireplace.');
    }
    return 'press';
  };
  group.add(fireplaceObject);

  // -------------------------------------------------------------------------
  // 3. Kitchen Upgrade: Upper Cabinets, Stainless Sink & Faucet, Hanging Pot Rack, Under-Cabinet Glow
  // -------------------------------------------------------------------------
  const kitchenGroup = new THREE.Group();
  kitchenGroup.name = 'house-kitchen-upgrades';
  // Upper cabinets flanking the back kitchen window (window spans sx(2.25)..sx(3.73) ≈ 2.79..4.63).
  for (const [cx, cw] of [[2.35, 0.68], [4.98, 0.68]]) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.72, 0.34), cabinetMat);
    cab.position.set(cx, 2.08, -16.54);
    const doorLine = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.66, 0.015), woodMat);
    doorLine.position.set(cx, 2.08, -16.365);
    const handleL = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.14, 0.025), steelMat);
    handleL.position.set(cx - 0.05, 1.92, -16.355);
    const handleR = handleL.clone();
    handleR.position.x = cx + 0.05;
    kitchenGroup.add(cab, doorLine, handleL, handleR);
  }
  // Under-cabinet warm LED glow strip over the counter.
  const underGlow = new THREE.Mesh(
    new THREE.BoxGeometry(3.0, 0.022, 0.05),
    new THREE.MeshBasicMaterial({ color: 0xfff0cc })
  );
  underGlow.position.set(3.68, 1.70, -16.56);
  kitchenGroup.add(underGlow);

  // Stainless steel kitchen sink basin & gooseneck chrome faucet at x = 2.65.
  const sinkRim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.024, 0.44), steelMat);
  sinkRim.position.set(2.65, 0.94 + fy, -16.38);
  const sinkBasin = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.028, 0.36), new THREE.MeshStandardMaterial({ color: 0x7b8691, metalness: 0.78, roughness: 0.32 }));
  sinkBasin.position.set(2.65, 0.945 + fy, -16.38);
  const faucetBase = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.24, 12), steelMat);
  faucetBase.position.set(2.65, 1.07 + fy, -16.58);
  const faucetArc = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.013, 10, 16, Math.PI), steelMat);
  faucetArc.position.set(2.65, 1.19 + fy, -16.51);
  faucetArc.rotation.y = Math.PI / 2;
  kitchenGroup.add(sinkRim, sinkBasin, faucetBase, faucetArc);

  // Hanging copper/steel cookware rack above the stove.
  const rackBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.95, 10), steelMat);
  rackBar.rotation.z = Math.PI / 2;
  rackBar.position.set(3.75, 2.52, -16.22);
  kitchenGroup.add(rackBar);
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xc27146, metalness: 0.82, roughness: 0.28 });
  for (let i = 0; i < 3; i++) {
    const px = 3.42 + i * 0.33;
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.11 - i * 0.012, 0.10 - i * 0.012, 0.045, 16), i === 1 ? steelMat : copperMat);
    pan.rotation.x = Math.PI / 2;
    pan.position.set(px, 2.26, -16.22);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), steelMat);
    stem.position.set(px, 2.42, -16.22);
    kitchenGroup.add(pan, stem);
  }
  group.add(kitchenGroup);

  // -------------------------------------------------------------------------
  // 4. Bedroom Standing Wardrobe Mirror, Nightstand Lamp & Alarm Clock
  // -------------------------------------------------------------------------
  const mirrorGroup = new THREE.Group();
  mirrorGroup.name = 'house-bedroom-mirror';
  mirrorGroup.position.set(-0.86, fy, -12.15);
  const mFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.66, 0.62), woodMat);
  mFrame.position.y = 0.86;
  const mGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.52, 1.54),
    new THREE.MeshStandardMaterial({ color: 0xdbe7f0, metalness: 0.92, roughness: 0.06 })
  );
  mGlass.rotation.y = -Math.PI / 2;
  mGlass.position.set(-0.028, 0.86, 0);
  mirrorGroup.add(mFrame, mGlass);
  group.add(mirrorGroup);

  const mirrorObject = new THREE.Group();
  mirrorObject.name = 'house-bedroom-mirror-interact';
  mirrorObject.position.set(-1.05, fy + 1.15, -12.15);
  mirrorObject.userData.getPrompt = (mobile) => (mobile ? 'Tap to ' : 'Press E to ') + 'check outfit in mirror';
  mirrorObject.userData.interact = (ctx) => {
    ctx?.toast?.('Looking sharp! Open Phone → Style anytime to try new outfits & hair.');
    return 'press';
  };
  group.add(mirrorObject);

  // Bedside lamp & green digital alarm clock on the nightstand (-3.05, -16.45).
  const bedside = new THREE.Group();
  bedside.position.set(-3.05, fy + 0.56, -16.45);
  const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.08, 12), brassMat);
  bBase.position.set(-0.08, 0.04, 0);
  const bShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.14, 16, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xfaeed6, emissive: 0xffd088, emissiveIntensity: 0.65, side: THREE.DoubleSide, roughness: 0.65 })
  );
  bShade.position.set(-0.08, 0.18, 0);
  const alarm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.065, 0.055), new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.4 }));
  alarm.position.set(0.11, 0.032, 0.06);
  const alarmFace = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.035), new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
  alarmFace.position.set(0.11, 0.035, 0.089);
  bedside.add(bBase, bShade, alarm, alarmFace);
  group.add(bedside);

  // -------------------------------------------------------------------------
  // 5. Bathroom Backlit Vanity Mirror, Chrome Rain Showerhead & Folded Towel Rack
  // -------------------------------------------------------------------------
  const bathWestIn = -2.35 + 0.075;
  const vanityBack = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.72, 0.56), new THREE.MeshBasicMaterial({ color: 0xe6f4ff }));
  vanityBack.position.set(bathWestIn + 0.015, 1.48, -15.25);
  const vanityGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.48, 0.64),
    new THREE.MeshStandardMaterial({ color: 0xdce8f0, metalness: 0.92, roughness: 0.06 })
  );
  vanityGlass.rotation.y = Math.PI / 2;
  vanityGlass.position.set(bathWestIn + 0.032, 1.48, -15.25);
  // Chrome rain showerhead & arm.
  const showerArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 10), steelMat);
  showerArm.rotation.x = Math.PI / 2;
  showerArm.position.set(-1.15, 2.08 + fy, -16.52);
  const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.025, 16), steelMat);
  showerHead.position.set(-1.15, 2.05 + fy, -16.38);
  // Folded towel rack on the bathroom west wall.
  const towelBar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.44, 10), steelMat);
  towelBar.rotation.x = Math.PI / 2;
  towelBar.position.set(bathWestIn + 0.055, 1.12, -14.78);
  const towel = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.36, 0.34), new THREE.MeshStandardMaterial({ color: 0x5c949e, roughness: 0.92 }));
  towel.position.set(bathWestIn + 0.055, 0.96, -14.78);
  group.add(vanityBack, vanityGlass, showerArm, showerHead, towelBar, towel);

  // Interactive bathroom shower for a quick Clean + Energy refresh at home.
  const showerObject = new THREE.Group();
  showerObject.name = 'house-shower-interact';
  showerObject.position.set(-1.15, fy + 1.25, -16.05);
  showerObject.userData.getPrompt = (mobile) => (mobile ? 'Tap to ' : 'Press E to ') + 'take a quick shower';
  showerObject.userData.interact = (ctx) => {
    ctx?.needs?.add?.('clean', 35);
    ctx?.needs?.add?.('energy', 10);
    ctx?.needs?.add?.('mood', 8);
    ctx?.toast?.('Quick warm shower — feeling refreshed! (+35 Clean, +10 Energy)');
    return 'press';
  };
  group.add(showerObject);

  // -------------------------------------------------------------------------
  // 6. Craftsman Hardwood Staircase & Fully Furnished Second-Floor Loft
  // -------------------------------------------------------------------------
  const S = STAIRWELL;
  const f2 = SECOND_FLOOR_Y;
  const ceil2 = 5.75;
  const oakMat = new THREE.MeshStandardMaterial({ color: 0x9b724b, roughness: 0.62 });
  const floor2Mat = new THREE.MeshStandardMaterial({ color: 0xb8936a, roughness: 0.60 });
  applyPbrSurface(oakMat, 'wood_floor', { repeat: [2, 2], anisotropy: 16, tint: 0xc9a57e });
  applyPbrSurface(floor2Mat, 'wood_floor', { repeat: [5, 5], anisotropy: 16, tint: 0xd8be9e });
  const wall2Mat = new THREE.MeshStandardMaterial({ color: 0xefe9dc, roughness: 0.85, side: THREE.DoubleSide });
  const ceil2Mat = new THREE.MeshStandardMaterial({ color: 0xf7f4ed, roughness: 0.9 });
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.78 });
  const runnerMat = new THREE.MeshStandardMaterial({ color: 0x8b3a3a, roughness: 0.94 });
  const runnerTrimMat = new THREE.MeshStandardMaterial({ color: 0xe6d7bd, roughness: 0.92 });
  const plantLeafMat = new THREE.MeshStandardMaterial({ color: 0x3b6e44, roughness: 0.76 });
  const potMat = new THREE.MeshStandardMaterial({ color: 0xd7c7b2, roughness: 0.68 });
  const glass2Mat = new THREE.MeshStandardMaterial({
    color: 0xaad4ec, transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0.12, depthWrite: false, side: THREE.DoubleSide
  });

  const stairsGroup = new THREE.Group();
  stairsGroup.name = 'house-staircase';
  const stepCount = 14;
  const stairW = S.maxX - S.minX - 0.04;
  const stairMidX = (S.minX + S.maxX) / 2;
  const stairLen = S.maxZ - S.minZ;
  const stepD = stairLen / stepCount;
  const stepH = (f2 - fy) / stepCount;
  const runnerW = stairW * 0.58;
  for (let i = 0; i < stepCount; i++) {
    const riserBottomY = fy + i * stepH;
    const treadTopY = fy + (i + 1) * stepH;
    const stepZ = S.maxZ - (i + 0.5) * stepD;
    // Solid crisp white riser underneath each tread.
    const riser = new THREE.Mesh(new THREE.BoxGeometry(stairW - 0.02, stepH, 0.028), trimMat);
    riser.position.set(stairMidX, riserBottomY + stepH / 2, stepZ + stepD / 2 - 0.014);
    // Beveled oak tread with slight bullnose overhang.
    const tread = new THREE.Mesh(new THREE.BoxGeometry(stairW, 0.042, stepD + 0.045), oakMat);
    tread.position.set(stairMidX, treadTopY - 0.021, stepZ + 0.01);
    // Woven stair runner + cream border + brass stair rod in the crease.
    const runTread = new THREE.Mesh(new THREE.BoxGeometry(runnerW, 0.012, stepD + 0.02), runnerMat);
    runTread.position.set(stairMidX, treadTopY + 0.005, stepZ + 0.005);
    const runBorder = new THREE.Mesh(new THREE.BoxGeometry(runnerW + 0.045, 0.008, stepD + 0.015), runnerTrimMat);
    runBorder.position.set(stairMidX, treadTopY + 0.003, stepZ + 0.005);
    const runRiser = new THREE.Mesh(new THREE.BoxGeometry(runnerW, stepH - 0.03, 0.01), runnerMat);
    runRiser.position.set(stairMidX, riserBottomY + stepH / 2, stepZ + stepD / 2 + 0.002);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, runnerW + 0.09, 8), brassMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(stairMidX, riserBottomY + 0.018, stepZ + stepD / 2 + 0.012);
    stairsGroup.add(riser, tread, runBorder, runTread, runRiser, rod);
    // Turned white balusters along the open east edge.
    const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.90, 8), trimMat);
    bal.position.set(S.maxX - 0.045, treadTopY + 0.45, stepZ);
    stairsGroup.add(bal);
  }
  // Angled solid oak stringer beams on both sides of the staircase.
  const stairSlopeLen = Math.hypot(stairLen, f2 - fy);
  const stairAngle = Math.atan2(f2 - fy, stairLen);
  for (const sxEdge of [S.minX + 0.03, S.maxX - 0.03]) {
    const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, stairSlopeLen + 0.12), beamMat);
    stringer.position.set(sxEdge, (fy + f2) / 2 - 0.06, (S.minZ + S.maxZ) / 2);
    stringer.rotation.x = stairAngle;
    stairsGroup.add(stringer);
  }
  // Carved bottom & top newel posts with walnut caps and brass collars.
  for (const [nx, ny, nz] of [
    [S.maxX - 0.045, fy, S.maxZ + 0.02],
    [S.maxX - 0.045, f2, S.minZ - 0.02]
  ]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.04, 0.11), trimMat);
    post.position.set(nx, ny + 0.52, nz);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.025, 0.125), brassMat);
    collar.position.set(nx, ny + 1.02, nz);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.14), woodMat);
    cap.position.set(nx, ny + 1.06, nz);
    stairsGroup.add(post, collar, cap);
  }
  // Angled oak handrails on both the open east banister and the west side.
  const railEast = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.055, stairSlopeLen + 0.08), woodMat);
  railEast.position.set(S.maxX - 0.045, (fy + f2) / 2 + 0.90, (S.minZ + S.maxZ) / 2);
  railEast.rotation.x = stairAngle;
  const railWest = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.045, stairSlopeLen), woodMat);
  railWest.position.set(S.minX + 0.05, (fy + f2) / 2 + 0.88, (S.minZ + S.maxZ) / 2);
  railWest.rotation.x = stairAngle;
  stairsGroup.add(railEast, railWest);
  group.add(stairsGroup);

  // Second-floor loft structure (0.05m hardwood slab at y = f2 - 0.025 so its bottom face
  // sits at y = 3.03, cleanly 3 cm above the ground-floor ceiling at y = 3.00 -> zero z-fighting!).
  const loft = new THREE.Group();
  loft.name = 'house-second-floor-loft';
  const FLOOR2_THICKNESS = 0.05;
  const addFloor2 = (x0, x1, z0, z1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, FLOOR2_THICKNESS, z1 - z0), floor2Mat);
    m.position.set((x0 + x1) / 2, f2 - FLOOR2_THICKNESS / 2, (z0 + z1) / 2);
    loft.add(m);
  };
  // Front-loft slab + 4 rear-loft slabs framing the stairwell cutout.
  addFloor2(K.west, K.frontRoomEast, K.notchWall, K.front);
  addFloor2(K.west, S.minX, K.back, K.notchWall);
  addFloor2(S.maxX, K.east, K.back, K.notchWall);
  addFloor2(S.minX, S.maxX, K.back, S.minZ);
  addFloor2(S.minX, S.maxX, S.maxZ, K.notchWall);

  // Upstairs safety railings around the open stairwell (east side + south side + west side).
  const addGuardRail = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const midX = (x0 + x1) / 2;
    const midZ = (z0 + z1) / 2;
    const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(horiz ? len : 0.068, 0.058, horiz ? 0.068 : len),
      woodMat
    );
    topBar.position.set(midX, f2 + 0.92, midZ);
    const shoeRail = new THREE.Mesh(
      new THREE.BoxGeometry(horiz ? len : 0.05, 0.03, horiz ? 0.05 : len),
      trimMat
    );
    shoeRail.position.set(midX, f2 + 0.015, midZ);
    loft.add(topBar, shoeRail);
    const posts = Math.max(2, Math.round(len / 0.36));
    for (let i = 0; i <= posts; i++) {
      const u = i / posts;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.90, 8), trimMat);
      p.position.set(x0 + (x1 - x0) * u, f2 + 0.46, z0 + (z1 - z0) * u);
      loft.add(p);
    }
  };
  addGuardRail(S.maxX, S.minZ, S.maxX, S.maxZ); // east stairwell edge
  addGuardRail(S.minX, S.maxZ, S.maxX, S.maxZ); // south stairwell edge
  addGuardRail(S.minX, S.minZ, S.minX, S.maxZ); // west stairwell edge

  // Second-floor perimeter walls, baseboards & crown moulding.
  const h2 = ceil2 - f2;
  const midY2 = f2 + h2 / 2;
  const addWall2 = (w, d, x, z) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h2, d), wall2Mat);
    wall.position.set(x, midY2, z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.015, 0.11, d + 0.015), trimMat);
    base.position.set(x, f2 + 0.055, z);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.08, d + 0.02), trimMat);
    crown.position.set(x, ceil2 - 0.04, z);
    loft.add(wall, base, crown);
  };
  addWall2(0.04, K.front - K.back, K.west + 0.02, (K.front + K.back) / 2);
  addWall2(K.east - K.west, 0.04, (K.west + K.east) / 2, K.back + 0.02);
  addWall2(0.04, K.notchWall - K.back, K.east - 0.02, (K.notchWall + K.back) / 2);
  addWall2(K.east - K.frontRoomEast, 0.04, (K.frontRoomEast + K.east) / 2, K.notchWall - 0.02);
  addWall2(0.04, K.front - K.notchWall, K.frontRoomEast - 0.02, (K.front + K.notchWall) / 2);
  // Front lookout wall with a wide framed 2nd-story window + sage curtains overlooking Maple Lane!
  addWall2(1.45, 0.04, K.west + 0.74, K.front - 0.02);
  addWall2(1.55, 0.04, K.frontRoomEast - 0.78, K.front - 0.02);
  const win2Frame = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.85, 0.04), wall2Mat);
  win2Frame.position.set(-1.8, f2 + 0.425, K.front - 0.02);
  const win2Top = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.55, 0.04), wall2Mat);
  win2Top.position.set(-1.8, ceil2 - 0.275, K.front - 0.02);
  const win2Glass = new THREE.Mesh(new THREE.PlaneGeometry(3.92, 1.32), glass2Mat);
  win2Glass.position.set(-1.8, f2 + 1.50, K.front - 0.02);
  const win2Sill = new THREE.Mesh(new THREE.BoxGeometry(4.10, 0.055, 0.20), woodMat);
  win2Sill.position.set(-1.8, f2 + 0.85, K.front - 0.09);
  const win2Rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 4.35, 10), brassMat);
  win2Rod.rotation.z = Math.PI / 2;
  win2Rod.position.set(-1.8, ceil2 - 0.42, K.front - 0.11);
  for (const cx of [-3.72, 0.12]) {
    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.85, 0.04), curtainMat);
    drape.position.set(cx, f2 + 1.32, K.front - 0.10);
    loft.add(drape);
  }
  loft.add(win2Frame, win2Top, win2Glass, win2Sill, win2Rod);

  // Second-floor ceiling (FrontSide facing down), exposed timber beams & 3 warm brass pendant lights.
  const c2Front = new THREE.Mesh(new THREE.PlaneGeometry(K.frontRoomEast - K.west, K.front - K.notchWall), ceil2Mat);
  c2Front.rotation.x = Math.PI / 2;
  c2Front.position.set((K.west + K.frontRoomEast) / 2, ceil2, (K.front + K.notchWall) / 2);
  const c2Rear = new THREE.Mesh(new THREE.PlaneGeometry(K.east - K.west, K.notchWall - K.back), ceil2Mat);
  c2Rear.rotation.x = Math.PI / 2;
  c2Rear.position.set((K.west + K.east) / 2, ceil2, (K.notchWall + K.back) / 2);
  loft.add(c2Front, c2Rear);
  for (const bz of [-8.2, -12.0, -14.8]) {
    const isFront = bz > K.notchWall;
    const x0 = K.west + 0.05;
    const x1 = (isFront ? K.frontRoomEast : K.east) - 0.05;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.14, 0.16), beamMat);
    beam.position.set((x0 + x1) / 2, ceil2 - 0.07, bz);
    loft.add(beam);
  }
  for (const [lx, lz] of [[-1.8, -8.2], [-2.8, -13.6], [2.8, -13.6]]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), brassMat);
    stem.position.set(lx, ceil2 - 0.12, lz);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.23, 0.17, 16),
      new THREE.MeshStandardMaterial({ color: 0xf7ead0, emissive: 0xffd599, emissiveIntensity: 0.85, roughness: 0.5 })
    );
    shade.position.set(lx, ceil2 - 0.30, lz);
    loft.add(stem, shade);
    if (lightPool) {
      lightPool.addPoint({ x: lx, y: ceil2 - 0.48, z: lz, color: 0xffebd0, intensity: 11, distance: 8.5, decay: 2 });
    }
  }

  // Helper for potted indoor plants in ceramic planters.
  const addPottedPlant = (px, pz, scale = 1) => {
    const p = new THREE.Group();
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * scale, 0.13 * scale, 0.30 * scale, 12), potMat);
    pot.position.y = 0.15 * scale;
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.155 * scale, 0.155 * scale, 0.03 * scale, 10), beamMat);
    soil.position.y = 0.29 * scale;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * scale, 0.025 * scale, 0.55 * scale, 8), beamMat);
    stem.position.y = 0.52 * scale;
    p.add(pot, soil, stem);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 10, 8), plantLeafMat);
      leaf.scale.set(1.25, 0.45, 0.85);
      leaf.position.set(Math.cos(a) * 0.14 * scale, (0.68 + (i % 2) * 0.16) * scale, Math.sin(a) * 0.14 * scale);
      leaf.rotation.set(0.3, a, 0.2);
      p.add(leaf);
    }
    p.position.set(px, f2, pz);
    loft.add(p);
  };

  // Helper for framed wall art paintings.
  const addFramedArt = (x, y, z, w, h, rotY, canvasHex) => {
    const frame = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.035), woodMat);
    const matBoard = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.038), trimMat);
    const canvas = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.06, h - 0.06, 0.042),
      new THREE.MeshStandardMaterial({ color: canvasHex, roughness: 0.75 })
    );
    frame.add(outer, matBoard, canvas);
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    loft.add(frame);
  };

  // Zone A: Front Window Reading & Lookout Lounge (bench + pillows, bordered rug, detailed coffee table, armchair + floor lamp).
  const benchBase = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.42, 0.62), woodMat);
  benchBase.position.set(-1.8, f2 + 0.21, K.front - 0.36);
  const benchPad = new THREE.Mesh(new THREE.BoxGeometry(2.70, 0.09, 0.56), new THREE.MeshStandardMaterial({ color: 0x6f8b74, roughness: 0.92 }));
  benchPad.position.set(-1.8, f2 + 0.465, K.front - 0.36);
  for (const [px, col] of [[-2.85, 0xd8b48a], [-1.8, 0xe8dfd0], [-0.75, 0xc27b58]]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.30, 0.16), new THREE.MeshStandardMaterial({ color: col, roughness: 0.92 }));
    cushion.position.set(px, f2 + 0.64, K.front - 0.20);
    cushion.rotation.x = -0.18;
    loft.add(cushion);
  }
  const loftRugBorder = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.014, 2.2), runnerTrimMat);
  loftRugBorder.position.set(-1.8, f2 + 0.008, -8.15);
  const loftRug = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.018, 1.92), new THREE.MeshStandardMaterial({ color: 0xc27b58, roughness: 0.95 }));
  loftRug.position.set(-1.8, f2 + 0.012, -8.15);
  const coffeeTop = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.055, 0.68), oakMat);
  coffeeTop.position.set(-1.8, f2 + 0.42, -8.15);
  const coffeeShelf = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.03, 0.56), oakMat);
  coffeeShelf.position.set(-1.8, f2 + 0.16, -8.15);
  for (const [lx, lz] of [[-0.54, -0.26], [0.54, -0.26], [-0.54, 0.26], [0.54, 0.26]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.40, 0.05), beamMat);
    leg.position.set(-1.8 + lx, f2 + 0.20, -8.15 + lz);
    loft.add(leg);
  }
  const book = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.038, 0.19), new THREE.MeshStandardMaterial({ color: 0x3b607a, roughness: 0.8 }));
  book.position.set(-2.05, f2 + 0.465, -8.12);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.095, 12), new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.4 }));
  mug.position.set(-1.55, f2 + 0.495, -8.18);
  const loftCandle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0xf7e7c8, emissive: 0xffb84d, emissiveIntensity: 0.5, roughness: 0.5 }));
  loftCandle.position.set(-1.76, f2 + 0.488, -8.02);
  // Cozy lounge armchair + ottoman facing the window nook.
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x4b6374, roughness: 0.90 });
  const armChair = new THREE.Group();
  const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.80), chairMat);
  cSeat.position.y = 0.34;
  const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.62, 0.18), chairMat);
  cBack.position.set(0, 0.66, -0.32);
  for (const ax of [-0.36, 0.36]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.32, 0.78), chairMat);
    arm.position.set(ax, 0.50, 0);
    armChair.add(arm);
  }
  for (const [lx, lz] of [[-0.34, -0.32], [0.34, -0.32], [-0.34, 0.32], [0.34, 0.32]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.24, 8), woodMat);
    leg.position.set(lx, 0.12, lz);
    armChair.add(leg);
  }
  armChair.position.set(-3.45, f2, -8.65);
  armChair.rotation.y = 0.52;
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 1.58, 10), brassMat);
  lampPole.position.set(-4.15, f2 + 0.79, K.front - 0.55);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 14), brassMat);
  lampBase.position.set(-4.15, f2 + 0.02, K.front - 0.55);
  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.23, 0.27, 16),
    new THREE.MeshStandardMaterial({ color: 0xf9eed7, emissive: 0xffd288, emissiveIntensity: 0.78, roughness: 0.6 })
  );
  lampShade.position.set(-4.15, f2 + 1.58, K.front - 0.55);
  loft.add(benchBase, benchPad, loftRugBorder, loftRug, coffeeTop, coffeeShelf, book, mug, loftCandle, armChair, lampPole, lampBase, lampShade);

  // Zone B: West Guest Lounge & Cozy Daybed (headboard, quilt, pillows, nightstand + warm lamp, rug & wall art).
  const bedRug = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.016, 2.7), new THREE.MeshStandardMaterial({ color: 0x7b8c7e, roughness: 0.95 }));
  bedRug.position.set(K.west + 1.45, f2 + 0.008, -13.6);
  const daybedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.22, 2.16), woodMat);
  daybedFrame.position.set(K.west + 0.62, f2 + 0.16, -13.6);
  const daybedMattress = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.22, 2.04), new THREE.MeshStandardMaterial({ color: 0xebe3d5, roughness: 0.92 }));
  daybedMattress.position.set(K.west + 0.62, f2 + 0.36, -13.6);
  const quilt = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.09, 1.38), new THREE.MeshStandardMaterial({ color: 0x4b6376, roughness: 0.90 }));
  quilt.position.set(K.west + 0.62, f2 + 0.46, -13.28);
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.05, 2.18), beamMat);
  headboard.position.set(K.west + 0.08, f2 + 0.525, -13.6);
  for (const pz of [-14.28, -13.6, -12.92]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.44), new THREE.MeshStandardMaterial({ color: 0xe6d6bc, roughness: 0.92 }));
    pillow.position.set(K.west + 0.30, f2 + 0.58, pz);
    pillow.rotation.z = -0.22;
    loft.add(pillow);
  }
  const loftNightstand = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.48), oakMat);
  loftNightstand.position.set(K.west + 0.34, f2 + 0.28, -15.05);
  const nsLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.16, 12), brassMat);
  nsLampBase.position.set(K.west + 0.34, f2 + 0.64, -15.05);
  const nsLampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.14, 0.18, 14),
    new THREE.MeshStandardMaterial({ color: 0xf9eed7, emissive: 0xffd288, emissiveIntensity: 0.8, roughness: 0.55 })
  );
  nsLampShade.position.set(K.west + 0.34, f2 + 0.80, -15.05);
  loft.add(bedRug, daybedFrame, daybedMattress, quilt, headboard, loftNightstand, nsLampBase, nsLampShade);
  addFramedArt(K.west + 0.06, f2 + 1.62, -13.6, 1.15, 0.72, Math.PI / 2, 0x5c7f6b);

  // Zone C: East Study, Stocked Library & Vinyl/Trophy Studio.
  // Stocked walnut bookcase with 4 rows of colorful 3D hardcover books!
  const bookcase = new THREE.Group();
  const bcBack = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.05, 1.45), beamMat);
  bcBack.position.set(0.18, 1.025, 0);
  for (const szSide of [-0.71, 0.71]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.38, 2.05, 0.04), woodMat);
    side.position.set(0, 1.025, szSide);
    bookcase.add(side);
  }
  const bookPalette = [0x8b3a3a, 0x3b607a, 0x4d7355, 0xc28a3a, 0x5d4b75, 0x9b5a3c, 0x3a4a5c];
  for (let s = 0; s < 5; s++) {
    const sy = 0.06 + s * 0.48;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.035, 1.44), woodMat);
    shelf.position.set(0, sy, 0);
    bookcase.add(shelf);
    if (s < 4) {
      for (let b = 0; b < 11; b++) {
        const bh = 0.24 + ((b * 7 + s * 3) % 5) * 0.025;
        const bk = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, bh, 0.085),
          new THREE.MeshStandardMaterial({ color: bookPalette[(b + s * 2) % bookPalette.length], roughness: 0.78 })
        );
        bk.position.set(-0.02, sy + 0.018 + bh / 2, -0.58 + b * 0.115);
        bookcase.add(bk);
      }
    }
  }
  bookcase.position.set(K.east - 0.24, f2, -15.35);
  loft.add(bookcase);

  // Craftsman Study / Home Office Desk along the north back wall (east of stairwell).
  const studyDesk = new THREE.Group();
  const dTop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.055, 0.72), oakMat);
  dTop.position.y = 0.76;
  const dDrawers = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.64), woodMat);
  dDrawers.position.set(0.52, 0.36, 0);
  const dLegL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.64), beamMat);
  dLegL.position.set(-0.70, 0.37, 0);
  const monitorStand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.14), steelMat);
  monitorStand.position.set(-0.08, 0.84, -0.16);
  const monitorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.40, 0.035), new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.45 }));
  monitorFrame.position.set(-0.08, 1.08, -0.16);
  const monitorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x2c4b6e, emissive: 0x4b7cb0, emissiveIntensity: 0.55, roughness: 0.2 })
  );
  monitorGlow.position.set(-0.08, 1.08, -0.14);
  const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.018, 0.14), new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.6 }));
  keyboard.position.set(-0.08, 0.80, 0.10);
  const dLamp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.10, 0.10, 12),
    new THREE.MeshStandardMaterial({ color: 0x2c6b48, emissive: 0x4da870, emissiveIntensity: 0.55, roughness: 0.35 })
  );
  dLamp.position.set(0.50, 1.04, -0.14);
  const dLampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.28, 8), brassMat);
  dLampArm.position.set(0.50, 0.90, -0.14);
  // Upholstered desk chair tucked in front of the desk.
  const dChairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.46), chairMat);
  dChairSeat.position.set(-0.08, 0.48, 0.62);
  const dChairBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.08), chairMat);
  dChairBack.position.set(-0.08, 0.74, 0.83);
  const dChairPed = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.46, 10), steelMat);
  dChairPed.position.set(-0.08, 0.23, 0.62);
  studyDesk.add(dTop, dDrawers, dLegL, monitorStand, monitorFrame, monitorGlow, keyboard, dLamp, dLampArm, dChairSeat, dChairBack, dChairPed);
  studyDesk.position.set(2.35, f2, K.back + 0.45);
  loft.add(studyDesk);

  // Trophy & Vinyl Credenza along the east wall with turntable, speakers, trophy cup & globe.
  const credenza = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.78, 2.05), oakMat);
  credenza.position.set(K.east - 0.30, f2 + 0.39, -12.6);
  const turntableBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.46), beamMat);
  turntableBase.position.set(K.east - 0.30, f2 + 0.815, -12.6);
  const vinylDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 20), new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.28, metalness: 0.3 }));
  vinylDisc.position.set(K.east - 0.30, f2 + 0.858, -12.6);
  const vinylLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 12), runnerMat);
  vinylLabel.position.set(K.east - 0.30, f2 + 0.860, -12.6);
  for (const spZ of [-13.28, -11.92]) {
    const spk = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.22), beamMat);
    spk.position.set(K.east - 0.30, f2 + 0.94, spZ);
    const woofer = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.02, 14), new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.6 }));
    woofer.rotation.z = Math.PI / 2;
    woofer.position.set(K.east - 0.425, f2 + 0.90, spZ);
    loft.add(spk, woofer);
  }
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.22, 14), brassMat);
  cup.position.set(K.east - 0.30, f2 + 0.89, -12.98);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), new THREE.MeshStandardMaterial({ color: 0x4b8bb8, roughness: 0.4 }));
  globe.position.set(K.east - 0.30, f2 + 0.90, -12.22);
  loft.add(credenza, turntableBase, vinylDisc, vinylLabel, cup, globe);
  addFramedArt(K.east - 0.06, f2 + 1.65, -13.15, 0.78, 0.58, -Math.PI / 2, 0x8f6b47);
  addFramedArt(K.east - 0.06, f2 + 1.65, -12.05, 0.78, 0.58, -Math.PI / 2, 0x4b6e82);

  // Potted indoor plants in cozy loft corners.
  addPottedPlant(K.frontRoomEast - 0.42, K.front - 0.45, 1.15);
  addPottedPlant(K.east - 0.45, K.notchWall - 0.45, 1.05);
  addPottedPlant(K.west + 0.45, K.back + 0.45, 1.1);

  group.add(loft);

  // -------------------------------------------------------------------------
  // 7. Backyard Cedar Patio Deck (outside back wall, z = -17.4 .. -20.6)
  // -------------------------------------------------------------------------
  const patio = new THREE.Group();
  patio.name = 'house-backyard-patio';
  const cedarMat = new THREE.MeshStandardMaterial({ color: 0x8c5e3c, roughness: 0.84 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 3.2), cedarMat);
  deck.position.set(0, 0.07, -19.0);
  patio.add(deck);
  // 4 corner timber posts + overhead cafe string lights.
  const patioBulbs = [];
  const postCoords = [[-2.65, -17.55], [2.65, -17.55], [-2.65, -20.45], [2.65, -20.45]];
  for (const [px, pz] of postCoords) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.45, 0.11), woodMat);
    post.position.set(px, 1.25, pz);
    patio.add(post);
  }
  const bulbGeo = new THREE.SphereGeometry(0.04, 8, 6);
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    const bx = -2.4 + u * 4.8;
    const sag = Math.sin(u * Math.PI) * 0.22;
    const bMat = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffb84d, emissiveIntensity: 0.9, roughness: 0.3 });
    const bulb = new THREE.Mesh(bulbGeo, bMat);
    bulb.position.set(bx, 2.38 - sag, -19.0);
    patio.add(bulb);
    patioBulbs.push(bMat);
  }
  // Cozy patio lounge chair & round side table on the cedar deck.
  const pChair = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.78), new THREE.MeshStandardMaterial({ color: 0x4c6b58, roughness: 0.88 }));
  pChair.position.set(-1.35, 0.35, -19.25);
  const pBack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.14), new THREE.MeshStandardMaterial({ color: 0x4c6b58, roughness: 0.88 }));
  pBack.position.set(-1.35, 0.68, -18.90);
  const pTable = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.48, 14), woodMat);
  pTable.position.set(-0.35, 0.38, -19.25);
  patio.add(pChair, pBack, pTable);
  group.add(patio);

  let t = 0;
  function update(delta) {
    t += delta;
    emberMat.emissiveIntensity = fireLit ? 1.15 + Math.sin(t * 7.2) * 0.25 : 0;
    for (const f of flames) {
      f.mesh.visible = fireLit;
      if (fireLit) {
        const flick = 0.85 + Math.sin(t * 11 + f.phase) * 0.18 + Math.cos(t * 17 + f.phase) * 0.08;
        f.mesh.scale.set(1, flick, 1);
        f.mesh.position.y = 0.18 + (f.baseH * flick) / 2;
      }
    }
    if (fireLight) {
      fireLight.intensity = fireLit ? 9.5 + Math.sin(t * 9.5) * 1.4 : 0;
    }
  }

  // Upstairs safety guardrail colliders (enabled only when player is on the 2nd floor).
  const upstairsColliders = [
    { id: 'main-upstairs-rail-east', minX: S.maxX - 0.06, maxX: S.maxX + 0.08, minZ: S.minZ, maxZ: S.maxZ },
    { id: 'main-upstairs-rail-south', minX: S.minX, maxX: S.maxX, minZ: S.maxZ - 0.06, maxZ: S.maxZ + 0.08 },
    { id: 'main-upstairs-rail-west', minX: S.minX - 0.08, maxX: S.minX + 0.06, minZ: S.minZ, maxZ: S.maxZ }
  ];

  return {
    group,
    update,
    getFloorHeight: houseFloorHeight,
    upstairsColliders,
    interactables: [
      { id: 'house-fireplace', object: fireplaceObject, range: 2.0 },
      { id: 'house-bedroom-mirror', object: mirrorObject, range: 1.8 },
      { id: 'house-shower', object: showerObject, range: 1.8 }
    ]
  };
}
