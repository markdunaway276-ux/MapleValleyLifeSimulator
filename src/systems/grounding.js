import { surfaceHeightAt } from '../world/street.js';

/**
 * Grounding helpers for the player's body (Round 2):
 *
 *  - groundHeightAt: the height of what a foot actually stands on, so feet
 *    sit on the 11 cm sidewalk, the curb edge, the driveway ramp and each
 *    stair tread, instead of everything being at the player's floor height.
 *  - createFootTracker: watches one foot of the walk / run animation and
 *    reports the moment it lands, so footsteps and puffs happen on the beat.
 *  - groundedRootOffset: how far to lower or raise the body so the lower foot
 *    reaches its ground; the other foot is then bent up onto its own ground
 *    with the two-bone IK in systems/ik.js (world/playerRig.js does that).
 *
 * Pure numbers (no three.js), so tests run in Node.
 */

/** Never move the body or a foot more than this to meet the ground (metres). */
export const MAX_GROUND_SHIFT = 0.26;

/**
 * Height of the ground a foot stands on at (x, z). `refY` is the player's
 * current floor height (picks downstairs or upstairs inside the house).
 * Inside the main house: the real floor and stair treads; outside: the street
 * surfaces (road, raised sidewalk, driveway ramp, grass).
 */
export function groundHeightAt(scene, x, z, refY = 0) {
  const ud = scene && scene.userData;
  if (ud && typeof ud.getFootHeight === 'function') {
    const h = ud.getFootHeight(x, z, refY);
    if (h != null && Number.isFinite(h)) return h;
  }
  // Other buildings and upstairs-only spots keep the player's own floor.
  if (refY > 0.5) return refY;
  return surfaceHeightAt(x, z);
}

/**
 * Body shift for two feet: lower (or raise) the body to the lower of the two
 * grounds, relative to where the body stands now (`base`). Clamped so a bad
 * sample can never fling the body.
 */
export function groundedRootOffset(groundLeft, groundRight, base) {
  const low = Math.min(groundLeft, groundRight);
  if (!Number.isFinite(low) || !Number.isFinite(base)) return 0;
  return Math.max(-MAX_GROUND_SHIFT, Math.min(MAX_GROUND_SHIFT, low - base));
}

/**
 * One foot's landing detector. Feed it the foot's height above the body's
 * floor each frame (from the animation, before any IK). It learns the height
 * of a planted foot (its lowest point), then reports a landing when the foot
 * comes back down after having lifted clear.
 */
export const FOOT_LIFT_CLEAR = 0.055;   // lifted this far above planted = swinging
export const FOOT_LANDED = 0.022;       // back within this of planted = landed

export function createFootTracker() {
  let planted = null;  // learned planted height
  let swinging = false;
  let last = null;

  /** Returns true on the frame the foot lands. `moving`: only walking / running counts. */
  function update(height, moving = true) {
    if (!Number.isFinite(height)) return false;
    if (planted == null || height < planted) planted = height;
    // Slowly forget, so a new clip or body with a different ankle height re-learns.
    else planted += (height - planted) * 0.0015;
    const lift = height - planted;
    const falling = last != null && height <= last;
    last = height;
    if (!moving) { swinging = false; return false; }
    if (lift > FOOT_LIFT_CLEAR) { swinging = true; return false; }
    if (swinging && lift < FOOT_LANDED && falling) { swinging = false; return true; }
    return false;
  }

  return {
    update,
    /** Height of the foot above its planted height (0 when planted). */
    lift: (height) => (planted == null ? 0 : Math.max(0, height - planted)),
    get planted() { return planted; },
    reset() { planted = null; swinging = false; last = null; }
  };
}
