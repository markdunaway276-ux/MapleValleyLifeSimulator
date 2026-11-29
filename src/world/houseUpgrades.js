import * as THREE from 'three';
import { KENNEY_INNER, FLOOR_Y, CEILING_Y, SECOND_FLOOR_Y, STAIRWELL, HOUSE_SCALE_XZ, HOUSE_CENTER_Z } from './interior.js';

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
  // 6. Walkable 3D Hardwood Staircase & Full Second-Floor Loft
  // -------------------------------------------------------------------------
  const S = STAIRWELL;
  const f2 = SECOND_FLOOR_Y;
  const ceil2 = 5.75;
  const oakMat = new THREE.MeshStandardMaterial({ color: 0x8a623f, roughness: 0.68 });
  const floor2Mat = new THREE.MeshStandardMaterial({ color: 0x9c744d, roughness: 0.65 });
  const wall2Mat = new THREE.MeshStandardMaterial({ color: 0xefe9dc, roughness: 0.85, side: THREE.DoubleSide });
  const ceil2Mat = new THREE.MeshStandardMaterial({ color: 0xf7f4ed, roughness: 0.9, side: THREE.DoubleSide });
  const glass2Mat = new THREE.MeshStandardMaterial({
    color: 0xaad4ec, transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0.12, depthWrite: false, side: THREE.DoubleSide
  });

  const stairsGroup = new THREE.Group();
  stairsGroup.name = 'house-staircase';
  const stepCount = 14;
  const stairW = S.maxX - S.minX - 0.06;
  const stairMidX = (S.minX + S.maxX) / 2;
  const stairLen = S.maxZ - S.minZ;
  const stepD = stairLen / stepCount;
  const stepH = (f2 - fy) / stepCount;
  for (let i = 0; i < stepCount; i++) {
    const stepY = fy + (i + 0.5) * stepH;
    const stepZ = S.maxZ - (i + 0.5) * stepD;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(stairW, stepH, stepD + 0.03), oakMat);
    tread.position.set(stairMidX, stepY, stepZ);
    stairsGroup.add(tread);
    if (i % 2 === 0) {
      const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.88, 8), trimMat);
      bal.position.set(S.maxX - 0.05, stepY + 0.44, stepZ);
      stairsGroup.add(bal);
    }
  }
  // Angled oak handrail along the east side of the stairs.
  const railLen = Math.hypot(stairLen, f2 - fy);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, railLen), woodMat);
  rail.position.set(S.maxX - 0.05, (fy + f2) / 2 + 0.88, (S.minZ + S.maxZ) / 2);
  rail.rotation.x = Math.atan2(f2 - fy, stairLen);
  stairsGroup.add(rail);
  group.add(stairsGroup);

  // Second-floor loft structure (hardwood floor split around STAIRWELL, walls, windows, ceiling).
  const loft = new THREE.Group();
  loft.name = 'house-second-floor-loft';
  const addFloor2 = (x0, x1, z0, z1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.08, z1 - z0), floor2Mat);
    m.position.set((x0 + x1) / 2, f2 - 0.04, (z0 + z1) / 2);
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
      new THREE.BoxGeometry(horiz ? len : 0.06, 0.06, horiz ? 0.06 : len),
      woodMat
    );
    topBar.position.set(midX, f2 + 0.92, midZ);
    loft.add(topBar);
    const posts = Math.max(2, Math.round(len / 0.45));
    for (let i = 0; i <= posts; i++) {
      const u = i / posts;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.92, 8), trimMat);
      p.position.set(x0 + (x1 - x0) * u, f2 + 0.46, z0 + (z1 - z0) * u);
      loft.add(p);
    }
  };
  addGuardRail(S.maxX, S.minZ, S.maxX, S.maxZ); // east stairwell edge
  addGuardRail(S.minX, S.maxZ, S.maxX, S.maxZ); // south stairwell edge
  addGuardRail(S.minX, S.minZ, S.minX, S.maxZ); // west stairwell edge

  // Second-floor perimeter walls & ceiling.
  const h2 = ceil2 - f2;
  const midY2 = f2 + h2 / 2;
  const addWall2 = (w, d, x, z) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h2, d), wall2Mat);
    wall.position.set(x, midY2, z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, 0.11, d + 0.01), trimMat);
    base.position.set(x, f2 + 0.055, z);
    loft.add(wall, base);
  };
  addWall2(0.04, K.front - K.back, K.west + 0.02, (K.front + K.back) / 2);
  addWall2(K.east - K.west, 0.04, (K.west + K.east) / 2, K.back + 0.02);
  addWall2(0.04, K.notchWall - K.back, K.east - 0.02, (K.notchWall + K.back) / 2);
  addWall2(K.east - K.frontRoomEast, 0.04, (K.frontRoomEast + K.east) / 2, K.notchWall - 0.02);
  addWall2(0.04, K.front - K.notchWall, K.frontRoomEast - 0.02, (K.front + K.notchWall) / 2);
  // Front lookout wall with a wide framed 2nd-story window overlooking Maple Lane!
  addWall2(1.45, 0.04, K.west + 0.74, K.front - 0.02);
  addWall2(1.55, 0.04, K.frontRoomEast - 0.78, K.front - 0.02);
  const win2Frame = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.85, 0.04), wall2Mat);
  win2Frame.position.set(-1.8, f2 + 0.425, K.front - 0.02);
  const win2Top = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.55, 0.04), wall2Mat);
  win2Top.position.set(-1.8, ceil2 - 0.275, K.front - 0.02);
  const win2Glass = new THREE.Mesh(new THREE.PlaneGeometry(3.92, 1.32), glass2Mat);
  win2Glass.position.set(-1.8, f2 + 1.50, K.front - 0.02);
  const win2Sill = new THREE.Mesh(new THREE.BoxGeometry(4.06, 0.05, 0.18), woodMat);
  win2Sill.position.set(-1.8, f2 + 0.85, K.front - 0.08);
  loft.add(win2Frame, win2Top, win2Glass, win2Sill);

  // Second-floor ceiling & 2 warm pendant lights.
  const c2Front = new THREE.Mesh(new THREE.PlaneGeometry(K.frontRoomEast - K.west, K.front - K.notchWall), ceil2Mat);
  c2Front.rotation.x = Math.PI / 2;
  c2Front.position.set((K.west + K.frontRoomEast) / 2, ceil2, (K.front + K.notchWall) / 2);
  const c2Rear = new THREE.Mesh(new THREE.PlaneGeometry(K.east - K.west, K.notchWall - K.back), ceil2Mat);
  c2Rear.rotation.x = Math.PI / 2;
  c2Rear.position.set((K.west + K.east) / 2, ceil2, (K.notchWall + K.back) / 2);
  loft.add(c2Front, c2Rear);
  for (const [lx, lz] of [[-1.8, -8.0], [2.8, -13.2]]) {
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 0.16, 16),
      new THREE.MeshStandardMaterial({ color: 0xf7ead0, emissive: 0xffd599, emissiveIntensity: 0.85, roughness: 0.5 })
    );
    shade.position.set(lx, ceil2 - 0.28, lz);
    loft.add(shade);
    if (lightPool) {
      lightPool.addPoint({ x: lx, y: ceil2 - 0.45, z: lz, color: 0xffebd0, intensity: 11, distance: 8.5, decay: 2 });
    }
  }

  // Front Window Reading & Lookout Nook (bench, area rug, coffee table with book & mug, floor lamp).
  const benchBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.42, 0.58), woodMat);
  benchBase.position.set(-1.8, f2 + 0.21, K.front - 0.36);
  const benchPad = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.08, 0.52), new THREE.MeshStandardMaterial({ color: 0x6f8b74, roughness: 0.92 }));
  benchPad.position.set(-1.8, f2 + 0.46, K.front - 0.36);
  const loftRug = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.018, 2.0), new THREE.MeshStandardMaterial({ color: 0xc27b58, roughness: 0.95 }));
  loftRug.position.set(-1.8, f2 + 0.01, -7.85);
  const coffeeTbl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 0.62), oakMat);
  coffeeTbl.position.set(-1.8, f2 + 0.21, -7.85);
  const book = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.18), new THREE.MeshStandardMaterial({ color: 0x3b607a, roughness: 0.8 }));
  book.position.set(-1.95, f2 + 0.44, -7.82);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.095, 12), new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.4 }));
  mug.position.set(-1.55, f2 + 0.47, -7.88);
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.55, 10), brassMat);
  lampPole.position.set(-3.8, f2 + 0.775, K.front - 0.55);
  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 0.26, 16),
    new THREE.MeshStandardMaterial({ color: 0xf9eed7, emissive: 0xffd288, emissiveIntensity: 0.75, roughness: 0.6 })
  );
  lampShade.position.set(-3.8, f2 + 1.56, K.front - 0.55);
  loft.add(benchBase, benchPad, loftRug, coffeeTbl, book, mug, lampPole, lampShade);

  // Upstairs Hobby & Trophy Loft (east wall: walnut bookcase + Trophy Credenza + armchair).
  const bookcase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.95, 1.25), woodMat);
  bookcase.position.set(K.east - 0.24, f2 + 0.975, -15.4);
  const credenza = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.78, 1.85), oakMat);
  credenza.position.set(K.east - 0.30, f2 + 0.39, -12.6);
  // Keepsake trophy cup & framed photo on the credenza.
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.22, 14), brassMat);
  cup.position.set(K.east - 0.30, f2 + 0.89, -12.85);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), new THREE.MeshStandardMaterial({ color: 0x4b8bb8, roughness: 0.4 }));
  globe.position.set(K.east - 0.30, f2 + 0.90, -12.25);
  // West-loft cozy daybed with pillows.
  const daybed = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.44, 2.05), new THREE.MeshStandardMaterial({ color: 0x5c6f7e, roughness: 0.88 }));
  daybed.position.set(K.west + 0.56, f2 + 0.22, -13.6);
  for (const pz of [-14.25, -12.95]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.42), new THREE.MeshStandardMaterial({ color: 0xe6d6bc, roughness: 0.92 }));
    pillow.position.set(K.west + 0.30, f2 + 0.54, pz);
    loft.add(pillow);
  }
  loft.add(bookcase, credenza, cup, globe, daybed);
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
