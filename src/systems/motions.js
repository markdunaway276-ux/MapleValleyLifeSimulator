/**
 * Round 4 — new motions for the player's body, as small timing machines. Each one only
 * says *how much* of a pose to show this frame (0..1 weights and phases); the rig
 * (world/playerRig.js) turns those into bone rotations on top of the animation clips.
 * No three.js here, so it is easy to test.
 *
 *  - Turn steps: the feet step around when the body turns on the spot instead of gliding.
 *  - Jump: legs tuck in the air and arms lift; a squat on landing, deeper after a bigger fall.
 *  - Sit / stand: lean forward and lower into a seat with hands on the thighs; lean and push
 *    up when getting out.
 *  - Idles and moods: after standing still for a while, a small fidget (shift weight, check
 *    the time, stretch, roll the neck, look around), picked by how you feel: tired yawns,
 *    hungry rubs the tummy, grubby scratches the head, all-good bounces a little.
 */

export const MOTION = Object.freeze({
  // Turn steps
  turnStart: 0.9,        // rad/s of body turn that starts stepping
  stepAngle: 0.55,       // rad of body turn per step
  stepMinTime: 0.22,     // s, the quickest a step can be
  // Jump
  minAirTime: 0.16,      // s in the air before it counts as a jump/fall (curbs, stairs don't)
  landTime: 0.42,        // s of the landing squat
  // Sit / stand
  sitTime: 0.85,
  standTime: 0.7,
  // Idles
  firstIdle: [6, 10],    // s standing still before the first fidget (random in range)
  nextIdle: [9, 16],     // s between fidgets
  fade: 0.35             // s to ease a fidget in and out
});

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t, a = 0, b = 1) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

// ---------------------------------------------------------------------------------------

/**
 * Steps while turning on the spot. update() returns the lift of each foot (0..1) and a
 * small lead for the head into the turn.
 */
export function createTurnSteps() {
  let phase = 1;      // 0..1 within the current step; 1 = no step under way
  let foot = 'L';     // the foot stepping now
  let dir = 0;        // -1 / +1 turn direction
  let budget = 0;     // turn (rad) not yet covered by a step
  let lead = 0;
  const out = { liftL: 0, liftR: 0, lead: 0, active: false };

  return {
    update(dt, { turnRate = 0, moving = false, blocked = false } = {}) {
      const rate = Number(turnRate) || 0;
      const turning = !moving && !blocked && Math.abs(rate) > MOTION.turnStart;
      if (turning) {
        budget += Math.abs(rate) * dt;
        if (phase >= 1) {
          // Start a step: the foot on the side of the turn goes first (turning left, +yaw,
          // the left foot opens), then the feet alternate.
          const newDir = Math.sign(rate);
          if (newDir !== dir) foot = newDir > 0 ? 'L' : 'R';
          dir = newDir;
          phase = 0;
        }
      } else if (moving || blocked) {
        budget = 0;
      }
      if (phase < 1) {
        // A step lasts as long as the turn it covers: no quicker than stepMinTime, and a step
        // left unfinished when the turn stops still completes within 0.6 s.
        const speed = Math.max(1 / 0.6, Math.min(1 / MOTION.stepMinTime, Math.abs(rate) / MOTION.stepAngle));
        phase = Math.min(1, phase + dt * speed);
        if (phase >= 1) {
          budget = Math.max(0, budget - MOTION.stepAngle);
          foot = foot === 'L' ? 'R' : 'L';
          // Keep stepping while there is turn left to cover.
          if (budget > MOTION.stepAngle * 0.35 && !moving && !blocked) phase = 0;
          else budget = 0;
        }
      }
      const lift = phase < 1 ? Math.sin(phase * Math.PI) : 0;
      out.liftL = foot === 'L' ? lift : 0;
      out.liftR = foot === 'R' ? lift : 0;
      lead += ((turning ? Math.max(-0.35, Math.min(0.35, rate * 0.12)) : 0) - lead) * ease(8, dt);
      out.lead = lead;
      out.active = phase < 1;
      return out;
    },
    reset() { phase = 1; budget = 0; lead = 0; }
  };
}

// ---------------------------------------------------------------------------------------

/**
 * Jump and landing. update() takes whether the player is in the air and their vertical
 * speed (m/s, up positive) and returns:
 *  - tuck: knees up in the air (most at the top of the jump),
 *  - arms: arms lift for balance,
 *  - land: the landing squat (0..1), deeper after a longer fall,
 *  - air: 0..1 how "in the air" the body is (eased).
 */
export function createJumpMotion() {
  let airTime = 0;
  let lastVy = 0;
  let land = 0;
  let landDepth = 0;
  let tuck = 0;
  let arms = 0;
  let air = 0;
  const out = { tuck: 0, arms: 0, land: 0, air: 0, landed: false };

  return {
    update(dt, { airborne = false, vy = 0, blocked = false } = {}) {
      out.landed = false;
      const inAir = !!airborne && !blocked;
      if (inAir) {
        airTime += dt;
        lastVy = Number(vy) || 0;
      } else {
        if (airTime > MOTION.minAirTime) {
          // Harder landings squat deeper: a standing jump lands at about 6 m/s.
          landDepth = Math.max(0.35, Math.min(1, -lastVy / 8));
          land = 1;
          out.landed = true;
        }
        airTime = 0;
      }
      const jumping = inAir && airTime > 0.05;
      // Tuck most near the top (vertical speed near 0), open up for the landing.
      const v = Number(vy) || 0;
      const wantTuck = jumping ? 0.3 + 0.7 * clamp01(1 - Math.abs(v) / 5.5) - (v < -5 ? 0.25 : 0) : 0;
      const wantArms = jumping ? 0.55 + 0.45 * clamp01(v / 6) : 0;
      tuck += (wantTuck - tuck) * ease(16, dt);
      arms += (wantArms - arms) * ease(12, dt);
      air += ((jumping ? 1 : 0) - air) * ease(14, dt);
      if (land > 0) land = Math.max(0, land - dt / MOTION.landTime);
      // Quick drop, slower rise.
      const k = 1 - land;
      const squat = land > 0 ? (k < 0.25 ? smooth(k, 0, 0.25) : 1 - smooth(k, 0.25, 1)) : 0;
      out.tuck = tuck;
      out.arms = arms;
      out.land = squat * landDepth;
      out.air = air;
      return out;
    },
    reset() { airTime = 0; land = 0; tuck = 0; arms = 0; air = 0; }
  };
}

// ---------------------------------------------------------------------------------------

/**
 * Sitting down and getting up. update() takes whether you are seated and returns:
 *  - drop: 0 standing .. 1 hips on the seat,
 *  - bend: 0 .. 1 hip and knee bend,
 *  - lean: forward lean of the upper body (radians),
 *  - hands: 0 .. 1 hands resting on (or pushing off) the thighs.
 */
export function createSitMotion() {
  let seated = false;
  let t = 1;            // 0..1 through the current transition
  let started = false;  // false until the first update, so a load into a seat doesn't animate
  const out = { drop: 0, bend: 0, lean: 0, hands: 0, moving: false };

  return {
    update(dt, { seated: wantSeated = false, instant = false } = {}) {
      const s = !!wantSeated;
      if (!started) { started = true; seated = s; t = 1; }
      if (s !== seated) { seated = s; t = 0; }
      if (instant) t = 1;
      if (t < 1) t = Math.min(1, t + dt / (seated ? MOTION.sitTime : MOTION.standTime));
      if (seated) {
        out.bend = smooth(t, 0, 0.6);
        out.drop = smooth(t, 0.12, 0.85);
        out.lean = 0.38 * Math.sin(Math.PI * smooth(t, 0.02, 1));
        out.hands = smooth(t, 0.35, 0.9);
      } else {
        // Getting up starts a little way down (the seat is behind you) and pushes off.
        out.lean = 0.42 * Math.sin(Math.PI * smooth(t, 0, 0.95));
        out.drop = 0.65 * (1 - smooth(t, 0.18, 0.85));
        out.bend = 0.85 * (1 - smooth(t, 0.22, 1));
        out.hands = 1 - smooth(t, 0.35, 0.75);
        if (t >= 1) out.drop = out.bend = out.hands = out.lean = 0;
      }
      out.moving = t < 1;
      return out;
    },
    reset() { t = 1; }
  };
}

// ---------------------------------------------------------------------------------------

/** Every idle fidget the rig knows, with how long it lasts (s). */
export const FIDGETS = Object.freeze({
  shift: { time: 3.6 },     // shift weight onto one leg
  watch: { time: 2.6 },     // glance at the wrist
  stretch: { time: 2.6 },   // arms back, chest out
  neck: { time: 2.4 },      // roll the neck
  look: { time: 3.4 },      // look around properly
  yawn: { time: 2.8, mood: 'tired' },
  tummy: { time: 2.6, mood: 'hungry' },
  scratch: { time: 2.2, mood: 'grubby' },
  bounce: { time: 2.2, mood: 'happy' }
});

const CALM = ['shift', 'watch', 'stretch', 'neck', 'look'];

/**
 * How you feel, from the needs (0..100): tired, hungry, grubby, happy (all good), or calm.
 * Cold is shown elsewhere (the shiver and arm hug).
 */
export function moodFrom({ energy = 100, hunger = 100, clean = 100 } = {}) {
  const lows = [['tired', energy, 30], ['hungry', hunger, 30], ['grubby', clean, 25]]
    .filter(([, v, at]) => v < at)
    .sort((a, b) => a[1] - b[1]);
  if (lows.length) return lows[0][0];
  if (energy >= 70 && hunger >= 70 && clean >= 70) return 'happy';
  return 'calm';
}

/** The fidget to play next for a mood: the mood's own about half the time, else a calm one. */
export function pickFidget(mood, rand = Math.random, last = null) {
  const own = Object.keys(FIDGETS).find((k) => FIDGETS[k].mood === mood);
  if (own && own !== last && rand() < 0.55) return own;
  const pool = CALM.filter((k) => k !== last);
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}

/**
 * Plays fidgets after standing still. update() returns { name, t, w }: the fidget, its
 * progress 0..1 and its weight (eased in and out), or name null.
 */
export function createIdleDirector({ random = Math.random } = {}) {
  const range = ([a, b]) => a + random() * (b - a);
  let still = 0;
  let wait = range(MOTION.firstIdle);
  let name = null;
  let last = null;
  let time = 0;
  let total = 1;
  let fadeOut = 0; // > 0 while an interrupted fidget eases out
  let w = 0;
  const out = { name: null, t: 0, w: 0 };

  function start(next) {
    name = next;
    time = 0;
    total = FIDGETS[next].time;
    fadeOut = 0;
  }

  return {
    update(dt, { still: isStill = false, mood = 'calm', allowed = true } = {}) {
      if (isStill && allowed) {
        still += dt;
        if (!name && still >= wait) start(pickFidget(mood, random, last));
      } else {
        still = 0;
        if (wait < MOTION.nextIdle[0]) wait = range(MOTION.firstIdle);
        if (name && !fadeOut) fadeOut = MOTION.fade * 0.7;
      }
      if (name) {
        time += dt;
        const t = Math.min(1, time / total);
        const inW = smooth(time, 0, MOTION.fade);
        const outW = 1 - smooth(time, total - MOTION.fade, total);
        if (fadeOut > 0) {
          fadeOut = Math.max(0, fadeOut - dt);
          w = Math.min(w, fadeOut / (MOTION.fade * 0.7));
        } else {
          w = Math.min(inW, outW);
        }
        out.name = name;
        out.t = t;
        out.w = w;
        if (t >= 1 || (fadeOut === 0 && w <= 0 && time > MOTION.fade)) {
          last = name;
          name = null;
          still = 0;
          wait = range(MOTION.nextIdle);
          out.name = null;
          out.w = 0;
        }
      } else {
        out.name = null;
        out.t = 0;
        out.w = 0;
      }
      return out;
    },
    /** Starts a fidget now (also used by tests and the debug panel). */
    play(next) { if (FIDGETS[next]) start(next); },
    reset() { name = null; still = 0; }
  };
}

// ---------------------------------------------------------------------------------------

/**
 * The pose a fidget asks for at progress t (0..1), scaled by weight w, in radians on the
 * player skeleton's own bone axes (measured on the foundation body, see playerRig.js):
 *  - upper arm: x > 0 raises it forward; z lifts it out to the side (left +, right -),
 *  - forearm: x > 0 bends the elbow,
 *  - thigh: x < 0 swings the leg forward; calf: x > 0 bends the knee,
 *  - spine: pitch > 0 leans forward, roll > 0 tilts right,
 *  - head: pitch > 0 looks down, yaw > 0 turns left, roll > 0 tilts right,
 *  - bob: metres up for the whole body,
 *  - mouthR: how far to bring the right hand to the mouth (the rig uses IK for it).
 * `arms` is false for fidgets that leave the arms alone (so held things can stay held).
 */
export function fidgetPose(name, t = 0, w = 1) {
  const p = {
    spinePitch: 0, spineRoll: 0, headPitch: 0, headYaw: 0, headRoll: 0,
    armLX: 0, armLZ: 0, armRX: 0, armRZ: 0, foreL: 0, foreR: 0,
    thighL: 0, calfL: 0, thighR: 0, calfR: 0, bob: 0, arms: false,
    mouthR: 0 // 0..1: bring the right hand to the mouth (the rig aims it there with IK)
  };
  if (!name || !(w > 0)) return p;
  const wave = (n) => Math.sin(Math.PI * 2 * n * t);
  const hump = Math.sin(Math.PI * clamp01(t));
  switch (name) {
    case 'shift': // weight onto the left leg, right knee eases
      p.thighR = -0.16; p.calfR = 0.34; p.spineRoll = -0.045; p.headRoll = 0.04;
      break;
    case 'watch': // lift the left wrist and glance at it
      p.arms = true;
      p.armLX = 0.42; p.armLZ = -0.38; p.foreL = 1.4; p.headPitch = 0.3; p.headYaw = 0.22;
      break;
    case 'stretch': // arms back, chest out, look up
      p.arms = true;
      p.armLX = -0.32 * hump; p.armRX = -0.32 * hump; p.armLZ = 0.34 * hump; p.armRZ = -0.34 * hump;
      p.foreL = 0.12; p.foreR = 0.12; p.spinePitch = -0.13 * hump; p.headPitch = -0.22 * hump;
      break;
    case 'neck': // roll the neck side to side
      p.headRoll = 0.26 * wave(1); p.headPitch = 0.12 * (1 - Math.cos(Math.PI * 2 * t)) / 2;
      break;
    case 'look': // a proper look around, left then right
      p.headYaw = 0.72 * wave(1); p.spineRoll = 0;
      break;
    case 'yawn': // hand to the mouth, head back
      p.arms = true;
      p.armRX = 0.5; p.armRZ = 0.3; p.foreR = 1.6; p.mouthR = 1; p.headPitch = -0.3 * hump; p.spinePitch = -0.06 * hump;
      break;
    case 'tummy': // hands on the tummy, a little rub
      p.arms = true;
      p.armLX = 0.12; p.armRX = 0.12; p.armLZ = -0.3; p.armRZ = 0.3;
      p.foreL = 1.05; p.foreR = 1.05 + 0.12 * wave(3); p.headPitch = 0.24; p.spinePitch = 0.05;
      break;
    case 'scratch': // scratch the back of the head
      p.arms = true;
      p.armRZ = -1.35; p.armRX = 0.5; p.foreR = 2.1 + 0.09 * wave(7); p.headPitch = 0.12; p.headRoll = -0.1;
      break;
    case 'bounce': // a happy little bounce on the toes
      p.bob = 0.022 * (1 - Math.cos(Math.PI * 4 * t)) / 2; p.headPitch = -0.05; p.headRoll = 0.05 * wave(2);
      break;
    default:
      return p;
  }
  for (const k of Object.keys(p)) if (typeof p[k] === 'number') p[k] *= w;
  return p;
}
