import { createRoadTrip } from './roadTrip.js';
import { createCinematicOpening } from './cinematicOpening.js';
import * as THREE from 'three';
import { STREET } from '../world/street.js';
import { createNpc } from '../world/npc.js';
import { STORY_NPCS } from '../data/npcs.js';
import { toggleDoor } from '../systems/doors.js';
import { DESK_CENTER } from '../world/interior.js';
import { placeGltfProp } from '../world/modelProps.js';

/**
 * Day One: the move-in story for a new game, then a short tutorial.
 *
 * The Route 9 cinematic ends in the driver seat, across from Rita and your new house.
 *
 * Stages (saved): realtor (front door locked until Rita hands you the keys)
 * -> unload (carry BOXES boxes from the trunk into the living room)
 * -> unpack (open each box) -> phone (Rita's welcome text) -> market -> day -> done.
 * Sam and June greet you as the new neighbour the first time you talk to them.
 * Saves from before the story (no dayOne, or the old 'walk' stage) skip it.
 */

const STAGES = ['realtor', 'unload', 'unpack', 'phone', 'market', 'day', 'done'];
const BOXES = 3;
const UNPACK_SECONDS = 2.4;
/** Box pile in the living room: along the front wall, west of the door, clear of the sofa & coffee table. */
const PILE = { x: -2.45, z: -6.50 };
/** Three distinct room drop spots for the Day 1 moving boxes (all clear of furniture colliders & seats). */
export const DAY_ONE_BOX_SPOTS = [
  { x: PILE.x, z: PILE.z, rotY: 0.05, label: 'living room', prompt: 'in the living room' },
  { x: 0.95, z: -10.75, rotY: -0.18, label: 'office desk', prompt: 'by the office desk' },
  { x: 3.35, z: -14.80, rotY: 0.14, label: 'kitchen', prompt: 'in the kitchen' }
];
const RITA_TEXT = 'Hope the unpacking went OK! Sam and June down the street are friendly, and Vince at the Market ' +
  'has everything for a first dinner. Dottie at the Laundromat is looking for help too. Welcome to Maple Lane! - Rita';
const TENANT_NOTE = "If you're reading this, you got the place cheap. Don't trust how quiet Maple Lane looks — " +
  'talk to Walt down by the Trailer Park if you want to know why I cleared out in a hurry. — Kyle';

function readSaved(saved) {
  if (saved && typeof saved === 'object') return saved;
  if (typeof saved === 'string') return { stage: saved === 'walk' ? 'phone' : saved };
  return null;
}

function makeBoxMesh(seed = 0) {
  const g = new THREE.Group();
  const cardColor = [0xb98d5b, 0xa8804f, 0xc29a68][seed % 3];
  const card = new THREE.MeshStandardMaterial({ color: cardColor, roughness: 0.9 });
  const flapMat = new THREE.MeshStandardMaterial({ color: cardColor, roughness: 0.92 });
  const tape = new THREE.MeshStandardMaterial({ color: 0xd9c9a3, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.42), card);
  body.position.y = 0.18;
  body.castShadow = body.receiveShadow = true;

  // Two hinged top flaps so unpacking visibly opens the box in 3D.
  const leftFlap = new THREE.Group();
  leftFlap.position.set(-0.25, 0.365, 0);
  const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.248, 0.014, 0.416), flapMat);
  leftLeaf.position.set(0.124, 0, 0);
  leftLeaf.castShadow = leftLeaf.receiveShadow = true;
  leftFlap.add(leftLeaf);

  const rightFlap = new THREE.Group();
  rightFlap.position.set(0.25, 0.365, 0);
  const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.248, 0.014, 0.416), flapMat);
  rightLeaf.position.set(-0.124, 0, 0);
  rightLeaf.castShadow = rightLeaf.receiveShadow = true;
  rightFlap.add(rightLeaf);

  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.005, 0.425), tape);
  strip.position.y = 0.376;
  g.add(body, leftFlap, rightFlap, strip);
  g.userData.flaps = { left: leftFlap, right: rightFlap, strip };
  return g;
}

export function createDayOne(g, saveData, beginPlay) {
  const { camera, isMobile, player, scene } = g;
  const fresh = Object.keys(saveData).length === 0;
  const saved = readSaved(saveData.dayOne);
  let stage = fresh ? 'realtor' : (saved && STAGES.includes(saved.stage) ? saved.stage : 'done');
  let pile = Math.max(0, Math.min(BOXES, saved?.pile | 0));
  let unpacked = Math.max(0, Math.min(BOXES - pile, saved?.unpacked | 0));
  if (stage === 'realtor') { pile = 0; unpacked = 0; }
  // A box in your hands when the game was saved goes back in the trunk.
  let trunk = BOXES - pile - unpacked;
  const greeted = new Set(Array.isArray(saved?.greeted) ? saved.greeted : []);
  const seenIntros = new Set(Array.isArray(saved?.seenIntros) ? saved.seenIntros : []);
  let doorUnlocked = saved?.doorUnlocked ?? (stage !== 'realtor' && stage !== 'unload');
  let arriving = false;
  let marketWaypointSet = false;
  let unpacking = null; // performance.now() when the current box was opened
  let rita = null;

  const north = STREET.roadCenterZ + STREET.roadWidth / 2 + STREET.sidewalkWidth / 2;
  const marketX = scene.userData.cornerShop.position.x;
  const market = { id: 'day-one-market', name: 'Maple Lane Market', position: () => ({ x: marketX, z: north }) };
  const carObject = () => g.car?.object ?? scene.userData.prop ?? scene.getObjectByName('parked-car');
  const rearEdge = carObject().userData.size.width / 2;
  const trunkLocal = new THREE.Vector3(-rearEdge - 0.08, 0.95, 0);
  const trunkPoint = () => carObject().localToWorld(trunkLocal.clone());
  // The car's own "enter car" point is the nearest point of its box to you, so
  // behind the car the trunk point sits just in front of that (closer wins).
  const _local = new THREE.Vector3();
  function behindCar() {
    const car = carObject();
    if (!car) return false;
    car.worldToLocal(_local.set(player.position.x, 0, player.position.z));
    return _local.x < -rearEdge + 0.25 && Math.abs(_local.z) < 1.3;
  }
  function trunkTarget() {
    const car = carObject();
    car.worldToLocal(_local.set(player.position.x, 0, player.position.z));
    _local.set(-rearEdge - 0.08, 0, THREE.MathUtils.clamp(_local.z, -0.9, 0.9) * 0.9);
    car.localToWorld(_local);
    return { x: _local.x, y: 1.6, z: _local.z };
  }

  // --- the front door: locked until Rita hands you the keys, then unlocks with a key animation ---
  function frontDoor() {
    let best = null;
    let bestD = Infinity;
    for (const d of scene.userData.doors ?? []) {
      const dist = Math.hypot(d.position.x, d.position.z + 5.5);
      if (dist < bestD) { bestD = dist; best = d; }
    }
    return bestD < 2 ? best : null;
  }
  let lockedDoor = null;
  function syncLock() {
    const door = frontDoor();
    const needsCustomInteract = stage === 'realtor' || !doorUnlocked;
    if (needsCustomInteract && door && lockedDoor !== door) {
      lockedDoor = door;
      if (stage === 'realtor' && door.userData.open) toggleDoor(door, true);
      door.userData.interact = (ctx) => {
        if (stage === 'realtor') {
          ctx?.toast?.("It's locked. Rita has your keys.");
          g.sfx?.play?.('click');
          return false;
        }
        if (!doorUnlocked) {
          doorUnlocked = true;
          ctx?.toast?.('Unlocked the front door.');
          g.sfx?.play?.('pickup');
          toggleDoor(door);
          delete door.userData.interact;
          lockedDoor = null;
          g.save();
          return 'unlockDoor';
        }
        return toggleDoor(door);
      };
    } else if (!needsCustomInteract && lockedDoor) {
      delete lockedDoor.userData.interact;
      lockedDoor = null;
    }
  }

  // --- Rita ------------------------------------------------------------------
  const RITA_SIDE_SPOT = { x: -2.65, z: -4.15, yaw: 0.55 };
  function spawnRita() {
    if (rita) return;
    const baseDef = STORY_NPCS.find(n => n.id === 'rita');
    const ritaDef = stage === 'unload' && baseDef
      ? {
        ...baseDef,
        patrol: { ...baseDef.patrol, x0: RITA_SIDE_SPOT.x, x1: RITA_SIDE_SPOT.x, startX: RITA_SIDE_SPOT.x, z: RITA_SIDE_SPOT.z },
        stationary: { ...(baseDef.stationary || {}), yaw: RITA_SIDE_SPOT.yaw }
      }
      : baseDef;
    rita = createNpc(ritaDef, { scene, shadows: !!g.quality?.shadows });
    g.npcs.list.push(rita);
  }
  function ritaLeaves() {
    if (!rita) return;
    const i = g.npcs.list.indexOf(rita);
    if (i >= 0) g.npcs.list.splice(i, 1);
    rita.dispose();
    rita = null;
  }
  if (stage === 'realtor' || stage === 'unload') spawnRita();

  function giveKeys() {
    if (stage !== 'realtor') return false;
    g.actions?.play('takeKeys');
    g.sfx?.play?.('pickup');
    stage = 'unload';
    // Once dialogue closes, Rita walks off the front walkway to the side so the door is wide open.
    rita?.walkTo?.(RITA_SIDE_SPOT.x, RITA_SIDE_SPOT.z, { speed: 1.05, endYaw: RITA_SIDE_SPOT.yaw });
    syncLock();
    renderTask();
    g.save();
    return true;
  }

  // --- boxes: trunk, 3 distinct room locations inside the house --------------
  const BOX_SPOTS = DAY_ONE_BOX_SPOTS;
  const activeSpot = () => {
    const idx = stage === 'unload'
      ? Math.min(BOX_SPOTS.length - 1, unpacked + pile)
      : Math.min(BOX_SPOTS.length - 1, unpacked);
    return BOX_SPOTS[idx] || BOX_SPOTS[0];
  };
  const pileGroup = new THREE.Group();
  pileGroup.name = 'day-one-boxes';
  pileGroup.position.set(0, 0.02, 0);
  scene.add(pileGroup);
  const dropRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0xf4c85a, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  dropRing.name = 'day-one-drop-ring';
  dropRing.rotation.x = -Math.PI / 2;
  dropRing.position.set(BOX_SPOTS[0].x, 0.035, BOX_SPOTS[0].z);
  dropRing.visible = false;
  scene.add(dropRing);
  // --- unpacked personal items that bring the house to life ------------------
  const keepsakes = new THREE.Group();
  keepsakes.name = 'day-one-keepsakes';
  scene.add(keepsakes);

  // Box 1: real 3D wooden nightstand + potted plant + detailed retro tabletop radio & hardcover books.
  const box1Props = new THREE.Group();
  box1Props.position.set(PILE.x + 0.14, 0.0, PILE.z);
  const crateFallback = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.56, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x6f5136, roughness: 0.85 })
  );
  crateFallback.position.y = 0.28;
  box1Props.add(crateFallback);
  placeGltfProp(box1Props, 'assets/models/interior/nightstand.glb', {
    name: 'unpacked-nightstand',
    x: 0,
    y: 0,
    z: 0,
    rotY: 0,
    targetHeight: 0.56,
    shadows: true,
    hideOnLoad: crateFallback
  });
  placeGltfProp(box1Props, 'assets/models/interior/potted-plant.glb', {
    name: 'unpacked-potted-plant',
    x: -0.46,
    y: 0,
    z: 0.04,
    rotY: 0.4,
    targetHeight: 0.48,
    shadows: true
  });

  // Tabletop keepsakes resting cleanly on top of the 0.56 m nightstand:
  const tableTop = new THREE.Group();
  tableTop.position.y = 0.56;
  // Detailed retro walnut tabletop radio with woven grille, glowing amber dial, chrome knobs & antenna.
  const radioGroup = new THREE.Group();
  radioGroup.position.set(0.09, 0.0, -0.02);
  radioGroup.rotation.y = -0.14;
  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x5c3a24, roughness: 0.58, metalness: 0.06 });
  const grilleMat = new THREE.MeshStandardMaterial({ color: 0xcab897, roughness: 0.92 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.25, metalness: 0.85 });
  const radioBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.135, 0.12), walnutMat);
  radioBody.position.y = 0.068;
  const radioGrille = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.088, 0.008), grilleMat);
  radioGrille.position.set(-0.038, 0.072, 0.061);
  const dialGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.068, 0.028),
    new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffb84d, emissiveIntensity: 0.65, roughness: 0.4 })
  );
  dialGlow.position.set(0.070, 0.095, 0.062);
  const knob1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 12), chromeMat);
  knob1.rotation.x = Math.PI / 2;
  knob1.position.set(0.055, 0.048, 0.064);
  const knob2 = knob1.clone();
  knob2.position.x = 0.088;
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0032, 0.26, 6), chromeMat);
  antenna.position.set(-0.085, 0.24, -0.035);
  antenna.rotation.z = 0.18;
  radioGroup.add(radioBody, radioGrille, dialGlow, knob1, knob2, antenna);

  // Stacked hardcover books with ivory page blocks & spine bands.
  const pageMat = new THREE.MeshStandardMaterial({ color: 0xefe7d6, roughness: 0.9 });
  function makeHardcover(color, w, h, d) {
    const bg = new THREE.Group();
    const cover = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.78 }));
    const pages = new THREE.Mesh(new THREE.BoxGeometry(w - 0.012, h - 0.008, d - 0.010), pageMat);
    pages.position.x = 0.005;
    bg.add(cover, pages);
    return bg;
  }
  const book1 = makeHardcover(0x2e5240, 0.17, 0.034, 0.22);
  book1.position.set(-0.11, 0.017, 0.01);
  book1.rotation.y = 0.16;
  const book2 = makeHardcover(0x88382c, 0.15, 0.028, 0.20);
  book2.position.set(-0.10, 0.048, 0.005);
  book2.rotation.y = -0.10;
  tableTop.add(radioGroup, book1, book2);
  box1Props.add(tableTop);

  // Box 2: real 3D Laptop + detailed handled ceramic coffee mug + framed Maple Lane sunset photo on the desk.
  const box2Props = new THREE.Group();
  box2Props.position.set(DESK_CENTER.x, 0.74, DESK_CENTER.z);
  const notebookFallback = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.018, 0.20),
    new THREE.MeshStandardMaterial({ color: 0x384d62, roughness: 0.75 })
  );
  notebookFallback.position.set(-0.02, 0.009, 0.0);
  box2Props.add(notebookFallback);
  placeGltfProp(box2Props, 'assets/models/interior/laptop.glb', {
    name: 'unpacked-desk-laptop',
    x: -0.02,
    y: 0.0,
    z: 0.0,
    rotY: -Math.PI / 2,
    fitSize: [0.36, 0.26, 0.28],
    shadows: true,
    hideOnLoad: notebookFallback
  });

  // Framed Maple Lane photo with wooden bezel and warm painted landscape.
  const frameGroup = new THREE.Group();
  frameGroup.position.set(0.08, 0.082, -0.24);
  frameGroup.rotation.set(0, -0.35, -0.12);
  const frameBorder = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.16, 0.125),
    new THREE.MeshStandardMaterial({ color: 0x523622, roughness: 0.62 })
  );
  let photoTex = null;
  if (typeof document !== 'undefined') {
    const pc = document.createElement('canvas');
    pc.width = 64;
    pc.height = 80;
    const pctx = pc.getContext('2d');
    if (pctx) {
      const sky = pctx.createLinearGradient(0, 0, 0, 52);
      sky.addColorStop(0, '#4f7aa6');
      sky.addColorStop(1, '#f0b878');
      pctx.fillStyle = sky;
      pctx.fillRect(0, 0, 64, 52);
      pctx.fillStyle = '#3b5c42';
      pctx.beginPath();
      pctx.moveTo(0, 52); pctx.lineTo(22, 34); pctx.lineTo(44, 46); pctx.lineTo(64, 30); pctx.lineTo(64, 80); pctx.lineTo(0, 80);
      pctx.fill();
      photoTex = new THREE.CanvasTexture(pc);
      photoTex.needsUpdate = true;
    }
  }
  const photoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: photoTex, roughness: 0.35 });
  const photoFace = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.135), photoMat);
  photoFace.rotation.y = -Math.PI / 2;
  photoFace.position.x = -0.010;
  frameGroup.add(frameBorder, photoFace);

  // Detailed ceramic mug with curved handle and dark coffee surface.
  const mugGroup = new THREE.Group();
  mugGroup.position.set(-0.06, 0.0, 0.24);
  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xe8dfd0, roughness: 0.38 });
  const mugCup = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.037, 0.095, 16), ceramicMat);
  mugCup.position.y = 0.048;
  const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 8, 16, Math.PI), ceramicMat);
  mugHandle.rotation.z = -Math.PI / 2;
  mugHandle.position.set(0.039, 0.050, 0);
  const coffeeTop = new THREE.Mesh(
    new THREE.CircleGeometry(0.035, 14),
    new THREE.MeshStandardMaterial({ color: 0x362012, roughness: 0.2 })
  );
  coffeeTop.rotation.x = -Math.PI / 2;
  coffeeTop.position.y = 0.088;
  mugGroup.add(mugCup, mugHandle, coffeeTop);
  box2Props.add(frameGroup, mugGroup);

  // Box 3: Kyle's folded yellowed note left on the kitchen floor where Box 3 is unpacked (interactive & readable).
  const box3Props = new THREE.Group();
  box3Props.position.set(BOX_SPOTS[2].x, 0.026, BOX_SPOTS[2].z);
  let noteTex = null;
  if (typeof document !== 'undefined') {
    const nc = document.createElement('canvas');
    nc.width = 128;
    nc.height = 96;
    const nctx = nc.getContext('2d');
    if (nctx) {
      nctx.fillStyle = '#efe0b4';
      nctx.fillRect(0, 0, 128, 96);
      // Fold crease line
      nctx.strokeStyle = 'rgba(110, 86, 48, 0.35)';
      nctx.lineWidth = 2;
      nctx.beginPath();
      nctx.moveTo(0, 48);
      nctx.lineTo(128, 48);
      nctx.stroke();
      // Handwritten ink lines
      nctx.fillStyle = '#3b3328';
      for (const [y, w] of [[16, 86], [26, 100], [36, 74], [58, 94], [68, 82], [78, 42]]) {
        nctx.fillRect(14, y, w, 3);
      }
      noteTex = new THREE.CanvasTexture(nc);
      noteTex.needsUpdate = true;
    }
  }
  const notePaper = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.008, 0.14),
    new THREE.MeshStandardMaterial({
      color: 0xf4e6be,
      map: noteTex,
      roughness: 0.85,
      emissive: 0x3a2d12,
      emissiveIntensity: 0.22
    })
  );
  notePaper.name = 'day-one-kyle-note-mesh';
  notePaper.rotation.y = 0.42;
  box3Props.add(notePaper);

  let noteClosedAt = 0;
  function openKyleNoteModal() {
    if (typeof document === 'undefined') return;
    if (performance.now() - noteClosedAt < 250) return;
    if (document.pointerLockElement && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch {}
    }
    let modal = document.getElementById('kyle-note-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'kyle-note-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-label', "Kyle's Folded Note");
      modal.style.cssText = [
        'position:fixed;inset:0;z-index:85;display:none;align-items:center;justify-content:center;',
        'background:rgba(12,14,18,0.62);padding:20px;backdrop-filter:blur(3px);'
      ].join('');
      const card = document.createElement('div');
      card.style.cssText = [
        'max-width:420px;width:100%;background:#f5e9c8;color:#2b241a;border-radius:10px;',
        'padding:22px 24px;box-shadow:0 16px 42px rgba(0,0,0,0.45);border:1px solid #c9b484;',
        'font-family:Georgia,serif;line-height:1.55;'
      ].join('');
      const heading = document.createElement('h3');
      heading.textContent = 'Folded Note (Found Under the Floorboards)';
      heading.style.cssText = 'margin:0 0 12px;font-size:17px;color:#4a3922;border-bottom:1px solid rgba(74,57,34,0.22);padding-bottom:8px;';
      const body = document.createElement('p');
      body.textContent = TENANT_NOTE;
      body.style.cssText = 'margin:0 0 18px;font-size:16px;font-style:italic;';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.textContent = 'Keep Note & Close';
      closeBtn.style.cssText = [
        'display:block;width:100%;padding:10px 14px;border:none;border-radius:7px;',
        'background:#3b5848;color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer;'
      ].join('');
      const close = (e) => {
        if (e) { e.preventDefault?.(); e.stopPropagation?.(); }
        noteClosedAt = performance.now();
        modal.hidden = true;
        modal.style.display = 'none';
        window.setTimeout(triggerSamDoorKnock, 500);
      };
      closeBtn.addEventListener('click', close);
      closeBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      card.addEventListener('pointerdown', (e) => e.stopPropagation());
      modal.addEventListener('click', (e) => { if (e.target === modal) close(e); });
      window.addEventListener('keydown', (e) => {
        if (modal.style.display !== 'none' && (e.code === 'Escape' || e.code === 'KeyE')) {
          e.stopImmediatePropagation();
          close(e);
        }
      }, true);
      card.append(heading, body, closeBtn);
      modal.append(card);
      document.body.append(modal);
    }
    modal.hidden = false;
    modal.style.display = 'flex';
  }

  keepsakes.add(box1Props, box2Props, box3Props);
  function syncKeepsakes() {
    box1Props.visible = unpacked >= 1;
    box2Props.visible = unpacked >= 2;
    box3Props.visible = unpacked >= 3;
  }

  let pileSpot = null;
  function syncPile() {
    while (pileGroup.children.length > 0) pileGroup.remove(pileGroup.children[pileGroup.children.length - 1]);
    // Place remaining unpacked boxes at their assigned room spots (indices unpacked .. unpacked + pile - 1).
    for (let k = 0; k < pile; k++) {
      const idx = Math.min(BOX_SPOTS.length - 1, unpacked + k);
      const spot = BOX_SPOTS[idx];
      const box = makeBoxMesh(idx);
      box.userData.boxIndex = idx;
      box.position.set(spot.x, 0, spot.z);
      box.rotation.y = spot.rotY;
      pileGroup.add(box);
    }
    const cur = activeSpot();
    if (pileSpot) pileSpot.position.set(cur.x, 0.65, cur.z);
    dropRing.position.set(cur.x, 0.035, cur.z);
    dropRing.visible = (stage === 'unload' && carrying() === 'box') || (stage === 'unpack' && pile > 0);
    syncKeepsakes();
    const world = scene.userData.colliders;
    world?.remove?.('day-one-boxes');
  }
  syncPile();

  // --- Day 1 arrival chapter banner ("DAY 1 / MAPLE LANE") -------------------
  const chapterEl = document.createElement('div');
  chapterEl.className = 'day-one-chapter';
  chapterEl.innerHTML = '<strong>DAY 1</strong><span>MAPLE LANE</span>';
  document.body.appendChild(chapterEl);
  let chapterShown = false;
  function showChapterBanner() {
    if (chapterShown) return;
    chapterShown = true;
    chapterEl.classList.add('is-visible');
    window.setTimeout(() => chapterEl.classList.remove('is-visible'), 2600);
  }

  const cargo = carObject().userData.pickupCargo;
  if (cargo) {
    const slots = [[-1.42, 0.93, -0.27, 0.05], [-1.43, 0.93, 0.29, -0.08], [-1.99, 0.94, 0, 0.12]];
    for (const [i, [x, y, z, angle]] of slots.entries()) {
      const box = makeBoxMesh(i);
      box.position.set(x, y, z);
      box.rotation.y = angle;
      box.visible = (stage === 'realtor' || stage === 'unload') && i < trunk;
      cargo.add(box);
    }
  }

  const prompt = (verb) => (isMobile ? 'Tap to ' : 'Press E to ') + verb;
  const carrying = () => g.actions?.carrying;

  let bedOpen = false;
  let bedAnim = null;        // { from, to, start, duration }
  let tailgateOpen = false;
  let tailgateAnim = null;   // { from, to, start, duration }
  let dragBoxAnim = null;    // { box, fromX, fromZ, toX, toZ, start, duration }
  let pendingHideBox = null; // { box, at }
  function animateBed(to, delayMs = 0, duration = 480) {
    const cur = carObject()?.userData?.bedCover ? -carObject().userData.bedCover.rotation.z / 0.92 : (bedOpen ? 1 : 0);
    bedOpen = to > 0.5;
    bedAnim = { from: cur, to, start: performance.now() + delayMs, duration };
  }
  function animateTailgate(to, delayMs = 0, duration = 520) {
    const cur = carObject()?.userData?.tailgate ? carObject().userData.tailgate.rotation.z / (Math.PI * 0.5) : (tailgateOpen ? 1 : 0);
    tailgateOpen = to > 0.5;
    tailgateAnim = { from: cur, to, start: performance.now() + delayMs, duration };
  }

  const trunkSpot = new THREE.Object3D();
  trunkSpot.name = 'day-one-trunk';
  scene.add(trunkSpot);
  trunkSpot.getPoint = () => trunkTarget(); // the interact path reads the object's getPoint
  trunkSpot.userData.getPrompt = () => prompt(
    bedOpen ? `drag & lift a box (${trunk} left)` : `open truck bed & tailgate (${trunk} left)`
  );
  trunkSpot.userData.interact = (ctx) => {
    if (carrying()) { ctx?.toast?.('Your hands are full.'); return false; }
    if (trunk <= 0) return false;
    const grabbedIndex = trunk - 1;
    trunk -= 1;
    const boxMesh = cargo ? cargo.children[grabbedIndex] : null;
    const needsOpen = !bedOpen;
    const now = performance.now();
    if (needsOpen) {
      // 1. Unlatch & lift the hinged bed cover.
      g.sfx?.play?.('click');
      animateBed(1, 160, 440);
      // 2. Unlatch the chrome tailgate handle & pull the tailgate down flat.
      window.setTimeout(() => g.sfx?.play?.('click'), 740);
      animateTailgate(1, 780, 520);
    }
    if (boxMesh) {
      // 3. Visibly drag the 3D box along the bed floor out onto the lowered tailgate platform.
      const dragDelay = needsOpen ? 1480 : 380;
      const dragDur = needsOpen ? 460 : 440;
      dragBoxAnim = {
        box: boxMesh,
        fromX: boxMesh.position.x,
        fromZ: boxMesh.position.z,
        toX: -2.62,
        toZ: 0,
        start: now + dragDelay,
        duration: dragDur
      };
      // 4. Lift the box off the tailgate platform into your arms right as boxFrom triggers.
      pendingHideBox = { box: boxMesh, at: now + (needsOpen ? 1990 : 870) };
    }
    if (trunk === 0) {
      window.setTimeout(() => {
        if (tailgateOpen && trunk === 0) animateTailgate(0, 0, 480);
        if (bedOpen && trunk === 0) animateBed(0, 320, 480);
      }, needsOpen ? 2750 : 1700);
    }
    g.actions.setCarry('box');
    syncPile();
    renderTask();
    return needsOpen ? 'openTruckBed' : 'reachTruckBox';
  };

  pileSpot = new THREE.Object3D();
  pileSpot.name = 'day-one-pile';
  const initSpot = activeSpot();
  pileSpot.position.set(initSpot.x, 0.65, initSpot.z);
  scene.add(pileSpot);
  pileSpot.userData.getPrompt = () => {
    const spot = activeSpot();
    return stage === 'unload'
      ? prompt(`set box ${spot.prompt}`)
      : (unpacking ? 'Unpacking…' : prompt(`unpack ${spot.label} box (${pile} left)`));
  };
  pileSpot.userData.interact = () => {
    if (stage === 'unload' && carrying() === 'box') {
      g.actions.setCarry(null);
      pile += 1;
      if (pile + unpacked >= BOXES) {
        stage = 'unpack';
        ritaLeaves();
        g.hud?.toast?.('Rita waves from the street and heads off.');
      }
      syncPile();
      renderTask();
      return 'setBoxDown';
    }
    if (stage === 'unpack' && pile > 0 && !unpacking) {
      unpacking = performance.now();
      g.actions.play('unpack', { duration: UNPACK_SECONDS });
      return true;
    }
    return false;
  };

  const noteSpot = new THREE.Object3D();
  noteSpot.name = 'day-one-kyle-note';
  noteSpot.position.set(BOX_SPOTS[2].x, 0.25, BOX_SPOTS[2].z);
  scene.add(noteSpot);
  noteSpot.userData.getPrompt = () => prompt("read Kyle's folded note");
  noteSpot.userData.interact = () => {
    if (!box3Props.visible) return false;
    g.storyQuest?.onNoteFound?.();
    g.inbox?.add?.({ id: 'last-tenant-note', from: 'Folded Note (Under Floorboard)', body: TENANT_NOTE });
    openKyleNoteModal();
    g.sfx?.play?.('pickup');
    g.save?.();
    return 'grab';
  };

  const interactables = (scene.userData.interactables ??= []);
  interactables.push(
    { id: 'day-one-trunk', kind: 'trunk', object: trunkSpot, range: 2.4,
      getPoint: () => trunkTarget(),
      enabled: () => stage === 'unload' && trunk > 0 && carrying() !== 'box' && !g.mode.driving() && behindCar() },
    { id: 'day-one-pile', kind: 'boxes', object: pileSpot, range: 2.5,
      enabled: () => (stage === 'unload' && carrying() === 'box') || (stage === 'unpack' && pile > 0) },
    { id: 'day-one-kyle-note', kind: 'note', object: noteSpot, range: 2.2,
      enabled: () => box3Props.visible }
  );

  let samKnocked = false;
  function triggerSamDoorKnock() {
    if (samKnocked || greeted.has('sam')) return;
    samKnocked = true;
    const playKnock = () => {
      g.sfx?.play?.('click');
      window.setTimeout(() => g.sfx?.play?.('click'), 220);
      window.setTimeout(() => g.sfx?.play?.('click'), 440);
      window.setTimeout(() => {
        g.hud?.toast?.("Knock, knock… Sam is at your front door!");
      }, 520);
    };
    const sam = g.npcs?.list?.find?.((n) => n && n.id === 'sam');
    if (sam && typeof sam.walkTo === 'function') {
      sam.walkTo(0.0, -4.55, {
        speed: 1.55,
        endYaw: 0,
        holdUntilTalked: true,
        onArrive: playKnock
      });
    } else {
      playKnock();
    }
  }

  function finishUnpacking() {
    unpacking = null;
    pile -= 1;
    unpacked += 1;
    syncPile();
    g.sfx?.play?.('pickup');
    if (unpacked === 1) {
      g.hud?.toast?.('Unpacked your books & radio.');
    } else if (unpacked === 2) {
      g.hud?.toast?.('Set up your desk.');
    }
    if (pile === 0) {
      stage = 'phone';
      g.inbox?.add({ id: 'rita-welcome', from: 'Rita (Maple Lane Realty)', body: RITA_TEXT });
      g.inbox?.add({ id: 'last-tenant-note', from: 'Folded Note (Under Floorboard)', body: TENANT_NOTE });
      g.storyQuest?.onNoteFound?.();
      g.hud?.toast?.(isMobile
        ? 'Found a folded note on the floor — tap to read it (also saved to Phone)!'
        : 'Found a folded note on the floor — press E to read it (also saved to Phone)!');
    }
    renderTask();
    g.prompt?.update();
    g.save();
  }

  // --- conversations -----------------------------------------------------------
  const WELCOME = {
    sam: ["Hang on, you're the one who just moved in? Welcome to Maple Lane!",
      "Brought you a snack for the first day — heard Kyle left in a rush. Ask Walt by the Trailer Park if you want the full story."],
    june: ['Oh, you must be our new neighbour! I saw your pickup roll in off Route 9.',
      "Stop by the Market and say hi to Vince. And try the coffee at Fuel & Go — Danny keeps it strong."],
    vince: ["New face on Maple Lane, huh? I'm Vince — I run the Market.",
      "Grab groceries whenever you need, and if you're looking for work later, ask around at the Laundromat or Fuel & Go."],
    walt: ["Saw you hauling boxes into Kyle's old place. Name's Walt.",
      "If you found his note, don't let it spook you — just keep your head on straight in this town."],
    maya: ["You must be the newcomer down the block. I'm Dr. Maya at the Clinic.",
      "Moving's rough on anyone — remember to eat and get some sleep before you burn out."],
    marcus: ["Hey — saw that pickup parked across from the house. I'm Marcus.",
      "Good truck. Keep it fueled up at Fuel & Go and you'll be set."]
  };
  function pagesFor(id) {
    if (id === 'rita') {
      if (stage === 'realtor') {
        return [
          { lines: ["You made it! I'm Rita, from Maple Lane Realty.", "Previous tenant cleared out in a hurry, so you got the place cheap."] },
          { lines: ["Bills come due fast out here, so meet Vince at the Market and Dottie at the Laundromat if you need cash.", "All the paperwork's signed — just one thing left."],
            action: { label: 'Take the keys', run: giveKeys },
            response: ["There you go. Front door, and the little one's for the mailbox.",
              'Get those boxes out of the truck bed and make yourself at home.'] }
        ];
      }
      return [{ lines: ["I'd help with the boxes, but my back's retired even if I'm not.",
        'Vince at the Market and Dottie at the Laundromat are good folks to know first.'] }];
    }
    if (WELCOME[id] && !greeted.has(id) && stage !== 'realtor') {
      greeted.add(id);
      if (id === 'sam') {
        g.inventory?.addItem?.('snack', 1);
        g.hud?.toast?.('Sam gave you a housewarming snack!');
      }
      return [{ lines: WELCOME[id] }];
    }
    return [];
  }

  // --- task panel ----------------------------------------------------------------
  const panel = document.createElement('section');
  panel.className = 'day-one hud-ui';
  panel.hidden = true;
  const copy = document.createElement('div');
  copy.setAttribute('aria-live', 'polite');
  const title = document.createElement('h2');
  const text = document.createElement('p');
  copy.append(title, text);
  const action = document.createElement('button');
  action.type = 'button';
  panel.append(copy, action);
  document.body.append(panel);
  for (const type of ['pointerdown', 'touchstart']) {
    panel.addEventListener(type, event => event.stopPropagation());
  }

  function show(heading, line, label) {
    if (title.textContent !== heading) title.textContent = heading;
    if (text.textContent !== line) text.textContent = line;
    if (action.textContent !== label) action.textContent = label;
  }

  const press = isMobile ? 'tap the prompt' : 'press E';
  function renderTask() {
    const dismiss = isMobile ? '×' : 'Skip [X]';
    action.setAttribute('aria-label', stage === 'day' ? 'Finish tutorial' : 'Skip tutorial');
    switch (stage) {
      case 'realtor':
        if (arriving) {
          show('You made it', isMobile ? 'Tap to exit the pickup.' : 'Press E to get out of the pickup.', dismiss);
          break;
        }
        show('Meet Rita', (isMobile
          ? 'Cross to your house and tap to talk to Rita.'
          : 'Walk with WASD, look with mouse. Cross to your house and press E to talk to Rita.'), dismiss);
        break;
      case 'unload': {
        const spot = activeSpot();
        show('Unload truck', carrying() === 'box'
          ? `Carry box ${spot.prompt} (${trunk} left in truck).`
          : `Take a box from the truck bed (${trunk} left).`, dismiss);
        break;
      }
      case 'unpack': {
        const spot = activeSpot();
        show('Unpack', `Open the ${spot.label} box (${pile} left).`, dismiss);
        break;
      }
      case 'phone':
        show('Check Phone', 'New message from Rita & a folded note from Kyle.', dismiss);
        break;
      case 'market':
        show('Meet Maple Lane', 'Follow the map to the Market or talk to Sam, June & Walt.', dismiss);
        break;
      case 'day':
        show('Day 1', 'Explore town, take a shift, or sleep at home to end the day.',
          isMobile ? '×' : 'Done [X]');
        break;
    }
  }

  // --- minimap guidance ------------------------------------------------------------
  const guides = {
    rita: { id: 'day-one-rita', name: 'Rita', position: () => (rita ? { x: rita.position.x, z: rita.position.z } : { x: 0.0, z: -4.40 }) },
    trunk: { id: 'day-one-trunk', name: 'Your pickup', position: () => { const p = trunkPoint(); return { x: p.x, z: p.z }; } },
    home: { id: 'day-one-home', name: 'Your front door', position: () => ({ x: 0, z: -5.2 }) }
  };
  let guideKey = null;
  function guide(key) {
    if (guideKey === key) return;
    const current = g.minimap.getWaypointId();
    if (current && !current.startsWith('day-one-')) { guideKey = key; return; } // the player picked their own
    guideKey = key;
    g.minimap.setWaypoint(key ? guides[key] : null);
  }

  function clearWaypoint() {
    if (g.minimap.getWaypointId().startsWith('day-one-')) g.minimap.setWaypoint(null);
  }

  function finishTutorial() {
    if (stage === 'realtor') giveKeys();
    doorUnlocked = true;
    // Leave boxes already delivered to the living room in place.
    if (cargo) for (const box of cargo.children) box.visible = false;
    dragBoxAnim = null;
    pendingHideBox = null;
    if (tailgateOpen) animateTailgate(0, 0, 420);
    if (bedOpen) animateBed(0, 240, 420);
    stage = 'done';
    panel.hidden = true;
    ritaLeaves();
    syncLock();
    clearWaypoint();
    g.save();
  }

  function beginTutorial(seated = false) {
    syncLock();
    arriving = seated;
    panel.hidden = stage === 'done';
    renderTask();
    beginPlay();
    if (seated) {
      g.car.setFirstExit?.(true);
      g.car.enter({ engine: false });
    }
    if (fresh) g.save();
  }

  const USE_CINEMATIC_OPENING = true;
  const intro = USE_CINEMATIC_OPENING
    ? createCinematicOpening(g, (seated = false) => beginTutorial(seated), (weight, time) => rita?.wave(weight, time))
    : createRoadTrip(g, () => beginTutorial(true), (weight, time) => rita?.wave(weight, time));

  action.addEventListener('click', () => {
    finishTutorial();
  });
  window.addEventListener('keydown', event => {
    if (event.code === 'KeyX' && !intro.active && !panel.hidden && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey &&
        !event.target?.closest?.('input, textarea, [contenteditable]')) {
      action.click();
    }
  });

  return {
    start() {
      if (fresh) intro.start();
      else beginTutorial();
    },
    draw: intro.draw,
    get opening() { return intro.active; },
    update() {
      const now = performance.now();
      if (bedAnim) {
        const raw = (now - bedAnim.start) / bedAnim.duration;
        if (raw >= 0) {
          const t = Math.min(1, raw);
          const ease = t * t * (3 - 2 * t);
          carObject()?.userData?.setBedOpen?.(THREE.MathUtils.lerp(bedAnim.from, bedAnim.to, ease));
          if (t >= 1) bedAnim = null;
        }
      }
      if (tailgateAnim) {
        const raw = (now - tailgateAnim.start) / tailgateAnim.duration;
        if (raw >= 0) {
          const t = Math.min(1, raw);
          const ease = t * t * (3 - 2 * t);
          carObject()?.userData?.setTailgateOpen?.(THREE.MathUtils.lerp(tailgateAnim.from, tailgateAnim.to, ease));
          if (t >= 1) tailgateAnim = null;
        }
      }
      if (dragBoxAnim) {
        const raw = (now - dragBoxAnim.start) / dragBoxAnim.duration;
        if (raw >= 0) {
          const t = Math.min(1, raw);
          const ease = t * t * (3 - 2 * t);
          dragBoxAnim.box.position.x = THREE.MathUtils.lerp(dragBoxAnim.fromX, dragBoxAnim.toX, ease);
          dragBoxAnim.box.position.z = THREE.MathUtils.lerp(dragBoxAnim.fromZ, dragBoxAnim.toZ, ease);
          if (t >= 1) dragBoxAnim = null;
        }
      }
      if (pendingHideBox && now >= pendingHideBox.at) {
        pendingHideBox.box.visible = false;
        g.sfx?.play?.('pickup');
        pendingHideBox = null;
      }
      if (tailgateOpen && g.mode.driving() && !tailgateAnim) {
        animateTailgate(0, 0, 420);
      }
      if (bedOpen && g.mode.driving() && !bedAnim) {
        animateBed(0, 220, 420);
      }
      if (dropRing.visible) {
        const s = 1 + Math.sin(now * 0.005) * 0.08;
        dropRing.scale.set(s, s, 1);
      }
      if (unpacking) {
        const progress = Math.min(1, (now - unpacking) / (UNPACK_SECONDS * 1000));
        // Fold the active room box's cardboard flaps open as you unpack it.
        const activeBox = pileGroup.children[0];
        if (activeBox && activeBox.userData.flaps) {
          const open = Math.min(1, progress * 1.45);
          const ease = open * open * (3 - 2 * open);
          const angle = ease * (Math.PI * 0.68);
          activeBox.userData.flaps.left.rotation.z = angle;
          activeBox.userData.flaps.right.rotation.z = -angle;
          activeBox.userData.flaps.strip.visible = progress < 0.14;
        }
        if (progress >= 1) finishUnpacking();
      }
      if (!g.mode.started() || stage === 'done') return;
      if (arriving && !g.mode.driving()) {
        arriving = false;
        showChapterBanner();
        // Gently face across the street toward Rita and your new house.
        if (player?.rotation) {
          const dx = 0.0 - player.position.x;
          const dz = -4.40 - player.position.z;
          player.rotation.y = Math.atan2(-dx, -dz);
        }
        renderTask();
      }
      const phoneOpen = g.phone.isOpen();
      panel.hidden = (g.mode.menuOpen() && !phoneOpen) || !!g.cutscene?.isActive?.();
      const prior = stage;
      if (stage === 'phone' && phoneOpen) {
        stage = 'market';
        triggerSamDoorKnock();
      }
      if (stage === 'realtor') guide('rita');
      else if (stage === 'unload') guide(carrying() === 'box' ? 'home' : 'trunk');
      else if (stage === 'unpack') guide(null);
      if (stage === 'market' && !phoneOpen) {
        if (!marketWaypointSet) {
          marketWaypointSet = true;
          guideKey = null;
          const current = g.minimap.getWaypointId();
          if (!current || current.startsWith('day-one-')) g.minimap.setWaypoint(market);
        }
        if (Math.hypot(player.position.x - marketX, player.position.z - north) <= 4) {
          stage = 'day';
          clearWaypoint();
        }
      }
      if (prior !== stage) {
        renderTask();
        g.save();
      }
    },
    /** Extra dialogue pages for Rita and the neighbours' welcome. */
    pagesFor,
    /** Track which neighbour intro cutscenes have already played. */
    hasSeenIntro: (id) => seenIntros.has(id),
    markIntroSeen(id) {
      if (!id || seenIntros.has(id)) return;
      seenIntros.add(id);
      g.save();
    },
    /** Something in the task text depends on what you carry; refresh it. */
    refresh: renderTask,
    hide() { if (!intro.active) panel.hidden = true; },
    get stage() { return stage; },
    serialize: () => ({ stage, pile, unpacked, doorUnlocked, greeted: [...greeted], seenIntros: [...seenIntros] })
  };
}
