/**
 * Where the third-person character glances: nearby people, the pet, passing
 * cars and the thing you could use right now. Pure logic (no three.js), so
 * the loop gathers candidates and the rig turns the head (playerRig.js
 * already clamps how far the neck turns).
 *
 * Behaviour: look at something for a couple of seconds, look ahead for a
 * moment, then maybe pick something else. A car keeps your eye while it
 * passes; something you can use keeps it while it is highlighted. Things
 * behind you are ignored, so the head never spins round.
 *
 * Candidates: { id, x, y, z, interest } with interest roughly 0..1
 * (a person you know is more interesting than a mailbox).
 */

export const ATTENTION = Object.freeze({
  /** Ignore things further than this (metres). */
  maxDistance: 14,
  /** Ignore things more than this far round from where the body faces (radians). */
  maxAngle: 1.75,
  /** Seconds a glance lasts (min, max). */
  dwell: [1.4, 3.0],
  /** Seconds of looking ahead between glances (min, max). */
  rest: [0.8, 2.6],
  /** Even something that holds the eye is let go after this long (seconds). */
  maxHold: 6
});

function wrapAngle(a) {
  let v = a;
  while (v > Math.PI) v -= Math.PI * 2;
  while (v < -Math.PI) v += Math.PI * 2;
  return v;
}

/** Score a candidate from the body at (x, z) facing `yaw`; 0 = ignore it. */
export function attentionScore(c, x, z, yaw) {
  if (!c) return 0;
  const dx = c.x - x;
  const dz = c.z - z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.4 || dist > ATTENTION.maxDistance) return 0;
  // Same convention as the rig: yaw 0 faces -z.
  const angle = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - yaw));
  if (angle > ATTENTION.maxAngle) return 0;
  const interest = Math.max(0, Number(c.interest) || 0);
  const nearness = 1 / (1 + dist * 0.35);
  const inFront = 1 - (angle / ATTENTION.maxAngle) * 0.55;
  return interest * nearness * inFront;
}

export function createAttention({ random = Math.random } = {}) {
  let current = null;   // id being looked at
  let timer = 0;        // seconds left of the glance (looking) or the rest (not looking)
  let looking = false;
  let lookedFor = 0;
  const between = ([lo, hi]) => lo + (hi - lo) * random();

  function pick(candidates, x, z, yaw, avoidId) {
    let best = null;
    let bestScore = 0;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      // A little randomness so it is not always the same thing.
      const s = attentionScore(c, x, z, yaw) * (c.id === avoidId ? 0.35 : 1) * (0.75 + random() * 0.5);
      if (s > bestScore) { best = c; bestScore = s; }
    }
    return bestScore > 0.04 ? best : null;
  }

  /**
   * Advance by `delta` seconds. `body` is { x, z, yaw } of the character.
   * Returns the {x, y, z} to look at, or null to look ahead.
   */
  function update(delta, body, candidates = []) {
    const dt = Math.max(0, Number(delta) || 0);
    timer -= dt;
    const find = (id) => candidates.find((c) => c && c.id === id) || null;
    if (looking) {
      lookedFor += dt;
      const c = find(current);
      const stillThere = c && attentionScore(c, body.x, body.z, body.yaw) > 0;
      // Keep watching while it stays interesting (a passing car, a highlighted door).
      if (stillThere && (timer > 0 || (c.hold && lookedFor < ATTENTION.maxHold))) return { x: c.x, y: c.y, z: c.z };
      looking = false;
      timer = between(ATTENTION.rest);
      return null;
    }
    if (timer > 0) return null;
    const next = pick(candidates, body.x, body.z, body.yaw, current);
    if (!next) { timer = 0.5; return null; }
    current = next.id;
    looking = true;
    lookedFor = 0;
    timer = between(ATTENTION.dwell);
    return { x: next.x, y: next.y, z: next.z };
  }

  function reset() {
    current = null;
    looking = false;
    timer = 0;
  }

  return { update, reset, get current() { return looking ? current : null; } };
}
