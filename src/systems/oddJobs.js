import * as THREE from 'three';

/**
 * Weather- & Season-Reactive Neighbour Odd Jobs.
 *
 * Gives Maple Lane residents repeatable daily odd jobs that respond to live
 * weather (snow shoveling during cold/snowy spells, interactive 3D leaf-bagging
 * yard cleanup in mild weather, and pickup haul runs for Vince & Dottie).
 */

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
    promptLine: 'Snow is piling up along the walk! Want to earn $28 helping me shovel it clear?',
    actionLabel: 'Shovel walkway (+$28 · 35m)',
    doneLine: "Whew, that looks ten times safer! Here's $28 — appreciate the muscle."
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
    promptLine: 'Got heavy supply crates sitting out back that need hauling. Care to lend a hand for $32?',
    actionLabel: 'Haul supply crates (+$32 · 40m)',
    doneLine: "That saved my back! Here's $32 — swing by tomorrow if you want another run."
  }
]);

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

function buildLeafPileMesh(seed = 0) {
  const group = new THREE.Group();
  const palette = [0xc24922, 0xd97a26, 0xd49c2f, 0x9e381e, 0x8f5524, 0xe0a838];
  // Mound base of packed autumn leaves
  const mound = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: palette[seed % palette.length], roughness: 0.92 })
  );
  mound.scale.set(1.15, 0.42, 1.05);
  group.add(mound);

  // Scattered overlapping 3D maple leaves & small twigs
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
  // Subtle warm golden ring so piles are easy to spot on grass or gravel
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.48, 0.54, 24),
    new THREE.MeshBasicMaterial({ color: 0xf5c85c, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.015;
  group.add(ring);

  // Tied brown kraft yard-waste bag (revealed when this pile is bagged!)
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

  group.userData.moundParts = group.children.filter((c) => c !== bag);
  group.userData.bagMesh = bag;
  return group;
}

export function createOddJobs({
  scene = null,
  getMinimap = null,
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

  // Interactive 3D leaf-cleanup mini-game state
  let activeCleanup = null; // { npcId, piles: [{ id, x, z, collected, mesh }], group }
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

  function updateCleanupHud() {
    const pill = ensureHudPill();
    if (!pill) return;
    if (!activeCleanup) {
      pill.style.display = 'none';
      return;
    }
    const done = activeCleanup.piles.filter((p) => p.collected).length;
    const total = activeCleanup.piles.length;
    pill.textContent = `🍁 Leaf Cleanup: ${done} / ${total} piles bagged`;
    pill.style.display = 'flex';
  }

  function updateCleanupWaypoint() {
    const minimap = typeof getMinimap === 'function' ? getMinimap() : null;
    if (!minimap || typeof minimap.setWaypoint !== 'function') return;
    if (!activeCleanup) {
      if (minimap.getWaypointId?.()?.startsWith?.('oddjob-leaf-')) minimap.setWaypoint(null);
      return;
    }
    const next = activeCleanup.piles.find((p) => !p.collected);
    if (next) {
      minimap.setWaypoint({ id: 'oddjob-leaf-' + next.id, name: 'Leaf pile', position: () => ({ x: next.x, z: next.z }) });
    } else {
      minimap.setWaypoint(null);
    }
  }

  function clearCleanupWorld() {
    if (!activeCleanup) return;
    if (scene && activeCleanup.group) scene.remove(activeCleanup.group);
    if (scene && Array.isArray(scene.userData?.interactables)) {
      const ids = new Set(activeCleanup.piles.map((p) => p.id));
      scene.userData.interactables = scene.userData.interactables.filter((e) => !ids.has(e.id));
    }
    activeCleanup = null;
    updateCleanupHud();
    updateCleanupWaypoint();
  }

  function currentDay() {
    const t = clock?.getTime?.();
    return Math.max(1, Number(t?.day) | 0 || 1);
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

  function startLeafCleanup(job, npcId) {
    if (activeCleanup) return true;
    const spots = npcId === 'june' ? JUNE_LEAF_SPOTS : WALT_LEAF_SPOTS;
    const group = new THREE.Group();
    group.name = 'oddjob-leaf-piles';
    const interactables = (scene.userData.interactables ??= []);
    const piles = [];

    spots.forEach((spot, idx) => {
      const id = `oddjob-leaf-pile-${idx}`;
      const mesh = buildLeafPileMesh(idx);
      mesh.position.set(spot.x, 0.01, spot.z);
      group.add(mesh);

      const pile = { id, x: spot.x, z: spot.z, collected: false, mesh };
      mesh.userData.getPrompt = (isMobile) => {
        const done = piles.filter((p) => p.collected).length;
        return (isMobile ? 'Tap to ' : 'Press E to ') + `bag leaf pile (${done + 1}/${piles.length})`;
      };
      mesh.userData.interact = () => {
        if (pile.collected) return false;
        pile.collected = true;
        for (const c of mesh.userData.moundParts) c.visible = false;
        mesh.userData.bagMesh.visible = true;
        sfx?.play?.('pickup');
        const done = piles.filter((p) => p.collected).length;
        updateCleanupHud();
        updateCleanupWaypoint();
        if (done >= piles.length) {
          completeJob(job, npcId);
          toast(`All ${piles.length} leaf piles bagged! ${npcId === 'june' ? 'June' : 'Walt'} paid you $${job.pay}!`);
          if (typeof window !== 'undefined') {
            window.setTimeout(clearCleanupWorld, 4500);
          } else {
            clearCleanupWorld();
          }
        } else {
          toast(`Bagged leaf pile ${done}/${piles.length}!`);
        }
        return 'pickUp';
      };

      const entry = {
        id,
        kind: 'leaf-pile',
        object: mesh,
        range: 2.2,
        getPoint: () => ({ x: spot.x, y: 0.25, z: spot.z }),
        enabled: () => !pile.collected
      };
      interactables.push(entry);
      piles.push(pile);
    });

    scene.add(group);
    activeCleanup = { npcId, piles, group };
    updateCleanupHud();
    updateCleanupWaypoint();
    toast(`Leaf cleanup started! Bag all ${piles.length} leaf piles around the lot (+$${job.pay}).`);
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

    // In the live 3D scene, Yard Cleanup launches the hands-on 3D leaf-bagging mini-game!
    if (job.id === 'yard-cleanup' && scene) {
      return startLeafCleanup(job, npcId || job.npcs[0]);
    }

    return completeJob(job, npcId);
  }

  function pageFor(npcId) {
    const id = String(npcId || '').toLowerCase();
    if (activeCleanup && activeCleanup.npcId === id) {
      const remaining = activeCleanup.piles.filter((p) => !p.collected).length;
      if (remaining > 0) {
        return {
          lines: [`Still ${remaining} leaf ${remaining === 1 ? 'pile' : 'piles'} left out on the lot — bag them up and I've got your $22 ready!`]
        };
      }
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
    isSnowyWeather,
    isAvailable,
    runJob,
    pageFor,
    serialize,
    apply,
    getActiveCleanup: () => activeCleanup ? {
      npcId: activeCleanup.npcId,
      done: activeCleanup.piles.filter((p) => p.collected).length,
      total: activeCleanup.piles.length
    } : null,
    getStats: () => ({ completedCount, lastDoneDay: { ...lastDoneDay } })
  };
}
