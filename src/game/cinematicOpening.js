import * as THREE from 'three';
import { CAR_SPAWN, CAR_SEAT, CAR_SIZE, poseCarWheels } from '../world/props.js';
import { FUEL } from '../systems/fuel.js';
import { STREET } from '../world/street.js';
import { setOpeningDeerBeat } from '../world/scenery.js';
import { warmOpening } from './loadingGate.js';
import { placeGltfProp } from '../world/modelProps.js';

/**
 * Streamlined Cinematic Opening ("cinematic-opening"):
 *
 * Act 1 (0.0s - 24.0s): Focused 3-shot Route 9 drive into Maple Lane
 *   - 0.0 -  9.0s: Exterior Route 9 drive past the grazing roadside stag
 *   - 9.0 - 16.5s: Sweeping arrival past the "Welcome to Maple Lane" sign
 *   - 16.5 - 24.0s: Inside the pickup cab pulling up to your curb & shutting off the engine
 *
 * Act 2 (24.0s - 36.0s): Unhurried first-time step-out & neighborhood look-around
 *   - 24.0 - 26.5s: Look down at chrome interior door handle, pull latch & push door open
 *   - 26.5 - 28.4s: Step out onto Maple Lane, door thumps shut, morning birdsong swells in
 *   - 28.4 - 31.2s: Pan across the street to Sam & June chatting + quiet passing morning car
 *   - 31.2 - 34.0s: Tilt up to watch a 3D squirrel scamper across the sagging power wire + drifting leaves
 *   - 34.0 - 36.0s: Sweep down to frame your new house & Rita waving, then hand off standing control
 */

const ARRIVAL = 23.5;
const STEP_OUT_START = 24.0;
const HANDLE_PULL_END = 26.5;
const STEP_OUT_END = 28.4;
const NEIGHBOR_LOOK_END = 31.2;
const SQUIRREL_LOOK_END = 34.0;
const LENGTH = 36.0;

const SKIP_HOLD_MS = 750;
const SEEN_KEY = 'mapleValleyLife_roadTripSeen';

// Compact Route 9 -> Maple Lane curb trajectory (0..23.5s)
const ROUTE = [
  [0, -245],
  [9, -152],
  [16.5, -42],
  [21.2, -4],
  [23.5, CAR_SPAWN.x],
  [LENGTH, CAR_SPAWN.x]
];

const smooth = THREE.MathUtils.smoothstep;
const easeInOutCubic = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

function distanceAt(t) {
  const i = Math.max(1, ROUTE.findIndex((pt) => pt[0] >= t));
  const [a, x] = ROUTE[i - 1];
  const [b, y] = ROUTE[i];
  const k = Math.max(0, Math.min(1, (t - a) / Math.max(0.001, b - a)));
  // Smooth braking curve into the parked curb spot
  return THREE.MathUtils.lerp(x, y, i === 4 ? 1 - (1 - k) ** 2 : k);
}

const STORY_BEATS = [
  { from: 4.4, to: 8.4, text: 'Last $50 in the glovebox.' },
  { from: 18.0, to: 22.4, text: 'Time to start over.' }
];

// Exact north utility wire span between poles x = -4 and x = 18 (matches src/world/atmosphere.js)
const WIRE_Z = STREET.roadCenterZ + STREET.roadWidth / 2 + STREET.sidewalkWidth + 0.35;
const WIRE_X0 = -4;
const WIRE_X1 = 18;
const WIRE_BASE_Y = 7.4 - 0.55 + 0.14; // 6.99
const WIRE_SAG = Math.min(0.85, (WIRE_X1 - WIRE_X0) * 0.028); // 0.616

function wireHeightAt(x) {
  const t = THREE.MathUtils.clamp((x - WIRE_X0) / (WIRE_X1 - WIRE_X0), 0, 1);
  return WIRE_BASE_Y - 4 * WIRE_SAG * t * (1 - t);
}

export function createCinematicOpening(g, onFinish, wave) {
  const { camera, scene, renderer } = g;
  const car = g.car.object;
  const welcome = scene.getObjectByName('maple-lane-welcome-sign');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const eye = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const target = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();

  let phase = 'idle';
  let time = 0;
  let music = null;
  let shutDown = false;
  let doorActionPlayed = false;
  let doorOpened = false;
  let doorClosed = false;
  let seen = false;
  try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch { /* optional */ }
  let hold = null;

  // --- Clean, minimal cinematic overlay (no 2x Hold, no Route 9 corner label, no floating Rita banner) ---
  const overlay = document.createElement('section');
  overlay.className = 'road-trip';
  overlay.hidden = true;
  overlay.innerHTML = `
    <div class="road-trip-bar top"></div><div class="road-trip-bar bottom"></div>
    <div class="road-trip-title road-trip-credit">A Maple Lane story</div>
    <div class="road-trip-title road-trip-name"><strong>MAPLE LANE</strong><span>a small-town life</span></div>
    <div class="road-trip-caption">Maple Lane · Day 1</div>
    <div class="road-trip-story" aria-live="polite"></div>
    <div class="road-trip-loading"><div>Getting Maple Lane ready…</div><progress aria-label="Loading Maple Lane" max="1" value="0"></progress></div>
    <button type="button" class="road-trip-skip" hidden>Hold to skip</button>`;
  document.body.append(overlay);

  const button = overlay.querySelector('.road-trip-skip');
  const progress = overlay.querySelector('progress');
  const credit = overlay.querySelector('.road-trip-credit');
  const title = overlay.querySelector('.road-trip-name');
  const caption = overlay.querySelector('.road-trip-caption');
  const story = overlay.querySelector('.road-trip-story');
  if (!g.isMobile) button.textContent = 'Hold to skip [X]';

  // --- Temporary lived-in scene props for Act 2 (squirrel on power wire, passing sedan, drifting leaves) ---
  const openingStage = new THREE.Group();
  openingStage.name = 'cinematic-opening-stage';
  openingStage.visible = false;
  scene.add(openingStage);

  const wireSquirrel = new THREE.Group();
  wireSquirrel.name = 'opening-wire-squirrel';
  placeGltfProp(wireSquirrel, './assets/models/scenery/squirrel.glb', {
    targetHeight: 0.34,
    rotY: Math.PI / 2,
    shadows: !!g.quality?.shadows
  });
  openingStage.add(wireSquirrel);

  const passingSedan = new THREE.Group();
  passingSedan.name = 'opening-passing-sedan';
  placeGltfProp(passingSedan, './assets/models/vehicles/traffic-sedan.glb', {
    targetHeight: 1.48,
    rotY: Math.PI / 2,
    shadows: !!g.quality?.shadows
  });
  passingSedan.visible = false;
  openingStage.add(passingSedan);

  // 12 golden maple leaves drifting lazily across the morning breeze
  const leafPalette = [0xd97a26, 0xe0a838, 0xc24922, 0xd49c2f];
  const leafGeo = new THREE.CircleGeometry(0.065, 5);
  const leaves = Array.from({ length: 12 }, (_, i) => {
    const mesh = new THREE.Mesh(
      leafGeo,
      new THREE.MeshStandardMaterial({ color: leafPalette[i % leafPalette.length], roughness: 0.85, side: THREE.DoubleSide })
    );
    openingStage.add(mesh);
    return {
      mesh,
      baseX: 2.0 + (i % 6) * 2.1,
      baseY: 2.6 + (i % 4) * 0.95,
      baseZ: 7.2 + (i % 3) * 2.4,
      speed: 0.55 + (i % 5) * 0.14,
      phase: i * 1.17
    };
  });

  // Saved original positions for Sam & June while staged chatting across the street
  let savedNeighbors = null;

  function stageChattingNeighbors(at) {
    const list = g.npcs?.list || [];
    const sam = list.find((n) => n?.id === 'sam');
    const june = list.find((n) => n?.id === 'june');
    if (!sam?.group || !june?.group) return;
    if (!savedNeighbors) {
      savedNeighbors = {
        sam,
        june,
        samPos: sam.group.position.clone(),
        samYaw: sam.group.rotation.y,
        junePos: june.group.position.clone(),
        juneYaw: june.group.rotation.y
      };
    }
    // Stand across the street on the north sidewalk facing each other, gently nodding in conversation
    const walkY = 0.08;
    sam.group.position.set(-2.2, walkY, 12.25);
    june.group.position.set(-0.95, walkY, 12.25);
    sam.group.rotation.y = Math.PI / 2 + Math.sin(at * 2.2) * 0.08;
    june.group.rotation.y = -Math.PI / 2 + Math.cos(at * 1.9) * 0.08;
    sam.group.position.y = walkY + Math.abs(Math.sin(at * 3.1)) * 0.012;
    june.group.position.y = walkY + Math.abs(Math.cos(at * 2.7)) * 0.012;
  }

  function restoreNeighbors() {
    if (!savedNeighbors) return;
    const { sam, june, samPos, samYaw, junePos, juneYaw } = savedNeighbors;
    if (sam?.group) {
      sam.group.position.copy(samPos);
      sam.group.rotation.y = samYaw;
    }
    if (june?.group) {
      june.group.position.copy(junePos);
      june.group.rotation.y = juneYaw;
    }
    savedNeighbors = null;
  }

  function beginHold(input) {
    if (!button.hidden && !hold) hold = { input, from: performance.now() };
  }
  function clearHold() {
    hold = null;
    button.style.removeProperty('--held');
  }
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    beginHold(event.pointerId);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, (event) => {
      if (hold?.input === event.pointerId) clearHold();
    });
  }
  window.addEventListener('blur', clearHold);
  function skipKey(event) {
    return event.code === 'KeyX' || event.code === 'Escape' ||
      (event.target === button && ['Space', 'Enter'].includes(event.code));
  }
  window.addEventListener('keydown', (event) => {
    if (phase !== 'playing' || button.hidden || !skipKey(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) beginHold(event.code);
  });
  window.addEventListener('keyup', (event) => {
    if (hold?.input === event.code) clearHold();
  });

  function park() {
    car.position.set(CAR_SPAWN.x, 0, CAR_SPAWN.z);
    car.rotation.y = CAR_SPAWN.rotY;
    poseCarWheels(car, 0, 0);
    car.updateMatrixWorld(true);
  }

  function standingExitSpot() {
    // Clean street spot right beside the driver's door of the parked pickup
    const spot = g.car?.exitSpot?.();
    if (spot && Number.isFinite(spot.x) && Number.isFinite(spot.z)) {
      return { x: spot.x, z: spot.z };
    }
    const side = (CAR_SIZE?.depth || 1.9) / 2 + 0.65;
    return { x: CAR_SPAWN.x + (CAR_SEAT?.x || 0.25), z: CAR_SPAWN.z - side };
  }

  function finish() {
    if (phase === 'idle' || phase === 'finished') return;
    phase = 'finished';
    clearHold();
    try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* optional */ }
    overlay.classList.remove('playing', 'loading');
    overlay.classList.add('finished');
    overlay.inert = true;
    document.body.classList.remove('intro-active');
    window.setTimeout(() => { overlay.hidden = true; }, 650);

    openingStage.visible = false;
    restoreNeighbors();
    g.sfx.setCar(false);
    music?.stop();
    setOpeningDeerBeat(null);
    park();
    car.userData?.animateDriverDoor?.(0, 0, 120);
    wave(0, time);

    // Place player cleanly standing beside the pickup facing your house & Rita!
    const spot = standingExitSpot();
    const houseYaw = Math.atan2(-(0 - spot.x), -(-4.4 - spot.z));
    g.player.position.set(spot.x, 1.6, spot.z);
    g.player.velocity.set(0, 0, 0);
    g.player.rotation.set(0, houseYaw, 0, 'YXZ');
    camera.position.copy(g.player.position);
    camera.quaternion.setFromEuler(g.player.rotation);
    g.actions?.stop?.();
    // Pass seated = false so the player starts standing on Maple Lane ready to walk to Rita!
    onFinish(false);
  }

  function paint(at, render) {
    const oldFov = camera.fov;
    const drivingCab = at >= 16.5 && at < STEP_OUT_START;
    const inStepOut = at >= STEP_OUT_START;
    const inCabHandle = at >= STEP_OUT_START && at < HANDLE_PULL_END;
    const showCabin = drivingCab || inCabHandle;

    // Map our trimmed Act 1 deer beat onto scenery.js's opening deer timeline
    if (at < 10.0) {
      setOpeningDeerBeat(17.0 + (at / 9.0) * 6.5);
    } else {
      setOpeningDeerBeat(null);
    }

    const x = distanceAt(at);
    const turn = smooth(at, 20.5, ARRIVAL);
    const lane = STREET.roadCenterZ + 1.32;
    const z = THREE.MathUtils.lerp(lane, CAR_SPAWN.z, turn);
    const steer = (reduced || at >= ARRIVAL ? 0 : Math.sin(at * 1.6) * 0.04) + Math.sin(turn * Math.PI) * 0.18;
    const speed = at < 16.5 ? 16.2 : at < ARRIVAL ? 8.5 * (1 - smooth(at, 19.5, ARRIVAL)) : 0;

    eye.copy(camera.position);
    rotation.copy(camera.quaternion);
    car.position.set(x, 0, z);
    car.rotation.y = at < ARRIVAL ? -Math.sin(turn * Math.PI) * 0.28 : CAR_SPAWN.rotY;
    poseCarWheels(car, steer, x - ROUTE[0][1]);
    car.updateMatrixWorld(true);

    // Chrome interior door handle pull animation during 25.0s..26.0s
    let handlePull = 0;
    if (at >= 25.0 && at <= 26.05) {
      handlePull = at < 25.45
        ? easeInOutCubic((at - 25.0) / 0.45)
        : 1 - easeInOutCubic((at - 25.45) / 0.60);
    }

    const handoff = smooth(at, SQUIRREL_LOOK_END, LENGTH);
    g.cabin.update({
      visible: showCabin,
      speed,
      steer,
      opening: at < ARRIVAL,
      boxes: true,
      notice: at >= 17.2 && at < ARRIVAL,
      handlePull,
      clock: at >= ARRIVAL ? '08:30' : '',
      fuel: g.car.fuel.get() / FUEL.TANK,
      shade: THREE.MathUtils.lerp(0.92 + 0.14 * Math.sin(x * 2.1), 1, smooth(at, 21, ARRIVAL))
    });

    // Rita waves warmly as you pull up and again when you look over at your house!
    const ritaWave = Math.max(
      smooth(at, 22.0, 23.8) * (1 - smooth(at, 24.5, 25.5)),
      smooth(at, 33.8, 34.8) * (1 - smooth(at, 35.6, LENGTH))
    );
    wave(ritaWave, at);

    // Animate Act 2 lived-in world props (Sam & June chatting, wire squirrel, passing sedan, drifting leaves)
    openingStage.visible = at >= ARRIVAL;
    if (openingStage.visible) {
      stageChattingNeighbors(at);

      // Quiet passing sedan cruising eastbound down Maple Lane during the neighbor look
      const carT = (at - 27.2) / 7.5;
      passingSedan.visible = carT >= 0 && carT <= 1;
      if (passingSedan.visible) {
        passingSedan.position.set(THREE.MathUtils.lerp(-34, 42, carT), 0.02, STREET.roadCenterZ - 2.3);
      }

      // 3D squirrel scampering smoothly across the sagging power wire (x: -2.6 -> +13.5)
      const sqRaw = THREE.MathUtils.clamp((at - 30.6) / 4.2, 0, 1);
      const sqX = THREE.MathUtils.lerp(-2.6, 13.5, sqRaw);
      const sqBounce = Math.abs(Math.sin(at * 15.5)) * 0.055;
      wireSquirrel.position.set(sqX, wireHeightAt(sqX) + 0.015 + sqBounce, WIRE_Z);
      wireSquirrel.rotation.z = Math.sin(at * 15.5) * 0.14;

      // Drifting golden maple leaves across the morning breeze
      for (const lf of leaves) {
        const lt = Math.max(0, at - 29.0) * lf.speed;
        lf.mesh.position.set(
          lf.baseX + Math.sin(lt * 1.3 + lf.phase) * 1.1 + lt * 0.45,
          Math.max(0.1, lf.baseY - lt * 0.32 + Math.cos(lt * 2.1 + lf.phase) * 0.18),
          lf.baseZ + Math.cos(lt * 1.1 + lf.phase) * 0.65
        );
        lf.mesh.rotation.set(lt * 2.2 + lf.phase, lt * 1.7, Math.sin(lt * 2.8 + lf.phase) * 0.9);
      }
    }

    if (drivingCab) {
      // Act 1 Shot 3: Inside the pickup cab pulling onto Maple Lane and parking by the curb
      if (g.isMobile && camera.aspect < 1) {
        camera.fov = Math.max(oldFov, 82);
        camera.updateProjectionMatrix();
      }
      const seat = car.userData.seat;
      camera.position.copy(car.localToWorld(target.set(seat.x, seat.y, seat.z)));
      const houseGlance = reduced ? 0 : 0.42 * smooth(at, 21.8, 23.4);
      forward.set(1, -0.05, 0).applyQuaternion(car.quaternion);
      forward.lerp(target.set(0.0, 1.5, -4.40).sub(camera.position).normalize(), houseGlance);
      camera.lookAt(target.copy(camera.position).add(forward));
      camera.updateMatrixWorld(true);
      g.playerBody?.showRig?.(false, { firstPerson: true, fpActionActive: true });
      g.actions.drive(g.cabin.grips);
    } else if (inStepOut) {
      // Act 2: Seamless choreographed step-out & cinematic look-around
      const seat = car.userData.seat;
      const seatPos = car.localToWorld(target.set(seat.x, seat.y, seat.z)).clone();
      const spot = standingExitSpot();
      const handleWorld = car.localToWorld(new THREE.Vector3(0.46, 1.14, -0.73));
      const neighborsWorld = new THREE.Vector3(-1.55, 1.48, 12.25);
      const squirrelWorld = wireSquirrel.position.clone().add(new THREE.Vector3(0.5, 0.05, 0));
      const ritaWorld = new THREE.Vector3(0.0, 1.45, -4.40);

      g.playerBody?.showRig?.(false, { firstPerson: true, fpActionActive: true });

      if (at < HANDLE_PULL_END) {
        // Beat 1 (24.0 - 26.5s): Look unhurriedly down at the chrome door handle while hand opens the door
        const u = easeInOutCubic(THREE.MathUtils.clamp((at - STEP_OUT_START) / 1.05, 0, 1));
        camera.position.copy(seatPos);
        const startLook = seatPos.clone().add(new THREE.Vector3(1, -0.05, 0).applyQuaternion(car.quaternion).multiplyScalar(4));
        lookTarget.lerpVectors(startLook, handleWorld, u);
        // Slight outward follow as the door swings open
        if (at > 25.4) {
          const pushU = easeInOutCubic(THREE.MathUtils.clamp((at - 25.4) / 1.1, 0, 1));
          lookTarget.z -= pushU * 0.25;
        }
        camera.lookAt(lookTarget);
      } else if (at < STEP_OUT_END) {
        // Beat 2 (26.5 - 28.4s): Weighty step down onto Maple Lane, rising to standing eye height
        const raw = THREE.MathUtils.clamp((at - HANDLE_PULL_END) / (STEP_OUT_END - HANDLE_PULL_END), 0, 1);
        const u = easeInOutCubic(raw);
        const stepDip = -0.10 * Math.sin(raw * Math.PI);
        camera.position.set(
          THREE.MathUtils.lerp(seatPos.x, spot.x, u),
          THREE.MathUtils.lerp(seatPos.y, 1.60, u) + stepDip,
          THREE.MathUtils.lerp(seatPos.z, spot.z, u)
        );
        lookTarget.lerpVectors(handleWorld, neighborsWorld, easeInOutCubic(Math.min(1, raw * 1.15)));
        camera.lookAt(lookTarget);
      } else if (at < NEIGHBOR_LOOK_END) {
        // Beat 3 (28.4 - 31.2s): Linger naturally on Sam & June chatting across the street + passing sedan
        const raw = THREE.MathUtils.clamp((at - STEP_OUT_END) / (NEIGHBOR_LOOK_END - STEP_OUT_END), 0, 1);
        const breathe = Math.sin(at * 1.4) * 0.012;
        camera.position.set(spot.x, 1.60 + breathe, spot.z);
        lookTarget.copy(neighborsWorld);
        lookTarget.x += Math.sin(raw * Math.PI) * 0.45;
        camera.lookAt(lookTarget);
      } else if (at < SQUIRREL_LOOK_END) {
        // Beat 4 (31.2 - 34.0s): Tilt smoothly up & over to watch the 3D squirrel scamper across the power wire
        const raw = THREE.MathUtils.clamp((at - NEIGHBOR_LOOK_END) / (SQUIRREL_LOOK_END - NEIGHBOR_LOOK_END), 0, 1);
        const panU = easeInOutCubic(Math.min(1, raw / 0.42));
        const breathe = Math.sin(at * 1.4) * 0.012;
        camera.position.set(spot.x, 1.60 + breathe, spot.z);
        lookTarget.lerpVectors(neighborsWorld, squirrelWorld, panU);
        camera.lookAt(lookTarget);
      } else {
        // Beat 5 (34.0 - 36.0s): Sweep gently down to frame your new house & Rita waving
        const raw = THREE.MathUtils.clamp((at - SQUIRREL_LOOK_END) / (LENGTH - SQUIRREL_LOOK_END), 0, 1);
        const panU = easeInOutCubic(Math.min(1, raw / 0.72));
        camera.position.set(spot.x, 1.60, spot.z);
        lookTarget.lerpVectors(squirrelWorld, ritaWorld, panU);
        camera.lookAt(lookTarget);
      }
      camera.updateMatrixWorld(true);
    } else {
      // Act 1 Exterior Shots (0..16.5s) with Maria's 3D body visible behind the wheel
      g.actions.rig.visible = false;
      if (g.playerBody && car.userData.seat) {
        const seat = car.userData.seat;
        const seatWorldPos = car.localToWorld(target.set(seat.x, seat.y, seat.z));
        g.playerBody.update({ position: seatWorldPos, rotation: { y: car.rotation.y - Math.PI / 2 } }, {
          thirdPerson: true,
          delta: 0.016,
          driving: true,
          carYaw: car.rotation.y
        });
        g.playerBody.updateRig?.(0.016, 0, 0, g.playerBody.rigSocket, 0, {
          driving: true,
          steer,
          thirdPerson: true
        });
        g.playerBody.showRig?.(true, { firstPerson: false });
      }

      if (at < 9.0) {
        // Shot 1: Route 9 highway & grazing roadside stag turning to watch your pickup pass
        const dolly = smooth(at, 0, 9.0);
        const panToTruck = smooth(at, 4.2, 7.6);
        const deerZ = STREET.roadCenterZ + 10.5;
        camera.position.set(
          THREE.MathUtils.lerp(-166.0, -167.2, dolly),
          THREE.MathUtils.lerp(1.22, 1.45, dolly),
          THREE.MathUtils.lerp(deerZ + 2.0, deerZ + 1.1, dolly)
        );
        camera.lookAt(
          THREE.MathUtils.lerp(-170.0, x + 2.5, panToTruck),
          THREE.MathUtils.lerp(0.95, 0.95, panToTruck),
          THREE.MathUtils.lerp(deerZ - 0.1, z, panToTruck)
        );
      } else {
        // Shot 2: Sweeping arrival past the "Welcome to Maple Lane" sign
        const k = smooth(at, 9.0, 16.5);
        camera.position.set(x - 11 + 8 * k, 4.6 + 8.5 * Math.sin(Math.PI * k), z - 7.5 + 2.5 * k);
        target.set(x + 14, 0.95, z);
        if (welcome) {
          const signFocus = smooth(at, 9.2, 11.4) * (1 - smooth(at, 12.6, 15.0));
          target.lerp(forward.set(welcome.position.x, 2.0, welcome.position.z), signFocus * 0.78);
        }
        camera.lookAt(target);
      }
    }

    const sky = scene.getObjectByName('sky');
    if (sky) sky.position.copy(camera.position);
    try { render(); }
    finally {
      camera.position.copy(eye);
      camera.quaternion.copy(rotation);
      if (camera.fov !== oldFov) {
        camera.fov = oldFov;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld(true);
      if (!inStepOut) g.actions.rig.visible = false;
    }
  }

  return {
    get active() { return phase === 'loading' || phase === 'playing'; },
    async start() {
      if (phase !== 'idle') return;
      phase = 'loading';
      g.clock.setTime(8 * 60 + 18);
      overlay.hidden = false;
      document.body.classList.add('intro-active');
      overlay.classList.add('loading');
      music = g.sfx.openingMusic();
      try {
        await warmOpening({
          renderer, scene, camera, paint,
          active: () => phase === 'loading',
          progress: (value) => { progress.value = value; }
        });
      } catch (error) {
        console.warn('Opening warm-up skipped:', error);
      }
      if (phase !== 'loading') return;
      phase = 'playing';
      overlay.classList.remove('loading');
      overlay.classList.add('playing');
      button.hidden = !seen;
      music?.start();
    },
    draw(delta, render) {
      if (phase === 'loading') return true;
      if (phase !== 'playing') return false;

      if (hold) {
        const held = Math.min(1, (performance.now() - hold.from) / SKIP_HOLD_MS);
        button.style.setProperty('--held', String(held));
        if (held >= 1) {
          clearHold();
          finish();
          return true;
        }
      }

      const dt = Math.min(delta, 0.075);
      const at = Math.min(time, LENGTH);
      time += dt;

      // Engine & radio ambience cross-fade into morning birdsong as you open the door!
      const inCab = at >= 16.5 && at < HANDLE_PULL_END;
      music?.radio(inCab);
      if (at < ARRIVAL) {
        g.sfx.setCar(true, at < 16.5 ? 0.58 : 0.32);
      } else if (!shutDown) {
        shutDown = true;
        g.sfx.setCar(false);
        g.sfx.play('car');
        g.clock.setTime(8 * 60 + 30);
      }

      // Trigger unhurried door-handle hand animation right at 24.4s
      if (at >= STEP_OUT_START + 0.4 && !doorActionPlayed) {
        doorActionPlayed = true;
        g.actions?.play?.('exitCar', { duration: 2.35 });
      }
      // Door latch click + swing open + cab-to-street birdsong swell
      if (at >= 25.35 && !doorOpened) {
        doorOpened = true;
        g.sfx.play('click');
        car.userData?.animateDriverDoor?.(1, 0, 620);
        music?.stop();
        g.sfx.play('bird-chirp');
      }
      // Door thumps shut behind you after stepping out
      if (at >= 27.9 && !doorClosed) {
        doorClosed = true;
        car.userData?.animateDriverDoor?.(0, 0, 380);
        window.setTimeout(() => {
          g.sfx.play('click');
          g.sfx.play('bird-chirp');
        }, 360);
      }

      // Advance first-person hand animation during Act 2 handle grab
      if (at >= STEP_OUT_START && at < STEP_OUT_END) {
        g.actions?.update?.(dt);
      }

      if (at >= LENGTH - 1.2) {
        overlay.classList.add('leaving');
        button.hidden = true;
        clearHold();
      }

      // Clean, unhurried title & caption fades
      credit.style.opacity = String(smooth(at, 0.8, 1.8) - smooth(at, 3.6, 4.4));
      title.style.opacity = String(smooth(at, 10.2, 11.4) - smooth(at, 14.2, 15.6));
      caption.style.opacity = String(smooth(at, 27.6, 28.4) - smooth(at, 30.8, 31.8));

      const beat = STORY_BEATS.find((b) => at >= b.from && at <= b.to);
      if (beat) {
        if (story.textContent !== beat.text) story.textContent = beat.text;
        const fade = smooth(at, beat.from, beat.from + 0.65) - smooth(at, beat.to - 0.75, beat.to);
        story.style.opacity = String(Math.max(0, fade));
      } else {
        story.style.opacity = '0';
      }

      paint(at, render);
      if (at >= LENGTH) finish();
      return true;
    }
  };
}
