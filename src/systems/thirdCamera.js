/**
 * Third-person camera placement (on foot): where the camera sits behind the character.
 *
 * - Slides in at walls: the back distance snaps in at once when a wall comes between the
 *   character and the camera (so it never looks through it), and eases back out when the
 *   way is clear again. Only in a really tight spot does the view drop to first person,
 *   and it comes back once there is room (with a margin, so it does not flicker).
 * - Rises a little when close, to look over the head instead of into the back.
 * - Shoulder: over the right or left shoulder (swap()). With autoShoulder, a wall on the
 *   chosen side moves the camera to the open side until the wall is passed.
 *
 * Pure placement maths on top of the collision world's 2D `overlaps(x, z, radius)`, so it
 * can be tested without a renderer. The legacy mode (slide off) reproduces the old camera:
 * the whole offset shrinks with the free fraction and pops to first person below 30%.
 */
export const CAMERA = Object.freeze({
  distance: 2.55,      // metres behind, horizontally
  shoulder: 0.48,      // metres to the side
  height: 0.52,        // above the eyes, at level pitch
  pitchLift: 0.85,     // how far looking down/up raises/lowers the camera
  probe: 0.18,         // camera "radius" for the wall checks
  steps: 24,           // samples along each probe
  minDistance: 0.55,   // closer than this: first person
  returnDistance: 0.85, // room needed to come back from first person
  outRate: 3.2,        // per second, easing back out
  sideRate: 6,         // per second, moving between shoulders
  closeRise: 0.24,     // extra height when fully in
  aimShift: 0.45       // share of the shoulder offset the aim point follows (frames the body off-centre)
});

/** Fraction (0..1) of a straight probe from (x, z) along (dx, dz) * length that is free. */
export function freeFraction(overlaps, x, z, dx, dz, length, radius = CAMERA.probe, steps = CAMERA.steps) {
  if (typeof overlaps !== 'function' || length <= 0) return 1;
  let free = 0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (overlaps(x + dx * length * t, z + dz * length * t, radius)) break;
    free = t;
  }
  return free;
}

function ease(current, target, rate, dt) {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export function createThirdCamera({ shoulder = 1 } = {}) {
  let preferred = shoulder < 0 ? -1 : 1;
  let lateral = null;  // current sideways offset in metres (+ right)
  let back = null;     // current back distance in metres
  let firstPerson = false;

  function reset() {
    lateral = null;
    back = null;
    firstPerson = false;
  }

  /**
   * @param {{ eye: {x,y,z}, yaw: number, pitch: number, delta: number,
   *   overlaps: (x, z, r) => boolean, slide?: boolean, autoShoulder?: boolean }} p
   * @returns {{ active: boolean, offset: {x,y,z}, aim: {x,y,z}, side: number, back: number }}
   */
  function update({ eye, yaw, pitch = 0, delta = 1 / 60, overlaps, slide = true, autoShoulder = true }) {
    const dt = Math.min(Math.max(Number(delta) || 0, 0), 0.1);
    const bx = Math.sin(yaw);
    const bz = Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const lift = -Math.sin(pitch) * CAMERA.pitchLift;

    if (!slide) {
      // The original camera: one probe along the full offset, scaled as a whole.
      const ox = bx * CAMERA.distance + rx * CAMERA.shoulder * preferred;
      const oz = bz * CAMERA.distance + rz * CAMERA.shoulder * preferred;
      const len = Math.hypot(ox, oz);
      const clear = freeFraction(overlaps, eye.x, eye.z, ox / len, oz / len, len, CAMERA.probe, 18);
      lateral = CAMERA.shoulder * preferred * clear;
      back = CAMERA.distance * clear;
      firstPerson = clear < 0.3;
      return {
        active: !firstPerson,
        offset: { x: ox * clear, y: (CAMERA.height + lift) * clear, z: oz * clear },
        aim: { x: eye.x, y: eye.y - 0.12, z: eye.z },
        side: preferred,
        back
      };
    }

    // 1) Shoulder: how far can the camera go to each side before a wall?
    const sideFree = (s) => freeFraction(overlaps, eye.x, eye.z, rx * s, rz * s, CAMERA.shoulder);
    let side = preferred;
    let sideRoom = sideFree(side);
    if (autoShoulder && sideRoom < 0.6) {
      const otherRoom = sideFree(-side);
      if (otherRoom > sideRoom + 0.25) { side = -side; sideRoom = otherRoom; }
    }
    const wantLateral = side * CAMERA.shoulder * sideRoom;
    if (lateral == null) lateral = wantLateral;
    // Never further out than the wall allows; otherwise glide (through the middle when swapping).
    const sameSide = Math.sign(lateral) === Math.sign(wantLateral);
    if (sameSide && Math.abs(wantLateral) < Math.abs(lateral)) lateral = wantLateral;
    else lateral = ease(lateral, wantLateral, CAMERA.sideRate, dt);
    if (!sameSide && Math.abs(lateral) > 1e-3) {
      // Mid-swap on the far side of the eye: keep within whatever room that side has.
      const room = CAMERA.shoulder * sideFree(Math.sign(lateral));
      if (Math.abs(lateral) > room) lateral = Math.sign(lateral) * room;
    }

    // 2) Back: from the shoulder point straight back, as far as the way is clear.
    const sx = eye.x + rx * lateral;
    const sz = eye.z + rz * lateral;
    const room = freeFraction(overlaps, sx, sz, bx, bz, CAMERA.distance) * CAMERA.distance;
    if (back == null) back = room;
    if (room < back) back = room; // in at once: never look through the wall
    else back = ease(back, room, CAMERA.outRate, dt);

    // 3) Too tight: first person, until there is clearly room again.
    if (firstPerson) {
      if (room >= CAMERA.returnDistance) {
        firstPerson = false;
        back = CAMERA.minDistance;
      }
    } else if (back < CAMERA.minDistance) {
      firstPerson = true;
    }

    const near = 1 - back / CAMERA.distance;
    const y = CAMERA.height + lift * (back / CAMERA.distance) + CAMERA.closeRise * near;
    return {
      active: !firstPerson,
      offset: { x: bx * back + rx * lateral, y, z: bz * back + rz * lateral },
      aim: {
        x: eye.x + rx * lateral * CAMERA.aimShift,
        y: eye.y - 0.12,
        z: eye.z + rz * lateral * CAMERA.aimShift
      },
      side,
      back
    };
  }

  return {
    update,
    reset,
    swap() { preferred = -preferred; return preferred; },
    setShoulder(s) { preferred = s < 0 ? -1 : 1; },
    get shoulder() { return preferred; },
    get firstPerson() { return firstPerson; }
  };
}
