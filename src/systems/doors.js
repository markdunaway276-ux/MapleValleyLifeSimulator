import * as THREE from 'three';
import { buildDoorGeometry } from '../world/details.js';
import { createVertexMaterial } from '../world/surfaces.js';

/** Local yaw for an open door: negative Y rotation swings the panel toward local +z (outward, toward the street). */
export const DOOR_OPEN_ANGLE = -Math.PI / 2;
/** Radians per second; a 90° swing completes in about 0.25 s. */
export const DOOR_ANIM_SPEED = (Math.PI / 2) / 0.25;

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
}

/**
 * Toggle open state. Pass immediate=true to snap (tests); otherwise the
 * panel is animated toward the new pose by updateDoors().
 */
export function toggleDoor(door, immediate = false) {
  if (!door) return false;
  door.userData.open = !door.userData.open;
  if (immediate) applyDoorPose(door);
  return door.userData.open;
}

/**
 * "Doors swing at your pace" (Round 5): how fast a door swings for the speed (m/s) of the
 * person pushing it, and how hard it bounces off its stop.
 *  - standing still: about 0.3 s for the full swing, a soft stop,
 *  - walking (~1.6 m/s): about 0.18 s,
 *  - running (~5 m/s): about 0.1 s, then it bounces back off the stop and settles.
 */
export const DOOR_PUSH = Object.freeze({
  base: 5.2,        // rad/s when pushed from standing
  perSpeed: 2.2,    // extra rad/s per m/s of push
  max: 16,          // rad/s at most
  bounceFrom: 8.5,  // rad/s: faster than this bounces off the stop
  bounceTime: 0.42  // s the bounce takes
});

/** Swing speed (rad/s) for a push at `speed` m/s. */
export function doorSwingSpeed(speed) {
  const v = Math.max(0, Number(speed) || 0);
  return Math.min(DOOR_PUSH.max, DOOR_PUSH.base + DOOR_PUSH.perSpeed * v);
}

/** How far (rad) a door swinging at `swing` rad/s bounces back off its stop. */
export function doorBounce(swing) {
  return Math.max(0, Math.min(0.22, (swing - DOOR_PUSH.bounceFrom) * 0.03));
}

/**
 * Animate every door's yaw toward its open/closed target.
 * Without `pushSpeed` doors swing at the fixed DOOR_ANIM_SPEED (as always). With it (the
 * speed of the player, m/s), each door swings at the speed it was pushed with, easing a
 * little toward the end, and a hard push bounces off the stop.
 * Returns the doors that hit their stop hard this frame (for a thud), or an empty array.
 */
export function updateDoors(doors, delta, { pushSpeed = null } = {}) {
  const thuds = [];
  if (!doors || !doors.length) return thuds;
  const dt = Math.max(0, delta || 0);
  const stepLimit = DOOR_ANIM_SPEED * dt;
  const paced = pushSpeed != null && Number.isFinite(Number(pushSpeed));
  for (let i = 0; i < doors.length; i++) {
    const door = doors[i];
    if (!door || !door.rotation) continue;
    const ud = door.userData || (door.userData = {});
    const target = doorTargetYaw(door);
    // A new push: remember how fast it was pushed.
    if (ud.swingOpen !== ud.open) {
      ud.swingOpen = ud.open;
      ud.swingSpeed = paced ? doorSwingSpeed(pushSpeed) : null;
      ud.swingFrom = door.rotation.y;
      ud.bounceLeft = 0;
    }
    const cur = door.rotation.y;
    const diff = target - cur;
    if (!paced || ud.swingSpeed == null) {
      if (Math.abs(diff) <= 1e-4) {
        door.rotation.y = target;
        continue;
      }
      if (stepLimit <= 0 || Math.abs(diff) <= stepLimit) door.rotation.y = target;
      else door.rotation.y = cur + Math.sign(diff) * stepLimit;
      continue;
    }
    // Bouncing off the stop: out and back along the way it came.
    if (ud.bounceLeft > 0) {
      ud.bounceLeft = Math.max(0, ud.bounceLeft - dt);
      const u = 1 - ud.bounceLeft / DOOR_PUSH.bounceTime;
      door.rotation.y = target - ud.bounceDir * ud.bounceAmp * Math.sin(Math.PI * u) * (1 - 0.35 * u);
      if (ud.bounceLeft === 0) door.rotation.y = target;
      continue;
    }
    if (Math.abs(diff) <= 1e-4) {
      door.rotation.y = target;
      continue;
    }
    // Eases to 55% of the push speed over the last part of the swing.
    const total = Math.max(1e-3, Math.abs(target - (ud.swingFrom ?? cur)));
    const left = Math.min(1, Math.abs(diff) / total);
    const step = ud.swingSpeed * (0.55 + 0.45 * left) * dt;
    if (step <= 0) continue;
    if (Math.abs(diff) <= step) {
      door.rotation.y = target;
      const amp = doorBounce(ud.swingSpeed);
      if (amp > 0.005) {
        ud.bounceAmp = amp;
        ud.bounceDir = Math.sign(diff);
        ud.bounceLeft = DOOR_PUSH.bounceTime;
        thuds.push(door);
      }
    } else {
      door.rotation.y = cur + Math.sign(diff) * step;
    }
  }
  return thuds;
}
