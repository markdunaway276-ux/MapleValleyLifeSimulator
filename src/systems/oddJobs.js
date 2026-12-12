import * as THREE from 'three';
import { placeGltfProp } from '../world/modelProps.js';

/**
 * Weather- & Season-Reactive Neighbour Odd Jobs.
 *
 * Gives Maple Lane residents repeatable daily odd jobs that respond to live
 * weather — each with its own hands-on 3D mini-game in the live scene:
 *  - Snow Shoveling (Sam / June, snowy weather): clear 6 3D snowdrifts along the walk
 *  - Yard Cleanup (Walt / June, mild weather): bag 6 3D autumn leaf piles
 *  - Supply Haul Run (Vince / Dottie, any weather): carry 4 3D crates onto the loading pallet
 *  - Park & Street Sweep (Marcus / Hank, mild weather): pick up 5 3D litter items
 *
 * Capped at MAX_ODD_JOBS_PER_DAY (2) per in-game day so odd jobs stay fun
 * supplemental pocket money rather than replacing regular shifts, fishing,
 * gardening, or parcel delivery.
 */

export const MAX_ODD_JOBS_PER_DAY = 2;

export const ODD_JOBS = Object.freeze([
  {
    id: 'snow-shovel',
    title: 'Snow Shoveling',
    npcs: ['sam', 'june'],
    condition: 'snow',
    pay: 28,
    minutes: 35,
    energyCost: 14,
    fitnessXp: 10,
    friendship: 8,
    promptLine: 'Snow is piling up along the walk! Want to earn $28 clearing the 6 snowdrifts?',
    actionLabel: 'Start snow shoveling (+$28)',
    doneLine: "Awesome — clear those 6 drifts along the sidewalk and I've got $28 waiting for you!"
  },
  {
    id: 'yard-cleanup',
    title: 'Yard Cleanup',
    npcs: ['walt', 'june'],
    condition: 'mild',
    pay: 22,
    minutes: 30,
    energyCost: 12,
    fitnessXp: 8,
    friendship: 8,
    promptLine: 'Wind blew leaves and twigs all over the lot. Got a few minutes to bag up the 6 leaf piles for $22?',
    actionLabel: 'Start leaf cleanup (+$22)',
    doneLine: "Awesome — grab those 6 leaf piles scattered out around the lot and I'll hook you up with $22!"
  },
  {
    id: 'haul-run',
    title: 'Supply Haul Run',
    npcs: ['vince', 'dottie'],
    condition: 'any',
    pay: 32,
    minutes: 40,
    energyCost: 15,
    fitnessXp: 10,
    friendship: 10,
    promptLine: 'Got 4 heavy supply crates sitting out by the curb that need stacking on the loading pallet. Care to lend a hand for $32?',
    actionLabel: 'Start supply haul (+$32)',
    doneLine: "Appreciate it! Carry those 4 crates by the curb over to the wooden pallet and I'll pay you $32."
  },
  {
    id: 'litter-sweep',
    title: 'Park & Street Sweep',
    npcs: ['marcus', 'hank'],
    condition: 'mild',
    pay: 18,
    minutes: 20,
    energyCost: 8,
    fitnessXp: 6,
    friendship: 6,
    promptLine: 'Breeze scattered cups and flyers along the walk. Want to earn $18 picking up the 5 pieces of litter?',
    actionLabel: 'Start litter sweep (+$18)',
    doneLine: "Thanks! Grab those 5 stray pieces of litter along the path and I'll hand you $18."
  }
]);

const NPC_NAMES = Object.freeze({
  sam: 'Sam',
  june: 'June',
  walt: 'Walt',
  vince: 'Vince',
  dottie: 'Dottie',
  marcus: 'Marcus',
  hank: 'Hank'
});

const WALT_LEAF_SPOTS = Object.freeze([
  { x: -32.0, z: -4.6 },
  { x: -36.8, z: -4.5 },
  { x: -39.6, z: -5.0 },
  { x: -30.5, z: -7.2 },
  { x: -30.6, z: -9.8 },
  { x: -28.4, z: -4.8 }
]);

const JUNE_LEAF_SPOTS = Object.freeze([
  { x: -5.5, z: 12.2 },
  { x: -2.8, z: 12.5 },
  { x: 0.2, z: 12.1 },
  { x: 2.8, z: 12.6 },
  { x: -4.2, z: 13.8 },
  { x: 1.5, z: 13.7 }
]);

const SAM_SNOW_SPOTS = Object.freeze([
  { x: -12.2, z: -3.5 },
  { x: -10.8, z: -3.7 },
  { x: -9.4, z: -3.4 },
  { x: -8.0, z: -3.6 },
  { x: -6.6, z: -3.5 },
  { x: -5.2, z: -3.6 }
]);

const JUNE_SNOW_SPOTS = Object.freeze([
  { x: -6.5, z: 12.6 },
  { x: -4.5, z: 12.8 },
  { x: -2.5, z: 12.5 },
  { x: -0.5, z: 12.7 },
  { x: 1.5, z: 12.6 },
  { x: 3.3, z: 12.8 }
]);

const VINCE_HAUL_LAYOUT = Object.freeze({
  crates: [
    { x: 24.8, z: 12.1 },
    { x: 25.7, z: 12.1 },
    { x: 26.6, z: 12.1 },
    { x: 27.5, z: 12.1 }
  ],
  pallet: { x: 38.2, z: 13.1 }
});

const DOTTIE_HAUL_LAYOUT = Object.freeze({
  crates: [
    { x: 24.8, z: -3.2 },
    { x: 25.7, z: -3.2 },
    { x: 26.6, z: -3.2 },
    { x: 27.5, z: -3.2 }
  ],
  pallet: { x: 34.0, z: -5.1 }
});

const MARCUS_LITTER_SPOTS = Object.freeze([
  { x: 67.5, z: 15.0 },
  { x: 70.8, z: 16.5 },
  { x: 74.2, z: 14.8 },
  { x: 77.6, z: 16.8 },
  { x: 80.5, z: 15.2 }
]);

const HANK_LITTER_SPOTS = Object.freeze([
  { x: 44.5, z: -3.5 },
  { x: 47.0, z: -3.8 },
  { x: 49.5, z: -3.4 },
  { x: 52.0, z: -3.7 },
  { x: 54.5, z: -3.5 }
]);

function buildHighlightRing(color, innerR = 0.48, outerR = 0.54, opacity = 0.55) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(innerR, outerR, 24),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.018;
  return ring;
}

function buildLeafPileMesh(seed = 0) {
  const group = new THREE.Group();
  const palette = [0xc24922, 0xd97a26, 0xd49c2f, 0x9e381e, 0x8f5524, 0xe0a838];
  const mound = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: palette[seed % palette.length], roughness: 0.92 })
  );
  mound.scale.set(1.15, 0.42, 1.05);
  group.add(mound);

  const leafGeo = new THREE.CircleGeometry(0.085, 5);
  const twigMat = new THREE.MeshStandardMaterial({ color: 0x4f3824, roughness: 0.95 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + seed * 0.7;
    const r = 0.14 + (((i * 37 + seed * 13) % 100) / 100) * 0.36;
    const leaf = new THREE.Mesh(
      leafGeo,
      new THREE.MeshStandardMaterial({ color: palette[(i + seed) % palette.length], roughness: 0.85, side: THREE.DoubleSide })
    );
    leaf.rotation.set(-Math.PI / 2 + ((i % 3) - 1) * 0.25, a, (i % 4) * 0.2);
    leaf.position.set(Math.cos(a) * r, 0.03 + (1 - r / 0.55) * 0.14, Math.sin(a) * r);
    group.add(leaf);
  }
  for (let i = 0; i < 3; i++) {
    const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.28, 5), twigMat);
    twig.rotation.set(0.25, seed + i * 1.1, Math.PI / 2 - 0.15);
    twig.position.set((i - 1) * 0.14, 0.10, (i % 2 ? 0.1 : -0.1));
    group.add(twig);
  }
  group.add(buildHighlightRing(0xf5c85c, 0.48, 0.54, 0.55));

  // Tied brown kraft yard-waste bag (revealed when this pile is bagged)
  const bag = new THREE.Group();
  const kraftMat = new THREE.MeshStandardMaterial({ color: 0x8f6b47, roughness: 0.92 });
  const bagBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.44, 10), kraftMat);
  bagBody.position.y = 0.22;
  const bagTop = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 8), kraftMat);
  bagTop.position.y = 0.47;
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.012, 6, 12), new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 0.8 }));
  tie.rotation.x = Math.PI / 2;
  tie.position.y = 0.43;
  bag.add(bagBody, bagTop, tie);
  bag.visible = false;
  group.add(bag);

  group.userData.activeParts = group.children.filter((c) => c !== bag);
  group.userData.doneMesh = bag;
  return group;
}

function buildSnowDriftMesh(seed = 0) {
  const group = new THREE.Group();
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef6ff, roughness: 0.72, metalness: 0.04 });
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xd7ecff, roughness: 0.58, metalness: 0.06 });

  const mainDrift = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    snowMat
  );
  mainDrift.scale.set(1.25, 0.46, 0.92);
  mainDrift.rotation.y = (seed % 4) * 0.45;
  group.add(mainDrift);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + seed * 0.8;
    const clump = new THREE.Mesh(
      new THREE.SphereGeometry(0.18 + (i % 2) * 0.05, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
      i % 2 === 0 ? snowMat : iceMat
    );
    clump.scale.set(1.1, 0.55, 1.0);
    clump.position.set(Math.cos(a) * 0.32, 0.01, Math.sin(a) * 0.24);
    group.add(clump);
  }
  group.add(buildHighlightRing(0x7fd4ff, 0.52, 0.58, 0.6));

  // Cleared walkway patch with two small banked snow ridges along the edges
  const cleared = new THREE.Group();
  const ridgeGeo = new THREE.BoxGeometry(0.92, 0.09, 0.14);
  for (const side of [-1, 1]) {
    const ridge = new THREE.Mesh(ridgeGeo, snowMat);
    ridge.position.set(0, 0.045, side * 0.42);
    cleared.add(ridge);
  }
  const wetPatch = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 16),
    new THREE.MeshStandardMaterial({ color: 0x5c646d, roughness: 0.65, transparent: true, opacity: 0.55 })
  );
  wetPatch.rotation.x = -Math.PI / 2;
  wetPatch.position.y = 0.012;
  cleared.add(wetPatch);
  cleared.visible = false;
  group.add(cleared);

  group.userData.activeParts = group.children.filter((c) => c !== cleared);
  group.userData.doneMesh = cleared;
  return group;
}

function buildSupplyCrateMesh(withRing = true) {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xb68652, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x8a5f35, roughness: 0.9 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xd9c29c, roughness: 0.75 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.42), woodMat);
  body.position.y = 0.18;
  const topBand = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.44), trimMat);
  topBand.position.y = 0.34;
  const botBand = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.44), trimMat);
  botBand.position.y = 0.025;
  const label = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.01), tapeMat);
  label.position.set(0, 0.19, 0.212);
  const fallback = [body, topBand, botBand, label];
  group.add(...fallback);

  placeGltfProp({
    parent: group,
    url: './assets/models/props/wooden-crate.glb',
    targetHeight: 0.40,
    y: 0,
    hideOnLoad: fallback
  });

  if (withRing) {
    group.add(buildHighlightRing(0xf0a84b, 0.38, 0.44, 0.62));
  }
  return group;
}

function buildLoadingPalletMesh() {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b6743, roughness: 0.92 });
  const runnerMat = new THREE.MeshStandardMaterial({ color: 0x6b4d2f, roughness: 0.94 });
  const fallback = [];

  // 3 base runners
  for (const x of [-0.46, 0, 0.46]) {
    const runner = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.07, 1.05), runnerMat);
    runner.position.set(x, 0.035, 0);
    group.add(runner);
    fallback.push(runner);
  }
  // 5 deck slats
  for (let i = 0; i < 5; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.03, 0.16), woodMat);
    slat.position.set(0, 0.085, -0.42 + i * 0.21);
    group.add(slat);
    fallback.push(slat);
  }

  placeGltfProp({
    parent: group,
    url: './assets/models/props/wood-pallet.glb',
    targetHeight: 0.14,
    y: 0,
    rotY: Math.PI / 2,
    hideOnLoad: fallback
  });

  group.add(buildHighlightRing(0x5ee0a0, 0.78, 0.86, 0.65));

  // 4 pre-built crate slots arranged neatly 2x2 on the pallet deck (y = 0.14), revealed as you stack them
  const slotOffsets = [
    { x: -0.26, z: -0.22 },
    { x: 0.26, z: -0.22 },
    { x: -0.26, z: 0.22 },
    { x: 0.26, z: 0.22 }
  ];
  const stackedCrates = slotOffsets.map((off) => {
    const crate = buildSupplyCrateMesh(false);
    crate.position.set(off.x, 0.14, off.z);
    crate.visible = false;
    group.add(crate);
    return crate;
  });
  group.userData.stackedCrates = stackedCrates;
  return group;
}

function buildLitterItemMesh(seed = 0) {
  const group = new THREE.Group();
  const variant = seed % 3;

  if (variant === 0) {
    // Crushed soda can
    const canColors = [0xd64545, 0x3b7dd8, 0x3ba86b];
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.045, 0.13, 10),
      new THREE.MeshStandardMaterial({ color: canColors[seed % canColors.length], roughness: 0.35, metalness: 0.55 })
    );
    can.scale.set(1.15, 0.82, 0.78);
    can.rotation.set(Math.PI / 2 - 0.1, seed * 1.1, 0.35);
    can.position.y = 0.045;
    group.add(can);
  } else if (variant === 1) {
    // Tipped paper coffee cup + lid
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.038, 0.14, 10),
      new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.85 })
    );
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.049, 0.044, 0.05, 10),
      new THREE.MeshStandardMaterial({ color: 0x9b6b43, roughness: 0.9 })
    );
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.054, 0.018, 10),
      new THREE.MeshStandardMaterial({ color: 0x262629, roughness: 0.65 })
    );
    lid.position.y = 0.075;
    const cupGroup = new THREE.Group();
    cupGroup.add(cup, sleeve, lid);
    cupGroup.rotation.set(Math.PI / 2 - 0.08, seed * 0.9, 0.25);
    cupGroup.position.y = 0.05;
    group.add(cupGroup);
  } else {
    // Crumpled flyer / newspaper scrap
    const paper = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.075, 0),
      new THREE.MeshStandardMaterial({ color: 0xebe6d8, roughness: 0.92 })
    );
    paper.scale.set(1.3, 0.55, 1.1);
    paper.rotation.set(0.3, seed * 1.4, 0.2);
    paper.position.y = 0.04;
    group.add(paper);
  }

  group.add(buildHighlightRing(0x7be0a8, 0.28, 0.34, 0.6));
  return group;
}

export function createOddJobs({
  scene = null,
  getMinimap = null,
  getActions = null,
  clock = null,
  weather = null,
  needs = null,
  money = null,
  skills = null,
  friendship = null,
  sfx = null,
  toast = () => {},
  save = () => {}
} = {}) {
  const lastDoneDay = Object.create(null);
  let completedCount = 0;

  // Interactive 3D mini-game state (at most one active odd job at a time)
  let activeTask = null;
  // Shape:
  // {
  //   job, npcId, group,
  //   interactableIds: string[],
  //   done: number, total: number,
  //   carrying: boolean, // used by haul-run
  //   getHudText: () => string,
  //   getWaypoint: () => { id, name, x, z } | null,
  //   getReminder: () => string,
  //   borderColor: string
  // }
  let hudPill = null;

  function ensureHudPill() {
    if (typeof document === 'undefined') return null;
    if (!hudPill) {
      hudPill = document.createElement('div');
      hudPill.id = 'leaf-cleanup-hud';
      hudPill.className = 'hud-ui';
      hudPill.style.cssText = [
        'position:fixed;top:max(58px, env(safe-area-inset-top));left:50%;transform:translateX(-50%);',
        'z-index:42;display:none;align-items:center;gap:10px;padding:8px 16px;border-radius:999px;',
        'background:rgba(20,25,22,0.88);border:1px solid rgba(224,168,56,0.55);color:#f7f2e4;',
        'font:600 14px/1.2 system-ui,sans-serif;box-shadow:0 8px 22px rgba(0,0,0,0.38);backdrop-filter:blur(8px);'
      ].join('');
      document.body.appendChild(hudPill);
    }
    return hudPill;
  }

  function updateTaskHud() {
    const pill = ensureHudPill();
    if (!pill) return;
    if (!activeTask) {
      pill.style.display = 'none';
      return;
    }
    pill.style.borderColor = activeTask.borderColor || 'rgba(224,168,56,0.55)';
    pill.textContent = activeTask.getHudText();
    pill.style.display = 'flex';
  }

  function updateTaskWaypoint() {
    const minimap = typeof getMinimap === 'function' ? getMinimap() : null;
    if (!minimap || typeof minimap.setWaypoint !== 'function') return;
    if (!activeTask) {
      if (minimap.getWaypointId?.()?.startsWith?.('oddjob-')) minimap.setWaypoint(null);
      return;
    }
    const wp = activeTask.getWaypoint();
    if (wp) {
      minimap.setWaypoint({ id: wp.id, name: wp.name, position: () => ({ x: wp.x, z: wp.z }) });
    } else {
      minimap.setWaypoint(null);
    }
  }

  function clearActiveTaskWorld() {
    if (!activeTask) return;
    if (activeTask.carrying) {
      const actions = typeof getActions === 'function' ? getActions() : null;
      actions?.setCarry?.(null);
    }
    if (scene && activeTask.group) scene.remove(activeTask.group);
    if (scene && Array.isArray(scene.userData?.interactables)) {
      const ids = new Set(activeTask.interactableIds);
      scene.userData.interactables = scene.userData.interactables.filter((e) => !ids.has(e.id));
    }
    activeTask = null;
    updateTaskHud();
    updateTaskWaypoint();
  }

  function currentDay() {
    const t = clock?.getTime?.();
    return Math.max(1, Number(t?.day) | 0 || 1);
  }

  function jobsDoneToday() {
    const day = currentDay();
    let count = 0;
    for (const d of Object.values(lastDoneDay)) {
      if (d === day) count += 1;
    }
    return count;
  }

  function isSnowyWeather() {
    if (!weather) return false;
    const snowCover = typeof weather.snowCover === 'function' ? Number(weather.snowCover()) : 0;
    const snowfall = typeof weather.snowAmount === 'function' ? Number(weather.snowAmount()) : 0;
    const snap = typeof weather.get === 'function' ? weather.get() : null;
    // weather.get() reports Fahrenheit as `tempF`.
    const tempF = snap && typeof snap.tempF === 'number' ? snap.tempF : 60;
    return snowCover >= 0.15 || snowfall >= 0.1 || tempF <= 37;
  }

  function isAvailable(jobId) {
    const job = ODD_JOBS.find((j) => j.id === jobId);
    if (!job) return false;
    if (activeTask) return false;
    if (jobsDoneToday() >= MAX_ODD_JOBS_PER_DAY) return false;
    if (lastDoneDay[job.id] === currentDay()) return false;
    const snowy = isSnowyWeather();
    if (job.condition === 'snow' && !snowy) return false;
    if (job.condition === 'mild' && snowy) return false;
    return true;
  }

  function completeJob(job, npcId) {
    clock?.advance?.(job.minutes);
    needs?.add?.('energy', -job.energyCost);
    money?.add?.(job.pay, { category: 'Odd Job', label: job.title });
    skills?.addXp?.('fitness', job.fitnessXp);
    const targetNpc = npcId || job.npcs[0];
    if (targetNpc) friendship?.add?.(targetNpc, job.friendship);

    lastDoneDay[job.id] = currentDay();
    completedCount += 1;
    sfx?.play?.('pickup');
    toast(`${job.title} done! (+$${job.pay} · +${job.fitnessXp} Fitness XP)`);
    save?.();
    return true;
  }

  function scheduleClearTask() {
    if (typeof window !== 'undefined') {
      window.setTimeout(clearActiveTaskWorld, 4500);
    } else {
      clearActiveTaskWorld();
    }
  }

  function startSpotCleanupTask({
    job,
    npcId,
    spots,
    groupName,
    kind,
    idPrefix,
    buildMesh,
    verbPrompt,
    hudIcon,
    hudTitle,
    hudUnit,
    waypointName,
    borderColor,
    itemSingular,
    itemPlural,
    hideOnCollect = false
  }) {
    if (activeTask) return true;
    const group = new THREE.Group();
    group.name = groupName;
    const interactables = (scene.userData.interactables ??= []);
    const items = [];
    const interactableIds = [];
    const npcName = NPC_NAMES[npcId] || 'Your neighbour';

    spots.forEach((spot, idx) => {
      const id = `${idPrefix}-${idx}`;
      const mesh = buildMesh(idx);
      mesh.position.set(spot.x, 0.01, spot.z);
      group.add(mesh);

      const item = { id, x: spot.x, z: spot.z, collected: false, mesh };
      mesh.userData.getPrompt = (isMobile) => {
        const done = items.filter((p) => p.collected).length;
        return (isMobile ? 'Tap to ' : 'Press E to ') + `${verbPrompt} (${done + 1}/${items.length})`;
      };
      mesh.userData.interact = () => {
        if (item.collected) return false;
        item.collected = true;
        if (hideOnCollect) {
          mesh.visible = false;
        } else {
          for (const c of (mesh.userData.activeParts || [])) c.visible = false;
          if (mesh.userData.doneMesh) mesh.userData.doneMesh.visible = true;
        }
        sfx?.play?.('pickup');
        const done = items.filter((p) => p.collected).length;
        if (activeTask) activeTask.done = done;
        updateTaskHud();
        updateTaskWaypoint();
        if (done >= items.length) {
          completeJob(job, npcId);
          toast(`All ${items.length} ${itemPlural} cleared! ${npcName} paid you $${job.pay}!`);
          scheduleClearTask();
        } else {
          toast(`${hudTitle}: ${done}/${items.length} ${hudUnit}!`);
        }
        return 'pickUp';
      };

      interactables.push({
        id,
        kind,
        object: mesh,
        range: 2.2,
        getPoint: () => ({ x: spot.x, y: 0.25, z: spot.z }),
        enabled: () => !item.collected
      });
      interactableIds.push(id);
      items.push(item);
    });

    scene.add(group);
    activeTask = {
      job,
      npcId,
      group,
      interactableIds,
      done: 0,
      total: items.length,
      carrying: false,
      borderColor,
      getHudText: () => `${hudIcon} ${hudTitle}: ${activeTask.done} / ${items.length} ${hudUnit}`,
      getWaypoint: () => {
        const next = items.find((p) => !p.collected);
        return next ? { id: `oddjob-${idPrefix}-${next.id}`, name: waypointName, x: next.x, z: next.z } : null;
      },
      getReminder: () => {
        const rem = items.length - activeTask.done;
        return `Still ${rem} ${rem === 1 ? itemSingular : itemPlural} left — finish up and I've got your $${job.pay} ready!`;
      }
    };
    updateTaskHud();
    updateTaskWaypoint();
    toast(`${hudTitle} started! Clear all ${items.length} ${itemPlural} (+$${job.pay}).`);
    sfx?.play?.('click');
    return true;
  }

  function startHaulRun(job, npcId) {
    if (activeTask) return true;
    const layout = npcId === 'dottie' ? DOTTIE_HAUL_LAYOUT : VINCE_HAUL_LAYOUT;
    const npcName = NPC_NAMES[npcId] || 'Vince';
    const group = new THREE.Group();
    group.name = 'oddjob-haul-crates';
    const interactables = (scene.userData.interactables ??= []);
    const interactableIds = [];

    const crates = [];
    let stackedCount = 0;

    // Build wooden loading pallet (drop-off destination)
    const palletId = 'oddjob-haul-pallet';
    const palletMesh = buildLoadingPalletMesh();
    palletMesh.position.set(layout.pallet.x, 0.01, layout.pallet.z);
    group.add(palletMesh);

    palletMesh.userData.getPrompt = (isMobile) => {
      if (!activeTask?.carrying) return (isMobile ? 'Pick up a supply crate first' : 'Pick up a supply crate by the curb first');
      return (isMobile ? 'Tap to ' : 'Press E to ') + `stack supply crate (${stackedCount + 1}/${crates.length})`;
    };
    palletMesh.userData.interact = () => {
      if (!activeTask || !activeTask.carrying) return false;
      activeTask.carrying = false;
      const actions = typeof getActions === 'function' ? getActions() : null;
      actions?.setCarry?.(null);

      const stackedMeshes = palletMesh.userData.stackedCrates || [];
      if (stackedMeshes[stackedCount]) stackedMeshes[stackedCount].visible = true;
      stackedCount += 1;
      activeTask.done = stackedCount;
      sfx?.play?.('pickup');
      updateTaskHud();
      updateTaskWaypoint();

      if (stackedCount >= crates.length) {
        completeJob(job, npcId);
        toast(`All ${crates.length} supply crates stacked! ${npcName} paid you $${job.pay}!`);
        scheduleClearTask();
      } else {
        toast(`Stacked crate ${stackedCount}/${crates.length} on the pallet!`);
      }
      return 'setBoxDown';
    };

    interactables.push({
      id: palletId,
      kind: 'haul-pallet',
      object: palletMesh,
      range: 2.3,
      getPoint: () => ({ x: layout.pallet.x, y: 0.3, z: layout.pallet.z }),
      enabled: () => Boolean(activeTask && activeTask.carrying)
    });
    interactableIds.push(palletId);

    // Build 4 pickup crates near the curb
    layout.crates.forEach((spot, idx) => {
      const id = `oddjob-haul-crate-${idx}`;
      const mesh = buildSupplyCrateMesh(true);
      mesh.position.set(spot.x, 0.01, spot.z);
      group.add(mesh);

      const crate = { id, x: spot.x, z: spot.z, picked: false, mesh };
      mesh.userData.getPrompt = (isMobile) =>
        (isMobile ? 'Tap to ' : 'Press E to ') + `pick up supply crate (${stackedCount + 1}/${crates.length})`;
      mesh.userData.interact = () => {
        if (!activeTask || crate.picked || activeTask.carrying) return false;
        crate.picked = true;
        mesh.visible = false;
        activeTask.carrying = true;
        const actions = typeof getActions === 'function' ? getActions() : null;
        actions?.setCarry?.('box');
        sfx?.play?.('pickup');
        updateTaskHud();
        updateTaskWaypoint();
        toast('Carry the crate over to the wooden loading pallet!');
        return 'liftBox';
      };

      interactables.push({
        id,
        kind: 'haul-crate',
        object: mesh,
        range: 2.2,
        getPoint: () => ({ x: spot.x, y: 0.25, z: spot.z }),
        enabled: () => Boolean(activeTask && !crate.picked && !activeTask.carrying)
      });
      interactableIds.push(id);
      crates.push(crate);
    });

    scene.add(group);
    activeTask = {
      job,
      npcId,
      group,
      interactableIds,
      done: 0,
      total: crates.length,
      carrying: false,
      borderColor: 'rgba(240,168,75,0.62)',
      getHudText: () =>
        activeTask.carrying
          ? `📦 Carry crate to the loading pallet (${activeTask.done} / ${crates.length})`
          : `📦 Supply Haul: ${activeTask.done} / ${crates.length} crates stacked`,
      getWaypoint: () => {
        if (activeTask.carrying) {
          return { id: 'oddjob-haul-pallet', name: 'Loading Pallet', x: layout.pallet.x, z: layout.pallet.z };
        }
        const next = crates.find((c) => !c.picked);
        return next ? { id: `oddjob-${next.id}`, name: 'Supply Crate', x: next.x, z: next.z } : null;
      },
      getReminder: () => {
        const rem = crates.length - activeTask.done;
        return `Still ${rem} supply ${rem === 1 ? 'crate' : 'crates'} to stack on the pallet — I'll hand you $${job.pay} as soon as they're up!`;
      }
    };
    updateTaskHud();
    updateTaskWaypoint();
    toast(`Supply haul started! Carry all ${crates.length} crates to the loading pallet (+$${job.pay}).`);
    sfx?.play?.('click');
    return true;
  }

  function runJob(jobId, npcId = null) {
    const job = ODD_JOBS.find((j) => j.id === jobId);
    if (!job || !isAvailable(jobId)) return false;

    const energy = needs && typeof needs.get === 'function' ? Number(needs.get('energy')) : 100;
    if (Number.isFinite(energy) && energy < job.energyCost) {
      toast('Too tired for an odd job — grab a coffee or rest first.');
      sfx?.play?.('click');
      return false;
    }

    const targetNpc = npcId || job.npcs[0];

    // In the live 3D scene, each odd job launches its hands-on 3D mini-game!
    if (scene) {
      if (job.id === 'yard-cleanup') {
        return startSpotCleanupTask({
          job,
          npcId: targetNpc,
          spots: targetNpc === 'june' ? JUNE_LEAF_SPOTS : WALT_LEAF_SPOTS,
          groupName: 'oddjob-leaf-piles',
          kind: 'leaf-pile',
          idPrefix: 'oddjob-leaf-pile',
          buildMesh: buildLeafPileMesh,
          verbPrompt: 'bag leaf pile',
          hudIcon: '🍁',
          hudTitle: 'Leaf Cleanup',
          hudUnit: 'piles bagged',
          waypointName: 'Leaf pile',
          borderColor: 'rgba(224,168,56,0.58)',
          itemSingular: 'leaf pile',
          itemPlural: 'leaf piles'
        });
      }
      if (job.id === 'snow-shovel') {
        return startSpotCleanupTask({
          job,
          npcId: targetNpc,
          spots: targetNpc === 'june' ? JUNE_SNOW_SPOTS : SAM_SNOW_SPOTS,
          groupName: 'oddjob-snow-drifts',
          kind: 'snow-drift',
          idPrefix: 'oddjob-snow-drift',
          buildMesh: buildSnowDriftMesh,
          verbPrompt: 'shovel snowdrift',
          hudIcon: '❄️',
          hudTitle: 'Snow Shoveling',
          hudUnit: 'drifts cleared',
          waypointName: 'Snowdrift',
          borderColor: 'rgba(127,212,255,0.62)',
          itemSingular: 'snowdrift',
          itemPlural: 'snowdrifts'
        });
      }
      if (job.id === 'haul-run') {
        return startHaulRun(job, targetNpc);
      }
      if (job.id === 'litter-sweep') {
        return startSpotCleanupTask({
          job,
          npcId: targetNpc,
          spots: targetNpc === 'hank' ? HANK_LITTER_SPOTS : MARCUS_LITTER_SPOTS,
          groupName: 'oddjob-litter-items',
          kind: 'litter-item',
          idPrefix: 'oddjob-litter',
          buildMesh: buildLitterItemMesh,
          verbPrompt: 'pick up litter',
          hudIcon: '♻️',
          hudTitle: 'Park & Street Sweep',
          hudUnit: 'picked up',
          waypointName: 'Litter',
          borderColor: 'rgba(123,224,168,0.58)',
          itemSingular: 'piece of litter',
          itemPlural: 'pieces of litter',
          hideOnCollect: true
        });
      }
    }

    return completeJob(job, targetNpc);
  }

  function pageFor(npcId) {
    const id = String(npcId || '').toLowerCase();
    if (activeTask && activeTask.npcId === id && activeTask.done < activeTask.total) {
      return { lines: [activeTask.getReminder()] };
    }
    for (let i = 0; i < ODD_JOBS.length; i++) {
      const job = ODD_JOBS[i];
      if (!job.npcs.includes(id)) continue;
      if (!isAvailable(job.id)) continue;
      return {
        lines: [job.promptLine],
        action: {
          label: job.actionLabel,
          run: () => runJob(job.id, id)
        },
        response: [job.doneLine]
      };
    }
    return null;
  }

  function serialize() {
    return {
      completedCount,
      lastDoneDay: { ...lastDoneDay }
    };
  }

  function apply(data) {
    const src = data?.oddJobs;
    if (!src || typeof src !== 'object') return;
    completedCount = Math.max(0, Number(src.completedCount) | 0);
    if (src.lastDoneDay && typeof src.lastDoneDay === 'object') {
      for (const [k, v] of Object.entries(src.lastDoneDay)) {
        lastDoneDay[k] = Number(v) | 0;
      }
    }
  }

  return {
    jobs: ODD_JOBS,
    maxPerDay: MAX_ODD_JOBS_PER_DAY,
    isSnowyWeather,
    isAvailable,
    jobsDoneToday,
    runJob,
    pageFor,
    serialize,
    apply,
    getActiveCleanup: () => activeTask ? {
      jobId: activeTask.job.id,
      npcId: activeTask.npcId,
      done: activeTask.done,
      total: activeTask.total,
      carrying: activeTask.carrying
    } : null,
    getStats: () => ({
      completedCount,
      doneToday: jobsDoneToday(),
      maxPerDay: MAX_ODD_JOBS_PER_DAY,
      lastDoneDay: { ...lastDoneDay }
    })
  };
}
