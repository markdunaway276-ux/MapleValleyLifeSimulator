import { createRoadTrip } from './roadTrip.js';
import * as THREE from 'three';
import { STREET } from '../world/street.js';
import { createNpc } from '../world/npc.js';
import { STORY_NPCS } from '../data/npcs.js';
import { toggleDoor } from '../systems/doors.js';
import { DESK_CENTER } from '../world/interior.js';
import { BRIDGE_DATE, KEEPSAKES, bridgePoint, createMoveInProps, drawBridgePhoto, drawerPoint, lampPoint } from './moveInProps.js';

/**
 * Day One: the move-in story for a new game, then a short tutorial.
 *
 * The Route 9 cinematic ends in the driver seat, across from Rita and your new house.
 *
 * Stages (saved): realtor (front door locked until Rita hands you the keys)
 * -> unload (carry BOXES boxes from the trunk into the living room)
 * -> evening (optional first-night goals). Older saves can finish the original unpack/phone/market flow.
 * Sam and June greet you as the new neighbour the first time you talk to them.
 * Saves from before the story (no dayOne, or the old 'walk' stage) skip it.
 */

const STAGES = ['realtor', 'unload', 'unpack', 'evening', 'phone', 'market', 'day', 'done'];
const BOXES = 3;
const RITA_PORCH = { x: 0.55, z: -4.65 };
const EVENING_PLANS = { market: 'Meet Vince', park: 'Follow the photo', home: 'Settle in' };
const owns = (options, value) => Object.hasOwn(options, value);
const PHOTO_MESSAGE = 'Maple Lane Pond, west end of the footbridge. Someone circled the first railing post. — Kyle';
const BRIDGE_MESSAGE = `The brass maple leaf reads: East Creek Survey · ${BRIDGE_DATE}. Ask Walt at the Trailer Park what Kyle knew about it.`;
const UNPACK_SECONDS = 2.4;
/** Box pile in the living room: along the front wall, west of the door, clear of the sofa & coffee table. */
const PILE = { x: -2.45, z: -6.50 };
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
  const { isMobile, player, scene } = g;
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
  const revised = fresh || saved?.revised === true;
  let keepsake = owns(KEEPSAKES, saved?.keepsake) ? saved.keepsake : null;
  let evening = owns(EVENING_PLANS, saved?.evening) ? saved.evening : null;
  let eveningDone = !!saved?.eveningDone;
  let drawerRead = !!saved?.drawerRead;
  let bridgeRead = !!saved?.bridgeRead;
  let lampOn = !!saved?.lampOn;
  let photoOpen = false;
  const moveInProps = revised ? createMoveInProps(scene) : null;
  function syncMoveInProps() {
    moveInProps?.update({ active: doorUnlocked, drawerRead, keepsake, lampOn });
  }
  syncMoveInProps();
  let arriving = false;
  let porchWaveUntil = 0;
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
          syncMoveInProps();
          renderTask();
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
    const spot = stage === 'unload' ? RITA_SIDE_SPOT : revised ? RITA_PORCH : null;
    const ritaDef = spot ? {
      ...baseDef,
      patrol: { ...baseDef.patrol, x0: spot.x, x1: spot.x, startX: spot.x, z: spot.z },
      stationary: { ...baseDef.stationary, yaw: spot.yaw ?? Math.PI }
    } : baseDef;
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

  // --- boxes: trunk, living-room pile ----------------------------------------
  const pileGroup = new THREE.Group();
  pileGroup.name = 'day-one-boxes';
  pileGroup.position.set(PILE.x, 0.02, PILE.z);
  scene.add(pileGroup);
  const PILE_SLOTS = [[0, 0, 0, 0.05], [0.55, 0, 0.02, -0.08], [0.26, 0.38, 0.01, 0.12]];
  // --- unpacked personal items that bring the house to life ------------------
  const keepsakes = new THREE.Group();
  keepsakes.name = 'day-one-keepsakes';
  scene.add(keepsakes);

  // Box 1: crate of books + compact radio by the living room wall.
  const box1Props = new THREE.Group();
  box1Props.position.set(PILE.x + 0.12, 0.02, PILE.z);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.34), new THREE.MeshStandardMaterial({ color: 0x6f5136, roughness: 0.88 }));
  crate.position.y = 0.12;
  const book1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.24), new THREE.MeshStandardMaterial({ color: 0x3b5848, roughness: 0.85 }));
  book1.position.set(-0.08, 0.26, 0.01);
  book1.rotation.y = 0.12;
  const book2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.22), new THREE.MeshStandardMaterial({ color: 0x8a3a2f, roughness: 0.85 }));
  book2.position.set(-0.07, 0.298, 0);
  book2.rotation.y = -0.08;
  const radio = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 0.11), new THREE.MeshStandardMaterial({ color: 0x2c3035, roughness: 0.55, metalness: 0.2 }));
  radio.position.set(0.11, 0.305, -0.02);
  box1Props.add(crate, book1, book2, radio);

  // Box 2: framed photo, mug, and notebook on top of the home desk.
  const box2Props = new THREE.Group();
  box2Props.position.set(DESK_CENTER.x, 0.74, DESK_CENTER.z);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.17, 0.14), new THREE.MeshStandardMaterial({ color: 0x4b3523, roughness: 0.75 }));
  frame.position.set(0.08, 0.085, -0.18);
  frame.rotation.y = -0.25;
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.095, 10), new THREE.MeshStandardMaterial({ color: 0xd9cbb2, roughness: 0.55 }));
  mug.position.set(-0.06, 0.048, 0.18);
  const notebook = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.018, 0.24), new THREE.MeshStandardMaterial({ color: 0x384d62, roughness: 0.85 }));
  notebook.position.set(-0.04, 0.009, -0.02);
  notebook.rotation.y = 0.18;
  box2Props.add(frame, mug, notebook);

  // Box 3: Kyle's folded yellowed note left on the living room floor.
  const box3Props = new THREE.Group();
  box3Props.position.set(PILE.x + 0.52, 0.026, PILE.z + 0.10);
  const notePaper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.005, 0.12), new THREE.MeshStandardMaterial({ color: 0xe6d6a8, roughness: 0.9 }));
  notePaper.rotation.y = 0.42;
  box3Props.add(notePaper);

  keepsakes.add(box1Props, box2Props, box3Props);
  function syncKeepsakes() {
    box1Props.visible = unpacked >= 1;
    box2Props.visible = unpacked >= 2;
    box3Props.visible = unpacked >= 3;
  }

  function syncPile() {
    while (pileGroup.children.length > pile) pileGroup.remove(pileGroup.children[pileGroup.children.length - 1]);
    while (pileGroup.children.length < pile) {
      const i = pileGroup.children.length;
      const box = makeBoxMesh(i);
      const [x, y, z, r] = PILE_SLOTS[i] ?? [0, i * 0.38, 0, 0];
      box.position.set(x, y, z);
      box.rotation.y = r;
      pileGroup.add(box);
    }
    syncKeepsakes();
    const world = scene.userData.colliders;
    if (world?.addHouse && pile > 0) {
      world.addHouse({ id: 'day-one-boxes', minX: PILE.x - 0.3, maxX: PILE.x + 0.85, minZ: PILE.z - 0.25, maxZ: PILE.z + 0.25 });
    } else world?.remove?.('day-one-boxes');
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
      box.visible = (stage === 'realtor' || stage === 'unload' || (revised && doorUnlocked)) && i < trunk;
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
    renderTask();
    return needsOpen ? 'openTruckBed' : 'reachTruckBox';
  };

  const pileSpot = new THREE.Object3D();
  pileSpot.name = 'day-one-pile';
  pileSpot.position.set(PILE.x + 0.28, 1.2, PILE.z);
  scene.add(pileSpot);
  const canMoveBoxes = () => stage === 'unload' || (revised && doorUnlocked);
  const pickupHasMovingBoxes = () => canMoveBoxes() && trunk > 0 && !g.parcelDelivery?.active;
  const canUnpack = () => stage === 'unpack' || (revised && doorUnlocked && stage !== 'realtor');
  pileSpot.userData.getPrompt = () => carrying() === 'box'
    ? prompt('set the box down')
    : (unpacking ? 'Unpacking…' : prompt(`unpack a box (${pile} left)`));
  pileSpot.userData.interact = () => {
    if (canMoveBoxes() && carrying() === 'box' && !g.parcelDelivery?.holdingParcel && !unpacking) {
      g.actions.setCarry(null);
      pile += 1;
      syncPile();
      if (stage === 'unload' && (revised || pile + unpacked >= BOXES)) {
        stage = 'unpack';
        ritaLeaves();
        g.hud?.toast?.('Rita waves from the street and heads off.');
      }
      renderTask();
      return 'setBoxDown';
    }
    if (canUnpack() && pile > 0 && !unpacking) {
      unpacking = performance.now();
      g.actions.play('unpack', { duration: UNPACK_SECONDS });
      return true;
    }
    return false;
  };

  const interactables = (scene.userData.interactables ??= []);
  interactables.push(
    { id: 'day-one-trunk', kind: 'trunk', object: trunkSpot, range: 2.4,
      getPoint: () => trunkTarget(),
      enabled: () => pickupHasMovingBoxes() && !unpacking && carrying() !== 'box' && !g.mode.driving() && behindCar() },
    { id: 'day-one-pile', kind: 'boxes', object: pileSpot, range: 2.0,
      enabled: () => (canMoveBoxes() && carrying() === 'box' && !g.parcelDelivery?.holdingParcel) || (canUnpack() && pile > 0) }
  );

  function openTrail() {
    g.inbox?.add({ id: 'last-tenant-note', from: 'Kyle (Previous Tenant)', body: TENANT_NOTE });
    g.storyQuest?.onNoteFound?.();
  }

  function completeEvening(plan) {
    if (evening !== plan || eveningDone) return false;
    eveningDone = true;
    if (plan === 'home') g.needs?.add?.('energy', 5);
    clearWaypoint();
    renderTask();
    return true;
  }

  function registerMoveInSpot(id, point, verb, enabled, interact) {
    const object = new THREE.Object3D();
    object.name = id;
    object.position.set(point.x, point.y, point.z);
    object.userData.getPrompt = () => prompt(verb);
    object.userData.interact = interact;
    scene.add(object);
    interactables.push({ id, kind: 'clue', object, range: 1.65, enabled });
  }

  if (revised) {
    registerMoveInSpot('day-one-drawer', drawerPoint, 'open the kitchen drawer', () => doorUnlocked, () => {
      if (!drawerRead) g.inbox?.add({ id: 'footbridge-photo', from: 'Old Footbridge Photo', body: PHOTO_MESSAGE });
      drawerRead = true;
      photoOpen = !photoOpen;
      syncMoveInProps();
      g.sfx?.play?.('click');
      renderTask();
      return true;
    });
    registerMoveInSpot('day-one-bridge', bridgePoint, 'inspect the brass maple leaf', () => drawerRead, ({ toast }) => {
      if (!bridgeRead) {
        bridgeRead = true;
        g.inbox?.add({ id: 'brass-leaf', from: 'Footbridge Inscription', body: BRIDGE_MESSAGE });
        openTrail();
      }
      completeEvening('park');
      toast?.(`East Creek Survey · ${BRIDGE_DATE}. Ask Walt about Kyle's clue.`);
      return true;
    });
    registerMoveInSpot('day-one-lamp', lampPoint, 'switch the desk lamp', () => !!keepsake, ({ toast }) => {
      lampOn = !lampOn;
      syncMoveInProps();
      g.sfx?.play?.('click');
      if (lampOn && completeEvening('home')) toast?.('The room feels like yours now. +5 Energy');
      return true;
    });
  }

  function triggerSamDoorKnock() {
    // Rhythmic knock-knock-knock at the front door, and position Sam on your front walk.
    const sam = g.npcs?.list?.find?.((n) => n && n.id === 'sam');
    if (sam && sam.position) {
      sam.position.x = 0.0;
      sam.position.z = -3.7;
    }
    g.sfx?.play?.('click');
    window.setTimeout(() => g.sfx?.play?.('click'), 220);
    window.setTimeout(() => g.sfx?.play?.('click'), 440);
    window.setTimeout(() => {
      g.hud?.toast?.("Knock, knock… Sam is waiting out by your front path!");
    }, 520);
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
    if (revised) {
      if (unpacked === 1 && stage === 'unpack') {
        stage = 'evening';
        g.inbox?.add({ id: 'rita-welcome', from: 'Rita (Maple Lane Realty)',
          body: 'Vince is at the Market if you need dinner. The kitchen drawer can wait, and so can the other boxes. Enjoy your first night. — Rita' });
      }
      if (unpacked === BOXES) {
        openTrail();
        g.hud?.toast?.('Found a folded note from Kyle. Check your Phone.');
        window.setTimeout(triggerSamDoorKnock, 2400);
      }
    } else if (pile === 0) {
      stage = 'phone';
      g.inbox?.add({ id: 'rita-welcome', from: 'Rita (Maple Lane Realty)', body: RITA_TEXT });
      g.inbox?.add({ id: 'last-tenant-note', from: 'Folded Note (Under Floorboard)', body: TENANT_NOTE });
      g.storyQuest?.onNoteFound?.();
      g.hud?.toast?.('Found a folded note under the floorboards — check your Phone!');
      window.setTimeout(triggerSamDoorKnock, 2400);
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
          { lines: ["You made it! I'm Rita, from Maple Lane Realty.", revised
            ? "Kyle left a photo in the kitchen drawer. He said someone would know what to do with it."
            : "Previous tenant cleared out in a hurry, so you got the place cheap."] },
          { lines: [revised ? "Vince is at the Market if you need dinner. Take tonight at your own pace."
            : "Bills come due fast out here, so meet Vince at the Market and Dottie at the Laundromat if you need cash.",
            "All the paperwork's signed. Ready for the keys?"],
            action: { label: 'Take the keys', run: giveKeys },
            response: ["There you go. Front door, and the little one's for the mailbox.",
              revised ? 'Unlock the front door, then bring in one box. The others can wait.'
                : 'Get those boxes out of the truck bed and make yourself at home.'] }
        ];
      }
      return [{ lines: ["I'd help with the boxes, but my back's retired even if I'm not.",
        'Vince at the Market and Dottie at the Laundromat are good folks to know first.'] }];
    }
    if (id === 'vince' && evening === 'market' && !eveningDone) {
      return [{
        lines: ["Rita said you'd moved in. I'm Vince. Here's a little something toward your first dinner."],
        action: { label: 'Accept $5 grocery credit', run: () => {
          if (eveningDone || evening !== 'market') return false;
          g.money?.add(5, { category: 'Story', label: 'First evening grocery credit' });
          completeEvening('market');
          g.save();
          return true;
        } },
        response: ["Come back tomorrow if you want the grand tour. Tonight, just get yourself fed."]
      }];
    }
    if (WELCOME[id] && !greeted.has(id) && stage !== 'realtor') {
      greeted.add(id);
      if (id === 'sam') {
        g.inventory?.add?.({ id: 'snack', count: 1 });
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
  const choices = document.createElement('div');
  choices.className = 'day-one-choices';
  const photo = document.createElement('canvas');
  photo.className = 'day-one-photo';
  photo.setAttribute('role', 'img');
  photo.setAttribute('aria-label', 'An old photo of Maple Lane Pond. The first railing post at the west end of the footbridge is circled.');
  photo.hidden = true;
  if (revised) drawBridgePhoto(photo);
  copy.append(choices, photo);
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

  function offerChoices(options, select) {
    for (const [index, [value, label]] of Object.entries(options).entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = isMobile ? label : `${index + 1}. ${label}`;
      button.setAttribute('aria-keyshortcuts', String(index + 1));
      button.addEventListener('click', () => {
        select(value);
        renderTask();
        g.save();
      });
      choices.append(button);
    }
  }

  function setEvening(value) {
    evening = value;
    if (value === 'home' && lampOn && completeEvening('home')) g.hud?.toast?.('The room feels like yours now. +5 Energy');
    if (value === 'park' && bridgeRead) completeEvening('park');
  }
  function renderTask() {
    choices.replaceChildren();
    panel.classList.toggle('showing-photo', photoOpen);
    photo.hidden = !photoOpen;
    if (photoOpen) {
      show('Photo from the kitchen drawer', bridgeRead ? BRIDGE_MESSAGE : PHOTO_MESSAGE, isMobile ? '×' : 'Close [X]');
      action.setAttribute('aria-label', 'Put photo down');
      return;
    }
    const dismiss = isMobile ? '×' : 'Skip [X]';
    action.setAttribute('aria-label', stage === 'day' ? 'Finish tutorial' : 'Skip tutorial');
    switch (stage) {
      case 'realtor':
        if (arriving) {
          show('You made it', isMobile ? 'Tap to exit the pickup.' : 'Press E to get out of the pickup.', dismiss);
          break;
        }
        show(revised ? 'Meet Rita on the porch' : 'Meet Rita', isMobile
          ? 'Cross to your house and tap to talk.'
          : 'Cross to your house and press E to talk.', dismiss);
        break;
      case 'unload':
        if (revised && !doorUnlocked) {
          show('Unlock your front door', 'Use Rita’s key at the porch door.', dismiss);
          break;
        }
        show('Unload truck', carrying() === 'box'
          ? `Set box by living-room wall (${trunk} left).`
          : `Take a box from the truck bed (${trunk} left).`, dismiss);
        break;
      case 'unpack':
        show('Unpack', revised ? 'Open your first box by the living-room wall.' : `Open each box inside (${pile} left).`, dismiss);
        break;
      case 'evening':
        if (!keepsake) {
          show('Make it yours', 'Choose what to set out on your desk.', dismiss);
          offerChoices(KEEPSAKES, value => { keepsake = value; syncMoveInProps(); });
        } else if (!evening) {
          show('Your first evening', 'The other boxes can wait. What would you like to do?', dismiss);
          offerChoices(EVENING_PLANS, setEvening);
        } else if (!eveningDone) {
          const guidance = {
            market: 'Talk to Vince inside the Market about your first dinner.',
            park: drawerRead ? 'Inspect the first railing post at the west end of the footbridge.'
              : 'Find Kyle’s photo in the kitchen drawer.',
            home: 'Switch on the lamp at your living-room desk.'
          };
          show(EVENING_PLANS[evening], guidance[evening], dismiss);
        } else {
          show('First evening complete', 'Explore, unpack another box, or turn in for the night.', isMobile ? '×' : 'Done [X]');
        }
        break;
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
    home: { id: 'day-one-home', name: 'Your front door', position: () => ({ x: 0, z: -5.2 }) },
    market,
    drawer: { id: 'day-one-drawer', name: 'Kitchen drawer', position: () => drawerPoint },
    bridge: { id: 'day-one-bridge', name: 'Footbridge', position: () => bridgePoint },
    lamp: { id: 'day-one-lamp', name: 'Desk lamp', position: () => lampPoint }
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
    photoOpen = false;
    syncMoveInProps();
    // Leave boxes already delivered to the living room in place.
    cargo?.children.forEach((box, index) => { box.visible = revised && index < trunk; });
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
    if (seated) g.car.enter({ engine: false });
    if (fresh) g.save();
  }

  const intro = createRoadTrip(g, () => beginTutorial(true), (weight, time) => rita?.wave(weight, time));

  action.addEventListener('click', () => {
    if (photoOpen) {
      photoOpen = false;
      renderTask();
    } else finishTutorial();
  });
  window.addEventListener('keydown', event => {
    if (intro.active || panel.hidden || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
        event.target?.closest?.('input, textarea, [contenteditable]')) return;
    if (event.code === 'KeyX') action.click();
    else if (!g.mode.menuOpen() && !g.cutscene?.isActive?.()) {
      const number = /^Digit([1-3])$/.exec(event.code);
      if (number) choices.children[Number(number[1]) - 1]?.click();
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
      if (unpacking) {
        const progress = Math.min(1, (now - unpacking) / (UNPACK_SECONDS * 1000));
        // Fold the top moving box's cardboard flaps open as you unpack it.
        const topBox = pileGroup.children[pileGroup.children.length - 1];
        if (topBox && topBox.userData.flaps) {
          const open = Math.min(1, progress * 1.45);
          const ease = open * open * (3 - 2 * open);
          const angle = ease * (Math.PI * 0.68);
          topBox.userData.flaps.left.rotation.z = angle;
          topBox.userData.flaps.right.rotation.z = -angle;
          topBox.userData.flaps.strip.visible = progress < 0.14;
        }
        if (progress >= 1) finishUnpacking();
      }
      if (!g.mode.started()) return;
      if (stage === 'done' && !photoOpen) {
        panel.hidden = true;
        return;
      }
      if (arriving && !g.mode.driving()) {
        arriving = false;
        porchWaveUntil = now + 2600;
        showChapterBanner();
        // Gently face across the street toward Rita and your new house.
        if (player?.rotation) {
          const dx = (rita?.position.x ?? 0) - player.position.x;
          const dz = (rita?.position.z ?? -4.40) - player.position.z;
          player.rotation.y = Math.atan2(-dx, -dz);
        }
        renderTask();
      }
      if (stage === 'realtor' && now < porchWaveUntil) rita?.wave(Math.min(1, (porchWaveUntil - now) / 450), now / 1000);
      const phoneOpen = g.phone.isOpen();
      panel.hidden = (g.mode.menuOpen() && !phoneOpen) || !!g.cutscene?.isActive?.();
      const prior = stage;
      if (stage === 'phone' && phoneOpen) stage = 'market';
      if (stage === 'realtor') guide('rita');
      else if (stage === 'unload') guide((revised && !doorUnlocked) || carrying() === 'box' ? 'home' : 'trunk');
      else if (stage === 'evening') guide(eveningDone ? null : {
        market: 'market', park: drawerRead ? 'bridge' : 'drawer', home: 'lamp'
      }[evening] ?? null);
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
    pickupHasMovingBoxes,
    serialize: () => ({
      stage, pile, unpacked, doorUnlocked, greeted: [...greeted], seenIntros: [...seenIntros],
      ...(revised ? { revised, keepsake, evening, eveningDone, drawerRead, bridgeRead, lampOn } : {})
    })
  };
}
