// Run from the repo root with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOTION, FIDGETS, createTurnSteps, createJumpMotion, createSitMotion, createIdleDirector,
  fidgetPose, moodFrom, pickFidget
} from '../src/systems/motions.js';

const DT = 1 / 30;
const run = (n, fn) => { let last; for (let i = 0; i < n; i++) last = fn(i); return last; };

test('turning on the spot steps the feet, first the foot on the side of the turn', () => {
  const steps = createTurnSteps();
  assert.equal(steps.update(DT, { turnRate: 0.2 }).active, false, 'a slow drift does not step');
  const lifts = [];
  run(30, () => { const o = steps.update(DT, { turnRate: 3 }); lifts.push([o.liftL, o.liftR]); return o; });
  const firstLift = lifts.find(([l, r]) => l > 0.05 || r > 0.05);
  assert.ok(firstLift[0] > 0 && firstLift[1] === 0, 'turning left (+yaw) lifts the left foot first');
  assert.ok(lifts.some(([, r]) => r > 0.5), 'then the right foot steps');
  assert.ok(lifts.every(([l, r]) => !(l > 0 && r > 0)), 'never both feet off the ground');
  // Once the turn stops the last step finishes and the feet settle.
  const end = run(40, () => steps.update(DT, { turnRate: 0 }));
  assert.equal(end.active, false);
  assert.equal(end.liftL + end.liftR, 0);
  // Walking or a blocked body never steps on the spot.
  const walking = createTurnSteps();
  assert.equal(run(10, () => walking.update(DT, { turnRate: 3, moving: true })).active, false);
  const seated = createTurnSteps();
  assert.equal(run(10, () => seated.update(DT, { turnRate: 3, blocked: true })).active, false);
});

test('a jump tucks the knees in the air and squats on landing, deeper after a bigger drop', () => {
  const jump = createJumpMotion();
  let vy = 6;
  let peakTuck = 0;
  let o;
  for (let i = 0; i < 40 && (i === 0 || vy > -6); i++) {
    o = jump.update(DT, { airborne: true, vy });
    peakTuck = Math.max(peakTuck, o.tuck);
    vy -= 20 * DT;
  }
  assert.ok(peakTuck > 0.6, 'knees come up near the top');
  assert.ok(o.arms > 0.3, 'arms lift');
  o = jump.update(DT, { airborne: false, vy: 0 });
  assert.equal(o.landed, true);
  const smallLand = run(4, () => jump.update(DT, { airborne: false })).land;
  assert.ok(smallLand > 0.1, 'a squat on landing');
  const after = run(30, () => jump.update(DT, { airborne: false }));
  assert.equal(after.land, 0, 'and back up');
  assert.ok(after.tuck < 0.05);

  const drop = createJumpMotion();
  run(30, () => drop.update(DT, { airborne: true, vy: -9 }));
  drop.update(DT, { airborne: false });
  const bigLand = run(4, () => drop.update(DT, { airborne: false })).land;
  assert.ok(bigLand > smallLand, 'a longer fall lands deeper');

  // Stepping off a curb (a moment in the air) is not a jump.
  const curb = createJumpMotion();
  run(2, () => curb.update(DT, { airborne: true, vy: -1 }));
  assert.equal(curb.update(DT, { airborne: false }).landed, false);
});

test('sitting down leans and lowers over time; getting up pushes off and ends standing', () => {
  const sit = createSitMotion();
  sit.update(DT, { seated: false });
  const early = sit.update(DT, { seated: true });
  assert.ok(early.moving && early.drop < 0.2, 'starts from standing');
  const mid = run(Math.round(MOTION.sitTime * 15), () => sit.update(DT, { seated: true }));
  assert.ok(mid.lean > 0.2, 'leans forward on the way down');
  const seated = run(40, () => sit.update(DT, { seated: true }));
  assert.equal(seated.moving, false);
  assert.ok(seated.drop > 0.99 && seated.bend > 0.99 && seated.hands > 0.99);
  assert.ok(seated.lean < 0.01, 'sits upright');
  const rising = run(5, () => sit.update(DT, { seated: false }));
  assert.ok(rising.moving && rising.lean > 0.1 && rising.bend > 0.3, 'leans and pushes up');
  const up = run(40, () => sit.update(DT, { seated: false }));
  assert.deepEqual([up.drop, up.bend, up.hands, up.lean, up.moving], [0, 0, 0, 0, false]);
  // Loading a save straight into a seat does not play the sit.
  const loaded = createSitMotion();
  assert.equal(loaded.update(DT, { seated: true }).moving, false);
});

test('moods come from the needs; each mood has its own fidget', () => {
  assert.equal(moodFrom({ energy: 100, hunger: 100, clean: 100 }), 'happy');
  assert.equal(moodFrom({ energy: 20, hunger: 100, clean: 100 }), 'tired');
  assert.equal(moodFrom({ energy: 25, hunger: 10, clean: 100 }), 'hungry', 'the lowest need wins');
  assert.equal(moodFrom({ energy: 60, hunger: 60, clean: 20 }), 'grubby');
  assert.equal(moodFrom({ energy: 50, hunger: 50, clean: 50 }), 'calm');
  for (const mood of ['tired', 'hungry', 'grubby', 'happy']) {
    assert.ok(Object.values(FIDGETS).some((f) => f.mood === mood), mood);
  }
  assert.equal(pickFidget('tired', () => 0), 'yawn');
  assert.equal(pickFidget('tired', () => 0, 'yawn'), 'shift', 'not the same one twice in a row');
  assert.ok(!FIDGETS[pickFidget('calm', () => 0.99)].mood);
});

test('fidgets start after standing still, ease in and out, and stop when you move', () => {
  const idle = createIdleDirector({ random: () => 0 });
  let o = run(Math.round(MOTION.firstIdle[0] * 30) - 3, () => idle.update(DT, { still: true, mood: 'tired' }));
  assert.equal(o.name, null, 'nothing before the wait');
  o = run(10, () => idle.update(DT, { still: true, mood: 'tired' }));
  assert.equal(o.name, 'yawn');
  assert.ok(o.w > 0 && o.w < 1, 'eases in');
  o = run(20, () => idle.update(DT, { still: true, mood: 'tired' }));
  assert.ok(o.w > 0.99);
  o = run(3, () => idle.update(DT, { still: false }));
  assert.ok(o.w < 0.99, 'moving eases it out');
  o = run(15, () => idle.update(DT, { still: false }));
  assert.equal(o.name, null);
  // Switched off: never starts.
  const off = createIdleDirector({ random: () => 0 });
  assert.equal(run(600, () => off.update(DT, { still: true, allowed: false })).name, null);
});

test('fidget poses scale with their weight and leave held arms alone when they can', () => {
  const none = fidgetPose(null);
  assert.ok(Object.values(none).every((v) => v === 0 || v === false));
  for (const name of Object.keys(FIDGETS)) {
    const full = fidgetPose(name, 0.3, 1);
    const half = fidgetPose(name, 0.3, 0.5);
    for (const k of Object.keys(full)) if (typeof full[k] === 'number') assert.ok(Math.abs(half[k] - full[k] / 2) < 1e-9, `${name}.${k}`);
    assert.ok(Object.values(full).some((v) => typeof v === 'number' && Math.abs(v) > 0.01), `${name} moves something`);
  }
  assert.equal(fidgetPose('look', 0.5).arms, false, 'looking around keeps the arms free');
  assert.equal(fidgetPose('watch', 0.5).arms, true);
  assert.ok(fidgetPose('yawn', 0.5).mouthR > 0.9, 'a yawn covers the mouth');
});
