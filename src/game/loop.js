import { updateScenery } from '../world/scenery.js';
import { updateHouseWindows } from '../world/buildings.js';
import { updateWetSurfaces } from '../world/atmosphere.js';
import { FUEL } from '../systems/fuel.js';
import { updateDoors } from '../systems/doors.js';
import { updatePickups } from '../world/pickups.js';
import { isIndoors, isInsideMainHouse } from '../world/rain.js';
import * as THREE from 'three';
import { createAttention } from '../systems/attention.js';
import { targetInteractPoint } from '../systems/interactables.js';
import { groundHeightAt } from '../systems/grounding.js';

/**
 * The frame loop. Order matters: clock, then whoever moves the player
 * (car, seat or walking), then the world reacting (NPCs, weather, rain,
 * sleep / work bars), then needs, skills and footsteps for the time that
 * passed, then doors, lights, HUD and the draw.
 */
export function startLoop(g) {
  const { mode, clock, player, scene, quality } = g;
  let lastTime = performance.now();

  // Third-person head: what you just used (interact.js sets g.interactFocus), else a glance at
  // nearby people, the pet, passing cars or the thing you could use (Settings > Character).
  const attention = createAttention();
  const lookCandidates = [];
  const lookPoint = new THREE.Vector3();
  // Where feet stand (sidewalk, curb, stair treads): systems/grounding.js, read by the rig.
  const groundAt = (x, z) => groundHeightAt(scene, x, z, scene.userData.playerFloorY || 0);
  let charPrefs = {};
  // Neighbours out walking, for footprints, puddle splashes and bushes (worldReactions.js).
  const walkerList = [];
  function npcWalkers() {
    walkerList.length = 0;
    for (const n of g.npcs?.list || []) {
      if (!n || n.group?.visible === false) continue;
      const p = n.position;
      walkerList.push({ id: n.id, x: p.x, z: p.z, indoor: isIndoors(scene, p) });
    }
    return walkerList;
  }
  function lookAround(delta, allowed) {
    const focus = g.interactFocus;
    if (focus && focus.until > performance.now() / 1000) return { x: focus.look.x, y: focus.look.y, z: focus.look.z };
    const body = g.playerBody && g.playerBody.group;
    const on = charPrefs.headLook !== false;
    if (!allowed || !on || !body) { attention.reset(); return null; }
    lookCandidates.length = 0;
    for (const n of g.npcs?.list || []) {
      if (!n || n.group?.visible === false) continue;
      const p = n.position;
      lookCandidates.push({ id: 'npc:' + n.id, x: p.x, y: (p.y || 0) + 1.55, z: p.z, interest: 1 });
    }
    const pet = g.petActor?.group;
    if (pet && pet.visible !== false) {
      pet.getWorldPosition(lookPoint);
      lookCandidates.push({ id: 'pet', x: lookPoint.x, y: lookPoint.y + 0.3, z: lookPoint.z, interest: 0.8 });
    }
    for (const c of scene.userData.traffic?.cars || []) {
      if (!c.group || c.group.visible === false || (c.curSpeed || 0) < 1) continue;
      lookCandidates.push({ id: 'car:' + c.id, x: c.group.position.x, y: 1.0, z: c.group.position.z, interest: 0.75, hold: true });
    }
    const usable = g.prompt?.lastTarget?.();
    if (usable && usable.userData?.kind !== 'npc') {
      targetInteractPoint(usable, lookPoint);
      lookCandidates.push({ id: 'use:' + usable.uuid, x: lookPoint.x, y: lookPoint.y, z: lookPoint.z, interest: 0.6, hold: true });
    }
    return attention.update(delta, { x: body.position.x, z: body.position.z, yaw: body.rotation.y }, lookCandidates);
  }

  function frame() {
    requestAnimationFrame(frame);
    const now = performance.now();
    const delta = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    // Paused: draw the frozen frame behind the menu and nothing else moves.
    if (mode.menu('pause')) {
      g.dayOne.hide();
      g.presentation.draw(g.view.draw);
      return;
    }

    const started = mode.started();
    const busy = mode.busy();
    const timeBefore = started && !busy ? clock.getTime().totalMinutes : null;
    if (started && !busy) clock.tick(delta);
    const prevX = player.position.x;
    const prevY = player.position.y;
    const prevZ = player.position.z;
    const inCutscene = !!g.cutscene?.isActive?.();
    // Stepping up only happens while walking: a cutscene, the car or a seat ends it.
    if (g.approach?.isActive() && (!started || inCutscene || mode.driving() || mode.sitting())) g.approach.cancel();
    if (started && !inCutscene) {
      if (mode.driving()) g.car.update(delta, { blocked: mode.uiBlocked() });
      else if (mode.sitting() || g.sitter.isRising?.()) g.sitter.update(delta, { blocked: mode.uiBlocked() });
      else {
        // Stepping up to something you used (interact.js): stands in for the movement keys.
        g.approach?.update(delta);
        player.update(delta);
      }
    }
    charPrefs = g.settings?.get?.().character || {};
    const moveDx = player.position.x - prevX;
    const moveDy = player.position.y - prevY;
    const moveDz = player.position.z - prevZ;
    const isThirdNow = !!g.presentation.isThirdPerson?.();
    const drivingNow = mode.driving();
    const carYaw = drivingNow && g.car?.object ? g.car.object.rotation.y : null;
    const turnRate = g.playerBody.update(player, {
      thirdPerson: isThirdNow,
      delta,
      moveDx,
      moveDz,
      sitting: mode.sitting(),
      driving: drivingNow,
      carYaw,
      // With "Step when turning on the spot", turning to face something is a touch slower
      // so the feet can keep up.
      stepTurn: charPrefs.turnSteps !== false
    }) || 0;
    if (g.actions) g.actions.update(delta);
    const currentTime = clock.getTime();
    g.weather.update(delta, currentTime);
    const rain = g.weather.rainAmount();
    const snowfall = g.weather.snowAmount ? g.weather.snowAmount() : 0;
    const snowCover = g.weather.snowCover ? g.weather.snowCover() : 0;
    const indoorNow = isIndoors(scene, player.position);
    const tempF = g.weather.temperature ? g.weather.temperature(currentTime.minutes) : 60;
    const talkingId = g.dialogue.currentNpc() || g.cutscene?.currentNpc?.() || null;
    const talkPos = talkingId && g.npcs?.positionOf ? g.npcs.positionOf(talkingId) : null;
    const energyNow = g.needs?.get ? (g.needs.get('energy') ?? 100) : 100;
    g.presentation.update(delta, Math.hypot(moveDx, moveDz), currentTime.minutes, {
      raining: rain >= 0.25,
      indoor: indoorNow,
      cold: tempF <= 42 || snowfall >= 0.25,
      snowCover,
      lookTarget: talkPos ? { x: talkPos.x, y: 1.55, z: talkPos.z } : lookAround(delta, isThirdNow && !drivingNow && !mode.sitting()),
      talkingId,
      energy: energyNow,
      hunger: g.needs?.get ? (g.needs.get('hunger') ?? 100) : 100,
      clean: g.needs?.get ? (g.needs.get('clean') ?? 100) : 100,
      airborne: started && !player.onGround && !player.fly && !mode.driving() && !mode.sitting(),
      vy: player.velocity ? player.velocity.y : 0,
      moveDy,
      turnRate,
      steer: drivingNow && g.car?.getSteer ? g.car.getSteer() : 0,
      groundAt,
      character: charPrefs,
      carSpeed: drivingNow && g.car?.getSpeed ? g.car.getSpeed() : 0
    });
    const deerFocus = g.dayOne?.opening ? g.car?.object?.position : (mode.driving() ? g.car?.object?.position : player.position);
    updateScenery(delta, rain, deerFocus);
    g.homeDecor?.update?.(delta);
    g.parcelDelivery?.update?.();
    g.gardening?.syncWithWorld?.({ day: currentTime.day, rain });
    if (g.townEvents) {
      g.townEvents.syncWithClock();
      g.townEventsProps?.sync?.();
    }
    g.petActor?.update?.(delta, { playerPos: player.position, driving: mode.driving() });
    g.mysteryClue?.update?.(delta, currentTime.minutes);
    g.npcs.update(delta, {
      player,
      talkingId: g.dialogue.currentNpc() || g.cutscene?.currentNpc?.() || null,
      minutes: currentTime.minutes,
      raining: rain >= 0.25 || snowfall >= 0.6
    });
    g.weather.applyFog(scene, quality);
    const indoor = isIndoors(scene, player.position);
    g.rain.update(delta, { position: player.position, intensity: rain, indoor });
    g.snow?.update(delta, { position: player.position, intensity: snowfall, indoor });
    if (typeof g.sfx.setRain === 'function') g.sfx.setRain(rain, { indoor });
    g.radio?.update?.(delta, { playerPos: player.position, rain, indoor, opening: g.title.isOpen() || !!g.dayOne?.opening });
    const shop = scene.userData.laundromat;
    if (g.laundry) {
      g.laundry.update();
      if (shop && typeof g.sfx.setHum === 'function') {
        const n = g.laundry.runningCount();
        const d = Math.hypot(player.position.x - (shop.position.x + 2), player.position.z - (shop.position.z - 5));
        g.sfx.setHum(n ? Math.min(1, 0.4 + 0.15 * n) * Math.max(0, 1 - d / 18) : 0);
      }
    }
    if (shop && shop.userData.update) shop.userData.update(delta, currentTime);
    g.sleeper.update(delta);
    g.worker.update(delta);
    // Footsteps on the beat: each landing of the body's feet (playerRig.js), or the old
    // timer when the body is not walking (still loading, or the option is off).
    const plants = g.playerBody?.takeFootPlants?.() || null;
    const stepSync = charPrefs.syncedSteps !== false && !!g.playerBody?.isStepping?.();
    // Round 5: the world reacts to you (bushes, puddles, footprints in snow).
    if (started && !inCutscene) {
      scene.userData.worldReactions?.update(delta, {
        position: player.position,
        dx: player.position.x - prevX,
        dz: player.position.z - prevZ,
        speed: delta > 0 ? Math.hypot(player.position.x - prevX, player.position.z - prevZ) / delta : 0,
        steps: plants,
        bodyStepping: !!g.playerBody?.isStepping?.(),
        yaw: g.playerBody?.group?.rotation.y || 0,
        airborne: !player.onGround && !player.fly,
        driving: mode.driving(),
        sitting: mode.sitting(),
        indoor: isIndoors(scene, player.position),
        snowCover: g.weather.snowCover ? g.weather.snowCover() : 0,
        groundAt,
        sfx: g.sfx,
        options: charPrefs,
        walkers: npcWalkers()
      });
    }
    if (started && !busy) {
      const moved = Math.hypot(player.position.x - prevX, player.position.z - prevZ);
      const gameMinutes = clock.getTime().totalMinutes - timeBefore;
      const driving = mode.driving();
      const sitting = mode.sitting();
      if (gameMinutes > 0) {
        if (sitting) {
          g.needs.update(gameMinutes, { hungerOnly: true });
          g.sitter.applyEnergy(gameMinutes);
        } else {
          g.needs.update(gameMinutes, { moving: !driving && moved > 0.02 });
        }
      }
      if (!driving && moved > 0.02) {
        g.skills.addWalk(moved);
        if (g.stats) g.stats.addWalk(moved);
      }
      g.sfx.update(delta, {
        x: player.position.x,
        z: player.position.z,
        steps: stepSync ? (plants || []) : null,
        moved: (driving || sitting) ? 0 : moved,
        onGround: player.onGround,
        time: clock.getTime(),
        scene,
        indoor,
        snowy: !indoor && (g.weather.snowCover ? g.weather.snowCover() : 0) >= 0.25
      });
    }
    if (g.tvSet) g.tvSet.update(delta, { position: player.position, indoor: isInsideMainHouse(scene, player.position) });
    // "Doors swing at your pace": a door swings as fast as you were moving when you pushed it.
    const doorThuds = updateDoors(scene.userData.doors, delta, {
      pushSpeed: charPrefs.doorPush !== false && delta > 0
        ? Math.hypot(player.position.x - prevX, player.position.z - prevZ) / delta
        : null
    });
    if (doorThuds.length) g.sfx.play('door-thud');
    updatePickups(scene.userData.interactables, delta);
    const time = clock.getTime();
    const titleOpen = g.title.isOpen();
    // On the title screen the backdrop lights to the player's real clock.
    const localClock = titleOpen ? new Date() : null;
    const lightingMinutes = localClock ? localClock.getHours() * 60 + localClock.getMinutes() : time.minutes;
    g.dayNight.update(delta, localClock ? { ...time, minutes: lightingMinutes } : time);
    const sky = scene.getObjectByName('sky');
    if (sky) {
      if (g.camera) sky.position.copy(g.camera.position);
      if (sky.material?.uniforms) {
        if (sky.material.uniforms.time) sky.material.uniforms.time.value += delta;
        if (sky.material.uniforms.cloudCover) {
          const cover = g.weather.cloudAmount ? g.weather.cloudAmount() : 0.36;
          sky.material.uniforms.cloudCover.value += (cover - sky.material.uniforms.cloudCover.value) * Math.min(1, delta * 0.8);
        }
      }
    }
    scene.userData.skyEnvMap?.update(g.dayNight.lastSample, performance.now() * 0.001);
    updateWetSurfaces(scene, rain, g.weather.snowCover ? g.weather.snowCover() : 0);
    updateHouseWindows(lightingMinutes);
    scene.userData.ambientParticles?.update(delta, { playerPos: player.position, minutes: lightingMinutes, rain });
    const weatherGround = charPrefs.weatherGround !== false;
    scene.userData.groundFoliage?.update(delta, {
      playerPos: player.position,
      rain,
      snow: weatherGround && g.weather.snowCover ? g.weather.snowCover() : 0
    });
    scene.userData.livingWorld?.update(delta, {
      minutes: lightingMinutes,
      rain,
      puddlesDry: weatherGround,
      car: g.car?.object || null,
      driving: mode.driving(),
      tvOn: !!g.tvSet?.isOn?.()
    });
    scene.userData.valleyGraphics?.update(delta, { playerPos: player.position, minutes: lightingMinutes, rain });
    scene.userData.traffic?.update(delta, {
      minutes: lightingMinutes,
      rain,
      playerPos: player.position,
      playerCar: g.car?.object || null,
      opening: titleOpen || !!g.dayOne?.opening
    });
    g.car?.object?.userData?.updateHeadlights?.(lightingMinutes, rain, mode.driving());
    scene.userData.frontYard?.update(time.totalMinutes);
    scene.userData.houseUpgrades?.update?.(delta);
    scene.userData.streetlights.update(lightingMinutes, rain);
    scene.userData.park.update(lightingMinutes, delta, g.dayNight.lastSample);
    scene.userData.cornerShop?.userData.updateFrontage?.(lightingMinutes);
    scene.userData.clinic?.userData.updateLighting?.(lightingMinutes);
    scene.userData.gasStation?.userData.updateLighting?.(lightingMinutes);
    scene.userData.gasStation?.userData.update?.(delta);
    scene.userData.lightPool?.update(player.position);
    g.prompt.update();
    g.minimap.update(delta);
    g.dayOne.update();
    if (titleOpen) {
      g.drawTitleBackdrop(delta);
    } else if (!g.dayOne.draw(delta, g.view.draw)) {
      const driving = mode.driving();
      const thirdDriving = driving && isThirdNow;
      g.cabin.update({ visible: driving && !thirdDriving, speed: g.car.getSpeed(), steer: g.car.getSteer(),
        fuel: g.car.fuel.get() / FUEL.TANK, boxes: g.dayOne.stage === 'realtor',
        clock: `${String(Math.floor(time.minutes / 60)).padStart(2, '0')}:${String(Math.floor(time.minutes % 60)).padStart(2, '0')}` });
      if (driving && !thirdDriving && !g.phone.isOpen()) g.actions.drive(g.cabin.grips);
      g.cutscene?.update?.(delta);
      g.presentation.draw(g.view.draw);
    }
    g.debug.update();
  }
  frame();

  // Auto-save every 10 seconds
  setInterval(() => {
    if (mode.started()) g.save();
  }, 10000);
}
