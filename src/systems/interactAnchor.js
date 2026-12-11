import * as THREE from 'three';
import { targetInteractPoint } from './interactables.js';
import { doorFreeEdgePoint, doorHingePoint, doorOutwardNormal } from './doors.js';

/**
 * Where the player stands, reaches and looks when using something.
 *
 *   hand  – world point the hand goes to (door handle, button, item)
 *   look  – world point the head turns to
 *   stand – world {x, z} to step to before acting, or null to act from here
 *
 * Every interactable gets sensible defaults from what it is (door, NPC, item on
 * the ground…). An object can override any part with userData.anchor:
 *
 *   object.userData.anchor = {
 *     hand: {x,y,z} | () => {x,y,z},    // where the hand goes
 *     look: {x,y,z} | () => {x,y,z},    // where to look (default: hand)
 *     standDistance: 0.7,               // metres from the hand point, in XZ
 *     stand: false                      // never walk up (act from where you are)
 *   }
 *
 * Plain data, no scene changes: interact.js, the hands (playerActions.js) and
 * the third-person body (playerRig.js) all read the same answer.
 */

/** Default gaps (metres, in XZ) between where you stand and what you touch. */
export const STAND_DISTANCE = Object.freeze({
  default: 0.72,
  door: 0.62,
  npc: 1.25,
  ground: 0.55
});
/** Closer than this extra margin already: no step needed. */
export const STAND_SLACK = 0.14;
/** Never walk further than this to line up (metres). */
export const MAX_APPROACH = 2.2;
/** Door handle height above the door's base, and inset from its free edge. */
const HANDLE_HEIGHT = 0.98;
const HANDLE_INSET = 0.085;

const _hinge = new THREE.Vector3();
const _free = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _p = new THREE.Vector3();

function readPoint(value) {
  const v = typeof value === 'function' ? value() : value;
  if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.z)) return null;
  return new THREE.Vector3(v.x, Number.isFinite(v.y) ? v.y : 0, v.z);
}

/** The scene.userData.interactables entry for an object (for its getPoint), if any. */
function entryFor(scene, target) {
  const list = scene && scene.userData && scene.userData.interactables;
  if (!Array.isArray(list)) return null;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e && (e.object === target || e === target)) return e;
  }
  return null;
}

/** What sort of thing this is, from the object's userData or its interactables entry. */
export function anchorKind(target, entry = null) {
  const ud = (target && target.userData) || {};
  const kind = ud.kind || (entry && entry.kind) || '';
  if (ud.isDoor) return 'door';
  if (ud.isNpc || kind === 'npc') return 'npc';
  if (ud.isSeat || kind === 'sit' || kind === 'sofa') return 'seat';
  if (ud.isCar || kind === 'car' || kind === 'vehicle') return 'car';
  return 'thing';
}

/** Door handle on the player's side of the slab (it follows the door as it swings). */
export function doorHandlePoint(door, playerPos, out = new THREE.Vector3()) {
  doorHingePoint(door, _hinge);
  doorFreeEdgePoint(door, _free);
  const height = (door.userData && door.userData.doorHeight) || 2;
  const width = Math.max(0.2, _hinge.distanceTo(_free));
  out.copy(_free).sub(_hinge).normalize().multiplyScalar(width - HANDLE_INSET).add(_hinge);
  out.y += HANDLE_HEIGHT - height / 2;
  doorOutwardNormal(door, _normal);
  // An open door's slab is turned 90°; use its current facing for the handle side.
  if (door.userData && door.userData.open) _normal.set(-(_free.z - _hinge.z), 0, _free.x - _hinge.x).normalize();
  const side = playerPos ? Math.sign((playerPos.x - out.x) * _normal.x + (playerPos.z - out.z) * _normal.z) || 1 : 1;
  out.addScaledVector(_normal, side * 0.05);
  return out;
}

/**
 * Work out the anchor for `target` as seen from `playerPos` (the eye; only x/z
 * matter for standing). Returns { kind, hand, look, stand, standDistance }.
 */
export function interactionAnchor(target, playerPos, { scene = null } = {}) {
  const ud = (target && target.userData) || {};
  const custom = ud.anchor || {};
  const entry = entryFor(scene, target);
  const kind = anchorKind(target, entry);

  let hand = readPoint(custom.hand);
  if (!hand && kind === 'door') hand = doorHandlePoint(target, playerPos, new THREE.Vector3());
  if (!hand && entry && typeof entry.getPoint === 'function') hand = readPoint(entry.getPoint);
  if (!hand) hand = targetInteractPoint(target, new THREE.Vector3());
  // NPCs: the entry point is eye height already; the object origin is their feet.
  if (kind === 'npc' && hand.y < 1) hand.y += 1.5;
  // Never reach into the ground.
  hand.y = Math.max(hand.y, 0.08);

  let look = readPoint(custom.look);
  if (!look) look = hand.clone();

  let standDistance = Number(custom.standDistance);
  if (!(standDistance > 0)) {
    if (kind === 'door') standDistance = STAND_DISTANCE.door;
    else if (kind === 'npc') standDistance = STAND_DISTANCE.npc;
    else if (hand.y < 0.45) standDistance = STAND_DISTANCE.ground;
    else standDistance = STAND_DISTANCE.default;
  }

  let stand = null;
  const allowStand = custom.stand !== false && kind !== 'seat' && kind !== 'car';
  if (allowStand && playerPos) {
    const dx = playerPos.x - hand.x;
    const dz = playerPos.z - hand.z;
    const dist = Math.hypot(dx, dz);
    if (kind === 'door') {
      // Square up in front of the handle, on the side you are on.
      _p.copy(hand);
      doorOutwardNormal(target, _normal);
      if (ud.open) {
        doorHingePoint(target, _hinge);
        doorFreeEdgePoint(target, _free);
        _normal.set(-(_free.z - _hinge.z), 0, _free.x - _hinge.x).normalize();
      }
      const side = Math.sign(dx * _normal.x + dz * _normal.z) || 1;
      const sx = hand.x + _normal.x * side * standDistance;
      const sz = hand.z + _normal.z * side * standDistance;
      const travel = Math.hypot(playerPos.x - sx, playerPos.z - sz);
      if (travel > STAND_SLACK && travel <= MAX_APPROACH) stand = { x: sx, z: sz };
    } else if (dist > standDistance + STAND_SLACK && dist - standDistance <= MAX_APPROACH && dist > 1e-4) {
      stand = { x: hand.x + (dx / dist) * standDistance, z: hand.z + (dz / dist) * standDistance };
    }
  }

  return { kind, hand, look, stand, standDistance };
}
