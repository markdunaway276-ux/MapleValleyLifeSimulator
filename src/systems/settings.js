/**
 * Device settings (not part of a save slot): look sensitivity, invert look,
 * field of view, sound volumes, graphics quality and character behaviour
 * (walk up to things, reach for them, look around, feet on the ground,
 * footsteps on the beat, weight when starting and stopping). Stored in localStorage
 * like mute and the display settings (display.js), so they follow the device,
 * not the save.
 */

export const SETTINGS_KEY = 'mapleValleyLife_settings';
export const QUALITY_LEVELS = Object.freeze(['auto', 'low', 'medium', 'high']);

export const SETTINGS_DEFAULTS = Object.freeze({
  sensitivity: 1,
  touchLookSpeed: 1.6,
  invertY: false,
  fov: 70,
  volume: Object.freeze({ master: 1, effects: 1, ambience: 1 }),
  quality: 'auto',
  // How your character moves around what you use. Each can be turned off.
  character: Object.freeze({
    walkUp: true, handReach: true, headLook: true,
    groundFeet: true, syncedSteps: true, bodyWeight: true,
    // Third-person camera: slide in at walls, swap to the open shoulder; which shoulder (Q).
    cameraSlide: true, autoShoulder: true, leftShoulder: false,
    // Round 4 motions.
    turnSteps: true, jumpPose: true, sitMotion: true, idleFidgets: true, moods: true,
    // Round 5: the world reacts to you.
    rustle: true, splashes: true, footprints: true, doorPush: true,
    // Snow covers fallen leaves and grass; puddles dry slowly after rain.
    weatherGround: true
  })
});

export const CHARACTER_OPTIONS = Object.freeze(['walkUp', 'handReach', 'headLook', 'groundFeet', 'syncedSteps', 'bodyWeight', 'cameraSlide', 'autoShoulder', 'leftShoulder', 'turnSteps', 'jumpPose', 'sitMotion', 'idleFidgets', 'moods', 'rustle', 'splashes', 'footprints', 'doorPush', 'weatherGround']);

const clamp = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

export function normalizeSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const v = s.volume && typeof s.volume === 'object' ? s.volume : {};
  const c = s.character && typeof s.character === 'object' ? s.character : {};
  const D = SETTINGS_DEFAULTS;
  return {
    sensitivity: clamp(s.sensitivity, 0.2, 3, D.sensitivity),
    touchLookSpeed: clamp(s.touchLookSpeed ?? D.touchLookSpeed, 0.5, 3, D.touchLookSpeed),
    invertY: !!s.invertY,
    fov: clamp(s.fov, 50, 100, D.fov),
    volume: {
      master: clamp(v.master, 0, 1, D.volume.master),
      effects: clamp(v.effects, 0, 1, D.volume.effects),
      ambience: clamp(v.ambience, 0, 1, D.volume.ambience)
    },
    quality: QUALITY_LEVELS.includes(s.quality) ? s.quality : D.quality,
    character: Object.fromEntries(CHARACTER_OPTIONS.map((k) => [k, typeof c[k] === 'boolean' ? c[k] : D.character[k]]))
  };
}

function defaultStorage() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export function readSettings(storage = defaultStorage()) {
  try {
    const raw = storage && storage.getItem(SETTINGS_KEY);
    return normalizeSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeSettings(null);
  }
}

/**
 * Renderer quality for a level. 'auto' keeps the old per-device choice
 * (phones: no shadows or post; desktops: both).
 */
export function qualityFor(level, isMobile, dpr = 1) {
  const d = Math.max(1, Number(dpr) || 1);
  switch (level) {
    case 'low': return { shadows: false, post: false, pixelRatio: 1, far: 60 };
    case 'medium': return { shadows: false, post: true, pixelRatio: Math.min(d, 1.5), far: 90 };
    case 'high': return { shadows: true, post: true, pixelRatio: Math.min(d, 2), far: 120 };
    default: return isMobile
      ? { shadows: false, post: false, pixelRatio: Math.min(d, 1.5), far: 60 }
      : { shadows: true, post: true, pixelRatio: Math.min(d, 2), far: 120 };
  }
}

export function createSettings({ storage = defaultStorage() } = {}) {
  let settings = readSettings(storage);
  const listeners = new Set();

  function get() {
    return { ...settings, volume: { ...settings.volume }, character: { ...settings.character } };
  }

  function set(patch = {}) {
    const next = { ...settings, ...patch };
    if (patch.volume) next.volume = { ...settings.volume, ...patch.volume };
    if (patch.character) next.character = { ...settings.character, ...patch.character };
    settings = normalizeSettings(next);
    try { if (storage) storage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* full or blocked */ }
    listeners.forEach((fn) => fn(get()));
    return get();
  }

  return {
    get,
    set,
    reset: () => set({ ...SETTINGS_DEFAULTS, volume: { ...SETTINGS_DEFAULTS.volume }, character: { ...SETTINGS_DEFAULTS.character } }),
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  };
}
