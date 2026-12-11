/**
 * "Step up to it": when you use something from a little way off, the
 * character walks the last metre or two to a good spot (in front of the door
 * handle, an arm's length from the button) and then acts.
 *
 * It drives the normal walk through player.autoMove, so collisions, footsteps
 * and the walk animation all behave as if you had pressed W. Any movement key
 * or stick input cancels it (you stay in control), as does a menu or the car.
 * Stuck against something, or taking too long: it acts from where it got to.
 */

/** Metres per second for the step (a calm walk; slows as it arrives). */
export const APPROACH_SPEED = 2.4;
/** Close enough to the spot. */
export const ARRIVE_DISTANCE = 0.07;
/** Give up waiting and act after this long (seconds). */
export const APPROACH_TIMEOUT = 1.6;
/** No real progress for this long (seconds) counts as stuck. */
const STUCK_TIME = 0.25;

export function hasMoveInput(player) {
  if (!player) return false;
  const k = player.keys || {};
  if (k.forward || k.back || k.left || k.right || k.jump) return true;
  return Math.abs(player.joystickX || 0) > 0.1 || Math.abs(player.joystickY || 0) > 0.1;
}

/**
 * Can you walk straight from `from` to `to` (XZ) without bumping into
 * anything? Checked every 15 cm with the player's radius; the starting spot
 * itself is skipped (you might be brushing a wall already).
 */
export function pathIsClear(world, from, to, radius = 0.3) {
  if (!world || typeof world.overlaps !== 'function') return true;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(len / 0.15));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (world.overlaps(from.x + dx * t, from.z + dz * t, radius)) return false;
  }
  return true;
}

export function createApproach({ player, canContinue = () => true } = {}) {
  let job = null; // { stand, onArrive, onCancel, elapsed, best, stuckFor }

  function clear() {
    if (player) player.autoMove = null;
    job = null;
  }

  /** Begin stepping to `stand` ({x, z}); onArrive runs once when there (or stuck / timed out). */
  function start(stand, { onArrive = null, onCancel = null } = {}) {
    if (job) cancel();
    if (!player || !stand || !Number.isFinite(stand.x) || !Number.isFinite(stand.z)) return false;
    job = { stand: { x: stand.x, z: stand.z }, onArrive, onCancel, elapsed: 0, best: Infinity, stuckFor: 0 };
    return true;
  }

  function finish() {
    const done = job && job.onArrive;
    clear();
    if (typeof done === 'function') done();
  }

  function cancel() {
    const cb = job && job.onCancel;
    clear();
    if (typeof cb === 'function') cb();
  }

  /** Call once a frame before player.update. Returns true while stepping. */
  function update(delta) {
    if (!job) return false;
    const dt = Math.max(0, Math.min(0.1, Number(delta) || 0));
    if (hasMoveInput(player) || !canContinue()) { cancel(); return false; }
    job.elapsed += dt;
    const dx = job.stand.x - player.position.x;
    const dz = job.stand.z - player.position.z;
    const remaining = Math.hypot(dx, dz);
    if (remaining <= ARRIVE_DISTANCE || job.elapsed >= APPROACH_TIMEOUT) { finish(); return false; }
    if (remaining < job.best - 0.01) { job.best = remaining; job.stuckFor = 0; }
    else job.stuckFor += dt;
    if (job.stuckFor >= STUCK_TIME) { finish(); return false; }
    // Ease into the spot so the stop is soft and the overshoot tiny.
    const speed = Math.min(APPROACH_SPEED, Math.max(0.7, remaining * 4.5));
    player.autoMove = { x: dx / remaining, z: dz / remaining, speed };
    return true;
  }

  return {
    start,
    update,
    cancel,
    isActive: () => !!job,
    get target() { return job ? { ...job.stand } : null; }
  };
}
