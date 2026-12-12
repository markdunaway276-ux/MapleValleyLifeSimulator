import * as THREE from 'three';
import { buildDoorGeometry } from '../world/details.js';
import { createVertexMaterial } from '../world/surfaces.js';

/** Local yaw for an open door: negative Y rotation swings the panel toward local +z (outward, toward the street). */
export const DOOR_OPEN_ANGLE = -Math.PI / 2;
/** Duration (seconds) of a full 90° eased door swing, matched to the player's reach-and-push animation. */
export const DOOR_ANIM_DURATION = 0.52;
/** Brief latch-turn delay (seconds) before the panel begins moving when toggled interactively. */
export const DOOR_LATCH_DELAY = 0.15;
/** Average radians per second for a 90° swing. */
export const DOOR_ANIM_SPEED = (Math.PI / 2) / DOOR_ANIM_DURATION;

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * A hinged door: the panel geometry is built so its origin is the hinge
 * edge (left jamb, sitting on the ground). Rotating the Group around Y swings
 * the door like a real one; the hinge edge stays fixed in world space.
 * userData.interactLocal is the closed-door centre, used for range checks
 * (it does not move when the door opens).
 */
export function createHingedDoor(options = {}) {
  const width = options.width ?? 1;
  const height = options.height ?? 2;
  const depth = options.depth ?? 0.08;
  const shadows = options.shadows !== undefined ? !!options.shadows : true;
  const castShadow = options.castShadow !== undefined ? !!options.castShadow : shadows;
  const receiveShadow = options.receiveShadow !== undefined ? !!options.receiveShadow : shadows;
  const color = options.color ?? 0x654321;
  // Vertex-coloured material: the slab, panels, glass and brass all share it.
  const material = options.material || createVertexMaterial({ metalness: 0.04 });

  const pivot = new THREE.Group();
  pivot.name = 'door';

  // Detailed slab (raised panels or glazing, lever sets, hinges, kick plate),
  // built in hinge-origin space: the left face (x = 0) is the hinge and the
  // bottom sits at y = 0. One merged geometry, so still one mesh and one draw call.
  const geometry = buildDoorGeometry({
    width, height, depth, color,
    glazed: !!options.glazed,
    kick: options.kick !== false,
    tint: options.glassTint
  });

  const panel = new THREE.Mesh(geometry, material);
  panel.name = 'door-panel';
  panel.position.set(0, 0, 0);
  panel.castShadow = castShadow;
  panel.receiveShadow = receiveShadow;
  pivot.add(panel);

  pivot.userData.isDoor = true;
  pivot.userData.open = false;
  pivot.userData.doorWidth = width;
  pivot.userData.doorHeight = height;
  pivot.userData.doorId = options.id || 'door';
  pivot.userData.hingeLocal = new THREE.Vector3(0, height / 2, 0);
  pivot.userData.freeEdgeLocal = new THREE.Vector3(width, height / 2, 0);
  pivot.userData.interactLocal = new THREE.Vector3(width / 2, height / 2, 0);
  return pivot;
}

function localToWorldOrFallback(door, local, target) {
  if (typeof door.updateMatrixWorld === 'function') door.updateMatrixWorld(true);
  if (local && typeof door.localToWorld === 'function') {
    return door.localToWorld(target.copy(local));
  }
  if (door.getWorldPosition) return door.getWorldPosition(target);
  if (door.position) return target.set(door.position.x, door.position.y, door.position.z);
  return target.set(0, 0, 0);
}

/** World-space point used for the 3 m interact range (closed-door centre). */
export function doorInteractPoint(door, target = new THREE.Vector3()) {
  if (!door) return target.set(0, 0, 0);
  const local = door.userData && door.userData.interactLocal;
  return localToWorldOrFallback(door, local, target);
}

/** Mid-height point on the hinge edge. Stays fixed as the door opens. */
export function doorHingePoint(door, target = new THREE.Vector3()) {
  if (!door) return target.set(0, 0, 0);
  const local = (door.userData && door.userData.hingeLocal) || new THREE.Vector3(0, 0, 0);
  return localToWorldOrFallback(door, local, target);
}

/** Mid-height point on the free (latch) edge. Moves as the door swings. */
export function doorFreeEdgePoint(door, target = new THREE.Vector3()) {
  if (!door) return target.set(0, 0, 0);
  const width = (door.userData && door.userData.doorWidth) || 0;
  const height = (door.userData && door.userData.doorHeight) || 0;
  const local = (door.userData && door.userData.freeEdgeLocal) || new THREE.Vector3(width, height / 2, 0);
  return localToWorldOrFallback(door, local, target);
}

/** World-space outward normal of the closed door (local +z, toward the street). */
export function doorOutwardNormal(door, target = new THREE.Vector3()) {
  target.set(0, 0, 1);
  if (!door || typeof door.updateMatrixWorld !== 'function') return target;
  const open = door.userData && door.userData.open;
  const yaw = door.rotation.y;
  // Closed pose: ignore current swing so the normal is the doorway outward.
  door.rotation.y = 0;
  door.updateMatrixWorld(true);
  target.set(0, 0, 1).transformDirection(door.matrixWorld).normalize();
  door.rotation.y = yaw;
  door.updateMatrixWorld(true);
  if (open) { /* yaw restored */ }
  return target;
}

/** Nearest door whose closed-door centre is strictly within `range`, or null. */
export function nearestDoor(doors, position, range) {
  if (!doors || !doors.length || !position) return null;
  const p = new THREE.Vector3();
  let best = null;
  let bestD = range;
  for (let i = 0; i < doors.length; i++) {
    const door = doors[i];
    const dist = position.distanceTo(doorInteractPoint(door, p));
    if (dist < bestD) {
      best = door;
      bestD = dist;
    }
  }
  return best;
}

export function doorTargetYaw(door) {
  return (door && door.userData && door.userData.open) ? DOOR_OPEN_ANGLE : 0;
}

export function applyDoorPose(door) {
  if (!door) return;
  door.rotation.y = doorTargetYaw(door);
  if (door.userData) {
    door.userData.animDelay = 0;
    door.userData.animProgress = 1;
    door.userData.animStartYaw = door.rotation.y;
  }
}

/**
 * Toggle open state. Pass immediate=true to snap (tests); otherwise the
 * panel eases smoothly toward the new pose in updateDoors(), pausing briefly
 * for the handle-turn latch moment so it matches the character's arm reach.
 */
export function toggleDoor(door, immediate = false) {
  if (!door) return false;
  door.userData.open = !door.userData.open;
  if (immediate) {
    applyDoorPose(door);
  } else {
    door.userData.animStartYaw = door.rotation ? door.rotation.y : 0;
    door.userData.animProgress = 0;
    door.userData.animDelay = DOOR_LATCH_DELAY;
  }
  return door.userData.open;
}

/** Animate every door's yaw smoothly toward its open/closed target. */
export function updateDoors(doors, delta) {
  if (!doors || !doors.length) return;
  const dt = Math.max(0, delta || 0);
  for (let i = 0; i < doors.length; i++) {
    const door = doors[i];
    if (!door || !door.rotation) continue;
    const target = doorTargetYaw(door);
    const cur = door.rotation.y;
    const diff = target - cur;
    if (Math.abs(diff) <= 1e-4) {
      door.rotation.y = target;
      if (door.userData) {
        door.userData.animDelay = 0;
        door.userData.animProgress = 1;
      }
      continue;
    }
    const ud = door.userData || (door.userData = {});
    let stepDt = dt;
    if (ud.animDelay > 0) {
      if (stepDt <= ud.animDelay) {
        ud.animDelay -= stepDt;
        continue;
      }
      stepDt -= ud.animDelay;
      ud.animDelay = 0;
    }
    if (typeof ud.animStartYaw !== 'number' || typeof ud.animProgress !== 'number' || ud.animProgress >= 1) {
      ud.animStartYaw = cur;
      ud.animProgress = 0;
    }
    const span = Math.abs(target - ud.animStartYaw);
    const dur = Math.max(0.12, DOOR_ANIM_DURATION * Math.min(1, span / (Math.PI / 2)));
    ud.animProgress = Math.min(1, ud.animProgress + (stepDt > 0 ? stepDt / dur : 1));
    const eased = easeInOutCubic(ud.animProgress);
    door.rotation.y = ud.animStartYaw + (target - ud.animStartYaw) * eased;
    if (ud.animProgress >= 1) door.rotation.y = target;
  }
}
