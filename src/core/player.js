import * as THREE from 'three';
import { PLAYER_RADIUS, resolveMoveStepped } from '../systems/collision.js';

export function createPlayer(camera, scene) {
  const player = {
    position: new THREE.Vector3(0, 1.6, -1.15),
    radius: PLAYER_RADIUS,
    velocity: new THREE.Vector3(),
    rotation: new THREE.Euler(0, 0, 0, 'YXZ'),
    speed: 3.3,
    // Hold Shift (or push the phone joystick all the way) to run.
    runSpeed: 6.5,
    running: false,
    jumpSpeed: 6,
    onGround: true,
    keys: { forward: false, back: false, left: false, right: false, jump: false, down: false, run: false },
    // Development fly mode: move where you look, Space up, C / Ctrl down, no walls or gravity.
    fly: false,
    flySpeed: 10,
    mouseX: 0,
    mouseY: 0,
    joystickX: 0,
    joystickY: 0,
    // Set by systems/approach.js while stepping up to something: a world XZ
    // direction and speed that stand in for the movement keys.
    autoMove: null
  };

  camera.position.copy(player.position);
  scene.add(camera);

  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const move = new THREE.Vector3();
  const moveVel = new THREE.Vector3();
  const targetVel = new THREE.Vector3();

  player.update = function(delta) {
    // Rotation
    // Look speed and invert come from the Controls settings (settings.js).
    const look = 0.002 * (this.lookSensitivity || 1);
    this.rotation.y -= this.mouseX * look;
    this.rotation.x -= this.mouseY * look * (this.invertY ? -1 : 1);
    this.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.rotation.x));
    camera.quaternion.setFromEuler(this.rotation);
    this.mouseX = 0;
    this.mouseY = 0;

    // Movement
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    move.set(0, 0, 0);
    if (this.fly) {
      if (this.keys.forward) move.add(forward);
      if (this.keys.back) move.sub(forward);
      if (this.keys.left) move.sub(right);
      if (this.keys.right) move.add(right);
      if (Math.abs(this.joystickX) > 0.1 || Math.abs(this.joystickY) > 0.1) {
        move.set(0, 0, 0).addScaledVector(right, this.joystickX).addScaledVector(forward, this.joystickY);
      }
      if (this.keys.jump) move.y += 1;
      if (this.keys.down) move.y -= 1;
      if (move.lengthSq() > 0) move.normalize().multiplyScalar(this.flySpeed * delta);
      moveVel.set(0, 0, 0);
      this.position.add(move);
      this.position.y = Math.max(0.4, this.position.y);
      this.velocity.y = 0;
      this.onGround = false;
      camera.position.copy(this.position);
      return;
    }
    forward.y = 0; right.y = 0;
    forward.normalize(); right.normalize();

    if (this.keys.forward) move.add(forward);
    if (this.keys.back) move.sub(forward);
    if (this.keys.left) move.sub(right);
    if (this.keys.right) move.add(right);

    // Joystick override
    if (Math.abs(this.joystickX) > 0.1 || Math.abs(this.joystickY) > 0.1) {
      move.set(0, 0, 0)
        .addScaledVector(right, this.joystickX)
        .addScaledVector(forward, this.joystickY);
    }

    const stick = Math.hypot(this.joystickX, this.joystickY);
    const auto = this.autoMove;
    if (auto) move.set(auto.x, 0, auto.z);
    const hasInput = move.lengthSq() > 0;
    this.running = !auto && hasInput && (this.keys.run || stick > 0.92);
    if (hasInput) {
      const targetSpeed = auto ? Math.min(this.speed, auto.speed || this.speed) : (this.running ? this.runSpeed : this.speed);
      targetVel.copy(move).normalize().multiplyScalar(targetSpeed);
    } else {
      targetVel.set(0, 0, 0);
    }
    // Smooth acceleration & braking so footsteps stay synced with ground movement.
    const rate = hasInput ? 12 : 16;
    const alpha = 1 - Math.exp(-rate * Math.min(delta, 0.1));
    moveVel.lerp(targetVel, alpha);
    if (!hasInput && moveVel.lengthSq() < 0.0004) moveVel.set(0, 0, 0);
    move.copy(moveVel).multiplyScalar(delta);

    const getFloor = scene.userData && typeof scene.userData.getFloorHeight === 'function'
      ? scene.userData.getFloorHeight
      : null;
    const prevFloorY = Math.max(0, this.position.y - 1.6);
    const currentFloorY = getFloor ? getFloor(this.position.x, this.position.z, prevFloorY) : 0;
    if (scene.userData) scene.userData.playerFloorY = currentFloorY;

    const world = scene.userData && scene.userData.colliders;
    if (world && typeof world.resolveMove === 'function') {
      // Stepped so a long frame (up to 0.45 m of movement) cannot pass through a thin wall.
      const resolved = resolveMoveStepped(world, this.position.x, this.position.z, move.x, move.z, this.radius);
      this.position.x = resolved.x;
      this.position.z = resolved.z;
    } else {
      this.position.x += move.x;
      this.position.z += move.z;
    }

    const targetFloorY = getFloor ? getFloor(this.position.x, this.position.z, currentFloorY) : 0;
    const minEyeY = targetFloorY + 1.6;
    if (scene.userData) scene.userData.playerFloorY = targetFloorY;

    // Simple gravity + jump (also follows stairs smoothly up and down)
    this.velocity.y -= 20 * delta;
    if (this.keys.jump && this.onGround) {
      this.velocity.y = this.jumpSpeed;
      this.onGround = false;
    }
    this.position.y += this.velocity.y * delta;
    if (this.onGround && Math.abs(targetFloorY - currentFloorY) > 0.001 && Math.abs(targetFloorY - currentFloorY) < 0.85) {
      // Smoothly step up/down stairs without bouncing or falling through.
      this.position.y = minEyeY;
      this.velocity.y = 0;
    } else if (this.position.y < minEyeY) {
      this.position.y = minEyeY;
      this.velocity.y = 0;
      this.onGround = true;
    }
    camera.position.copy(this.position);
  };

  return player;
}
