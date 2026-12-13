import * as THREE from 'three';
import { bevelBox } from '../world/shapes.js';
import { getOptionColor, normalizeAppearance } from '../data/appearance.js';
import { HAND_POSES, blendHandPose, loadFpHands, makeHand, skinTint } from './fpHands.js';
import { loadGltf } from '../world/gltf.js';

/**
 * Player action animations. One place every system asks for "the player is
 * now opening a door / sitting / loading a washer / folding…".
 *
 * First person: a pair of low-poly arms (sleeve colour from your outfit)
 * rides on the camera and plays a short keyframed pose for each action,
 * plus an optional camera dip (bending down to a washer). Arms are hidden
 * when nothing is happening, so normal walking looks the same as before.
 *
 * Third person (later): every action also fires a `maple-action` event
 * whose `clip` is the matching Mixamo animation name, so a third-person
 * body can play the full-body version of the same action.
 */

// Hand poses in camera space: x right, y up, z forward is negative.
// r = wrist rotation (x pitch, y yaw, z roll).
const REST = { p: [0.3, -0.82, -0.22], r: [0.3, 0, 0] };
// Laundry basket: hands on the outside of the side walls, palms turned in (roll),
// so they grip the basket instead of sinking into it.
const CARRY = { p: [0.145, -0.29, -0.47], r: [0.05, 0, 1.2] };
// Moving box (two hands, lower and wider than the basket).
const BOX_CARRY = { p: [0.222, -0.43, -0.6], r: [0.05, 0, 1.25] };
/** Where each forearm runs back to (camera space, right side; left is mirrored). */
const SHOULDER = [0.32, -0.85, 0.02];
const SLEEVE_LENGTH = 0.42;
const mirror = (pose) => ({ p: [-pose.p[0], pose.p[1], pose.p[2]], r: [pose.r[0], -pose.r[1], -pose.r[2]] });
const P = (x, y, z, rx = 0, ry = 0, rz = 0) => ({ p: [x, y, z], r: [rx, ry, rz] });

/**
 * Each action: duration (s) or loop period, keyframes { t, R, L, dip }.
 * L defaults to the mirror of R when `both` is set, else to REST.
 */
export const ACTIONS = {
  openDoor: {
    hand: 'grip', clip: 'Opening Door Inwards', fpClip: 'door-pull.json', duration: 0.9,
    keys: [
      { t: 0, R: REST },
      { t: 0.3, R: P(0.15, -0.27, -0.44, 0.1, 0, 0) },
      { t: 0.45, R: P(0.15, -0.27, -0.44, 0.1, 0, -0.7) },
      { t: 0.7, R: P(0.11, -0.23, -0.64, 0.15, 0, -0.7) },
      { t: 1, R: REST }
    ]
  },
  closeDoor: {
    hand: 'flat', clip: 'Opening Door Inwards', fpClip: 'door-push.json', duration: 0.85,
    keys: [
      { t: 0, R: REST },
      { t: 0.35, R: P(0.14, -0.25, -0.6, 0.15, 0, 0) },
      { t: 0.7, R: P(0.18, -0.3, -0.36, 0.05, 0, 0) },
      { t: 1, R: REST }
    ]
  },
  knock: {
    hand: 'fist', clip: 'Knocking', duration: 1.1,
    keys: [
      { t: 0, R: REST },
      { t: 0.22, R: P(0.1, -0.1, -0.4, 0.6, 0, 0) },
      { t: 0.33, R: P(0.1, -0.1, -0.5, 0.6, 0, 0) },
      { t: 0.44, R: P(0.1, -0.1, -0.4, 0.6, 0, 0) },
      { t: 0.55, R: P(0.1, -0.1, -0.5, 0.6, 0, 0) },
      { t: 0.66, R: P(0.1, -0.1, -0.4, 0.6, 0, 0) },
      { t: 0.77, R: P(0.1, -0.1, -0.5, 0.6, 0, 0) },
      { t: 1, R: REST }
    ]
  },
  press: {
    hand: 'point', clip: 'Button Pushing', duration: 0.55,
    keys: [
      { t: 0, R: REST },
      { t: 0.45, R: P(0.09, -0.14, -0.52, 0.2, 0, 0) },
      { t: 0.6, R: P(0.09, -0.14, -0.56, 0.2, 0, 0) },
      { t: 1, R: REST }
    ]
  },
  grab: {
    hand: 'hold', clip: 'Picking Up Object', duration: 0.8,
    keys: [
      { t: 0, R: REST },
      { t: 0.45, R: P(0.1, -0.22, -0.58, 0.1, 0, -0.2) },
      { t: 0.65, R: P(0.12, -0.26, -0.5, 0.2, 0, -0.4) },
      { t: 1, R: REST }
    ]
  },
  pickUp: {
    hand: 'grip', clip: 'Picking Up', fpClip: 'low-lift-shelf.json', duration: 0.95, both: true,
    keys: [
      { t: 0, R: REST },
      { t: 0.45, R: P(0.17, -0.5, -0.5, 0.5, 0, 0.1), dip: -0.35 },
      { t: 1, R: CARRY }
    ]
  },
  load: {
    hand: 'grip', clip: 'Gathering Objects', fpClip: 'mid-shelf.json', duration: 1.15, both: true,
    keys: [
      { t: 0, R: CARRY },
      { t: 0.35, R: P(0.15, -0.36, -0.6, 0.3, 0, 0.1), dip: -0.3 },
      { t: 0.6, R: P(0.13, -0.33, -0.68, 0.4, 0, 0.3), dip: -0.3 },
      { t: 1, R: REST }
    ]
  },
  unload: {
    hand: 'grip', clip: 'Gathering Objects', fpClip: 'low-lift-shelf.json', duration: 1.1, both: true,
    keys: [
      { t: 0, R: REST },
      { t: 0.4, R: P(0.13, -0.33, -0.66, 0.4, 0, 0.3), dip: -0.3 },
      { t: 0.65, R: P(0.15, -0.36, -0.55, 0.3, 0, 0.1), dip: -0.2 },
      { t: 1, R: CARRY }
    ]
  },
  handOver: {
    hand: 'grip', clip: 'Picking Up Object', duration: 0.9, both: true,
    keys: [
      { t: 0, R: CARRY },
      { t: 0.5, R: P(0.15, -0.26, -0.62, 0, 0, 0.1) },
      { t: 1, R: REST }
    ]
  },
  fold: {
    hand: 'cupped', clip: 'Folding Clothes', fpClip: 'iron-clothes.json', loop: 1.5, both: true,
    keys: [
      { t: 0, R: P(0.2, -0.4, -0.46, 0.7, 0, 0.2), dip: -0.08 },
      { t: 0.3, R: P(0.06, -0.33, -0.43, 0.7, 0, 0.6), dip: -0.08 },
      { t: 0.55, R: P(0.05, -0.4, -0.5, 0.9, 0, 0.4), dip: -0.08 },
      { t: 0.8, R: P(0.18, -0.42, -0.48, 0.7, 0, 0.1), dip: -0.08 },
      { t: 1, R: P(0.2, -0.4, -0.46, 0.7, 0, 0.2), dip: -0.08 }
    ]
  },
  restock: {
    hand: 'hold', clip: 'Picking Up Object', fpClip: 'market-sort.json', loop: 1.6, both: true,
    keys: [
      { t: 0, R: P(0.15, -0.46, -0.44, 0.5, 0, 0.1), dip: -0.15 },
      { t: 0.5, R: P(0.15, -0.06, -0.56, -0.2, 0, 0.1) },
      { t: 0.7, R: P(0.15, -0.06, -0.62, -0.2, 0, 0.1) },
      { t: 1, R: P(0.15, -0.46, -0.44, 0.5, 0, 0.1), dip: -0.15 }
    ]
  },
  typing: {
    hand: 'typing', clip: 'Typing', fpClip: 'typing-loop.json', loop: 0.85,
    keys: [
      { t: 0, R: P(0.13, -0.4, -0.42, 1.2), L: P(-0.13, -0.38, -0.42, 1.2) },
      { t: 0.5, R: P(0.12, -0.37, -0.43, 1.2), L: P(-0.14, -0.41, -0.42, 1.2) },
      { t: 1, R: P(0.13, -0.4, -0.42, 1.2), L: P(-0.13, -0.38, -0.42, 1.2) }
    ]
  },
  sit: {
    hand: 'flat', clip: 'Sitting', duration: 0.55, both: true,
    keys: [
      { t: 0, R: REST },
      { t: 0.5, R: P(0.3, -0.48, -0.28, 1.0, 0, -0.3) },
      { t: 1, R: REST }
    ]
  },
  stand: {
    hand: 'flat', clip: 'Stand Up', duration: 0.6, both: true,
    keys: [
      { t: 0, R: REST },
      { t: 0.35, R: P(0.3, -0.48, -0.3, 1.0, 0, -0.3) },
      { t: 1, R: REST }
    ]
  },
  takeKeys: {
    // Reach out palm up, the keys are dropped in, then bring them in to look at them.
    hand: 'cupped', clip: 'Picking Up Object', duration: 1.8, prop: { name: 'keys', from: 0.36, to: 0.92 },
    keys: [
      { t: 0, R: REST },
      // Palm tilted toward you (fingers up) so the keys landing in it can be seen.
      { t: 0.3, R: P(0.07, -0.16, -0.56, 0.55, 0, 0) },
      { t: 0.45, R: P(0.07, -0.17, -0.56, 0.55, 0, 0) },
      { t: 0.62, R: P(0.07, -0.16, -0.44, 0.95, 0.15, 0) },
      { t: 0.82, R: P(0.08, -0.17, -0.43, 0.95, 0.15, 0) },
      { t: 1, R: REST }
    ]
  },
  liftBox: {
    hand: 'carryBox', clip: 'Picking Up', fpClip: 'heavy-lift.json', duration: 1.05, both: true,
    keys: [
      { t: 0, R: REST },
      { t: 0.45, R: P(0.21, -0.5, -0.55, 0.3, 0, 1.25), dip: -0.4 },
      { t: 1, R: BOX_CARRY }
    ]
  },
  setBoxDown: {
    hand: 'carryBox', clip: 'Gathering Objects', fpClip: 'low-shelf.json', duration: 1.05, both: true,
    keys: [
      { t: 0, R: BOX_CARRY },
      { t: 0.5, R: P(0.21, -0.5, -0.55, 0.3, 0, 1.25), dip: -0.4 },
      { t: 0.7, R: P(0.21, -0.5, -0.55, 0.3, 0, 1.25), dip: -0.4 },
      { t: 1, R: REST }
    ]
  },
  unpack: {
    // Lift things out of a box on the floor and set them aside cleanly in front of the camera.
    hand: 'hold', clip: 'Picking Up Object', loop: 1.4, both: true,
    keys: [
      { t: 0, R: P(0.14, -0.44, -0.48, 0.42, 0, 0.18), L: P(-0.14, -0.44, -0.48, 0.42, 0, -0.18), dip: -0.26 },
      { t: 0.35, R: P(0.16, -0.26, -0.50, 0.12, 0, 0.12), L: P(-0.13, -0.42, -0.48, 0.38, 0, -0.18), dip: -0.18 },
      { t: 0.65, R: P(0.28, -0.30, -0.48, 0.18, -0.22, 0.10), L: P(-0.15, -0.40, -0.48, 0.38, 0, -0.18), dip: -0.18 },
      { t: 1, R: P(0.14, -0.44, -0.48, 0.42, 0, 0.18), L: P(-0.14, -0.44, -0.48, 0.42, 0, -0.18), dip: -0.26 }
    ]
  },
  eat: {
    hand: 'hold', clip: 'Drinking', fpClip: 'eat-standing.json', duration: 1.25,
    prop: { name: 'snack', from: 0.12, to: 0.86 },
    keys: [
      { t: 0, R: REST },
      { t: 0.35, R: P(0.05, -0.16, -0.24, -0.6, 0.3, 0) },
      { t: 0.55, R: P(0.04, -0.13, -0.2, -0.7, 0.3, 0) },
      { t: 0.75, R: P(0.05, -0.16, -0.24, -0.6, 0.3, 0) },
      { t: 1, R: REST }
    ]
  },
  drink: {
    hand: 'hold', clip: 'Drinking', fpClip: 'drink-standing.json', duration: 1.3,
    prop: { name: 'cup', from: 0.1, to: 0.88 },
    keys: [
      { t: 0, R: REST },
      { t: 0.32, R: P(0.06, -0.18, -0.26, -0.35, 0.15, 0) },
      { t: 0.58, R: P(0.04, -0.12, -0.20, -0.82, 0.15, 0) },
      { t: 0.82, R: P(0.06, -0.19, -0.27, -0.25, 0.1, 0) },
      { t: 1, R: REST }
    ]
  },
  unlockDoor: {
    // Pinch brass key between thumb & index, align with cylinder, insert, twist wrist with lock click, withdraw cleanly.
    hand: 'pinch', clip: 'Opening Door Inwards', duration: 1.05,
    prop: { name: 'keys', from: 0.08, to: 0.90 },
    keys: [
      { t: 0, R: REST },
      { t: 0.22, R: P(0.11, -0.23, -0.43, 0.12, 0.04, 0.08) },
      { t: 0.38, R: P(0.10, -0.22, -0.55, 0.14, 0.02, 0.06) },
      { t: 0.56, R: P(0.10, -0.22, -0.56, 0.15, -0.02, -1.05) },
      { t: 0.66, R: P(0.10, -0.22, -0.56, 0.15, -0.02, -0.95) },
      { t: 0.78, R: P(0.10, -0.22, -0.54, 0.14, 0.02, -0.06) },
      { t: 0.88, R: P(0.13, -0.25, -0.42, 0.10, 0, 0) },
      { t: 1, R: REST }
    ]
  },
  cook: {
    hand: 'hold', clip: 'Gathering Objects', duration: 1.45,
    prop: { name: 'spatula', from: 0.08, to: 0.9 },
    keys: [
      { t: 0, R: REST },
      { t: 0.22, R: P(0.14, -0.3, -0.48, 0.25, -0.2, 0.1) },
      { t: 0.44, R: P(0.05, -0.32, -0.54, 0.3, 0.25, -0.15) },
      { t: 0.66, R: P(0.16, -0.29, -0.50, 0.22, -0.25, 0.15) },
      { t: 0.84, R: P(0.08, -0.26, -0.46, 0.18, 0.1, -0.1) },
      { t: 1, R: REST }
    ]
  },
  wave: {
    hand: 'open', clip: 'Waving', duration: 0.95,
    keys: [
      { t: 0, R: REST },
      { t: 0.25, R: P(0.18, -0.1, -0.38, 0.45, 0, -0.25) },
      { t: 0.45, R: P(0.24, -0.09, -0.38, 0.45, 0, -0.55) },
      { t: 0.65, R: P(0.16, -0.1, -0.38, 0.45, 0, -0.2) },
      { t: 1, R: REST }
    ]
  },
  exitCar: {
    // First-time arrival exit: camera looks down at the chrome door handle,
    // left hand reaches onto the handle, pulls the latch, pushes the door open, then lowers cleanly.
    hand: 'grip', clip: 'Opening Door Inwards', duration: 1.85,
    keys: [
      { t: 0, R: REST, L: P(-0.24, -0.58, -0.26, 0.15, 0.1, 0.2), dip: 0 },
      // Reach smoothly onto the chrome door handle centered in the downward view.
      { t: 0.34, R: REST, L: P(-0.04, -0.18, -0.44, 0.22, 0.16, 0.35), dip: 0 },
      // Grip and pull the chrome latch handle inward.
      { t: 0.46, R: REST, L: P(-0.02, -0.17, -0.39, 0.25, 0.22, 0.48), dip: 0 },
      // Push the heavy pickup door outward.
      { t: 0.68, R: REST, L: P(-0.08, -0.16, -0.58, 0.12, 0.08, 0.18), dip: 0 },
      // Release and lower hand cleanly as you step out onto Maple Lane.
      { t: 0.86, R: REST, L: P(-0.24, -0.50, -0.34, 0.16, 0, 0.1), dip: 0 },
      { t: 1, R: REST, L: mirror(REST), dip: 0 }
    ]
  },
  openTruckBed: {
    // 1. Open bed cover -> 2. Unlatch & pull tailgate down flat -> 3. Drag box toward you -> 4. Lift off tailgate.
    hand: 'grip', clip: 'Picking Up', duration: 2.55, both: true, boxFrom: 0.78,
    keys: [
      { t: 0, R: REST, dip: 0 },
      // Unlatch & lift the hinged tonneau bed cover.
      { t: 0.09, R: P(0.06, -0.24, -0.54, 0.25, -0.1, -0.15), L: P(-0.22, -0.48, -0.36, 0.15, 0, 0), dip: -0.04 },
      { t: 0.22, R: P(0.18, -0.02, -0.46, -0.30, -0.05, 0.10), L: P(-0.18, -0.02, -0.46, -0.30, 0.05, -0.10), dip: 0.03 },
      // Reach down to the chrome tailgate latch, squeeze it, and pull the tailgate down flat.
      { t: 0.32, R: P(0.05, -0.28, -0.56, 0.28, -0.08, -0.18), L: P(-0.20, -0.34, -0.46, 0.22, 0.08, 0), dip: -0.08 },
      { t: 0.40, R: P(0.08, -0.32, -0.54, 0.20, -0.12, 0.28), L: P(-0.18, -0.34, -0.50, 0.22, 0.10, 0), dip: -0.10 },
      { t: 0.52, R: P(0.16, -0.44, -0.42, 0.44, 0, 0.08), L: P(-0.16, -0.44, -0.42, 0.44, 0, -0.08), dip: -0.18 },
      // Reach deep into the truck bed, grip the box, and drag it toward you onto the tailgate platform.
      { t: 0.62, R: P(0.22, -0.36, -0.72, 0.36, 0.04, 1.12), L: P(-0.22, -0.36, -0.72, 0.36, -0.04, -1.12), dip: -0.16 },
      { t: 0.76, R: P(0.22, -0.38, -0.52, 0.32, 0.05, 1.24), L: P(-0.22, -0.38, -0.52, 0.32, -0.05, -1.24), dip: -0.14 },
      // Lift the box cleanly off the tailgate platform into carry pose.
      { t: 0.88, R: P(0.21, -0.30, -0.46, 0.22, 0.04, 1.26), L: P(-0.21, -0.30, -0.46, 0.22, -0.04, -1.26), dip: -0.04 },
      { t: 1, R: BOX_CARRY, dip: 0 }
    ]
  },
  reachTruckBox: {
    // Reach into the open bed, drag the next box onto the lowered tailgate, and lift it into your arms.
    hand: 'carryBox', clip: 'Picking Up', duration: 1.50, both: true, boxFrom: 0.58,
    keys: [
      { t: 0, R: REST, dip: 0 },
      // Reach deep into the open bed to grip the box.
      { t: 0.28, R: P(0.22, -0.36, -0.72, 0.36, 0.04, 1.12), dip: -0.16 },
      // Drag the box smoothly toward you onto the tailgate platform.
      { t: 0.56, R: P(0.22, -0.38, -0.52, 0.32, 0.05, 1.24), dip: -0.14 },
      // Lift the box off the tailgate into carry pose.
      { t: 0.78, R: P(0.21, -0.30, -0.46, 0.22, 0.04, 1.26), dip: -0.04 },
      { t: 1, R: BOX_CARRY, dip: 0 }
    ]
  },
  toggleLight: {
    hand: 'point', clip: 'Toggle Light Switch', fpClip: 'light-switch.json', duration: 0.7,
    keys: [
      { t: 0, R: REST },
      { t: 0.45, R: P(0.09, -0.14, -0.52, 0.2, 0, 0) },
      { t: 0.6, R: P(0.09, -0.14, -0.56, 0.2, 0, 0) },
      { t: 1, R: REST }
    ]
  },
  grabRemote: {
    hand: 'hold', clip: 'Grab TV Remote', fpClip: 'tv-remote.json', duration: 0.9,
    prop: { name: 'remote', from: 0.14, to: 0.88 },
    keys: [
      { t: 0, R: REST },
      { t: 0.45, R: P(0.1, -0.22, -0.56, 0.12, 0, -0.2) },
      { t: 0.68, R: P(0.12, -0.25, -0.48, 0.2, 0, -0.35) },
      { t: 1, R: REST }
    ]
  },
  openFridge: {
    hand: 'grip', clip: 'Open Refrigerator', fpClip: 'fridge.json', duration: 1.0,
    keys: [
      { t: 0, R: REST },
      { t: 0.35, R: P(0.15, -0.22, -0.52, 0.1, 0, -0.4) },
      { t: 0.65, R: P(0.22, -0.22, -0.36, 0.1, 0.2, -0.4) },
      { t: 1, R: REST }
    ]
  },
  openDrawer: {
    hand: 'grip', clip: 'Open Drawer', fpClip: 'drawer.json', duration: 0.95,
    keys: [
      { t: 0, R: REST },
      { t: 0.35, R: P(0.14, -0.32, -0.54, 0.25, 0, 0) },
      { t: 0.65, R: P(0.14, -0.32, -0.36, 0.25, 0, 0) },
      { t: 1, R: REST }
    ]
  },
  eatSeated: {
    hand: 'hold', clip: 'Eat At Table', fpClip: 'eat-standing.json', duration: 1.25,
    prop: { name: 'snack', from: 0.12, to: 0.86 },
    keys: [
      { t: 0, R: REST },
      { t: 0.35, R: P(0.05, -0.16, -0.24, -0.6, 0.3, 0) },
      { t: 0.55, R: P(0.04, -0.13, -0.2, -0.7, 0.3, 0) },
      { t: 0.75, R: P(0.05, -0.16, -0.24, -0.6, 0.3, 0) },
      { t: 1, R: REST }
    ]
  },
  drinkSeated: {
    hand: 'hold', clip: 'Drink On Sofa', fpClip: 'drink-standing.json', duration: 1.3,
    prop: { name: 'cup', from: 0.1, to: 0.88 },
    keys: [
      { t: 0, R: REST },
      { t: 0.32, R: P(0.06, -0.18, -0.26, -0.35, 0.15, 0) },
      { t: 0.58, R: P(0.04, -0.12, -0.20, -0.82, 0.15, 0) },
      { t: 0.82, R: P(0.06, -0.19, -0.27, -0.25, 0.1, 0) },
      { t: 1, R: REST }
    ]
  },
  drinkDesk: {
    hand: 'hold', clip: 'Drink At Desk', fpClip: 'drink-standing.json', duration: 1.3,
    prop: { name: 'cup', from: 0.1, to: 0.88 },
    keys: [
      { t: 0, R: REST },
      { t: 0.32, R: P(0.06, -0.18, -0.26, -0.35, 0.15, 0) },
      { t: 0.58, R: P(0.04, -0.12, -0.20, -0.82, 0.15, 0) },
      { t: 0.82, R: P(0.06, -0.19, -0.27, -0.25, 0.1, 0) },
      { t: 1, R: REST }
    ]
  },
  chores: {
    hand: 'hold', clip: 'Living Room Chores', fpClip: 'chores-squat.json', duration: 1.25, both: true,
    keys: [
      { t: 0, R: REST },
      { t: 0.4, R: P(0.14, -0.48, -0.5, 0.45, 0, 0.15), dip: -0.32 },
      { t: 0.72, R: P(0.16, -0.44, -0.54, 0.35, 0, 0.2), dip: -0.28 },
      { t: 1, R: REST }
    ]
  },
  fall: {
    hand: 'open', clip: 'Fall Reaching Out', duration: 1.4, both: true,
    keys: [
      { t: 0, R: REST },
      { t: 0.35, R: P(0.24, -0.22, -0.55, -0.4, 0, -0.3), dip: -0.35 },
      { t: 0.7, R: P(0.26, -0.35, -0.5, -0.2, 0, -0.2), dip: -0.45 },
      { t: 1, R: REST }
    ]
  }
};

/** What an interactable does to your hands when you use it. */
export function actionForTarget(target) {
  const ud = (target && target.userData) || {};
  if (ud.action) return typeof ud.action === 'function' ? ud.action() : ud.action;
  if (ud.isDoor) return ud.open ? 'closeDoor' : 'openDoor';
  if (ud.isSeat || ud.kind === 'sit' || ud.kind === 'npc' || ud.isNpc) return null;
  if (ud.isMailbox || ud.kind === 'mailbox' || ud.kind === 'pickup') return 'pickUp';
  if (ud.kind === 'cook') return 'cook';
  if (ud.kind === 'fridge' || ud.isFridge) return 'openFridge';
  if (ud.kind === 'drawer' || ud.kind === 'cabinet') return 'openDrawer';
  if (ud.kind === 'light-switch' || ud.isSwitch) return 'toggleLight';
  if (ud.kind === 'tv' || ud.isTv) return 'grabRemote';
  if (ud.kind === 'vending') return 'press';
  return null;
}

const smooth = (t) => t * t * (3 - 2 * t);

function sideOf(k, side, both) {
  if (side === 'R') return k.R;
  if (k.L) return k.L;
  return both ? mirror(k.R) : REST_L;
}

function sample(keys, t, side, both) {
  let a = keys[0];
  let b = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (t >= keys[i].t && t <= keys[i + 1].t) { a = keys[i]; b = keys[i + 1]; break; }
  }
  const span = b.t - a.t;
  const k = span > 0 ? smooth((t - a.t) / span) : 1;
  const pa = sideOf(a, side, both);
  const pb = sideOf(b, side, both);
  return {
    p: pa.p.map((v, i) => v + (pb.p[i] - v) * k),
    r: pa.r.map((v, i) => v + (pb.r[i] - v) * k),
    dip: (a.dip || 0) + ((b.dip || 0) - (a.dip || 0)) * k
  };
}
const REST_L = mirror(REST);

function lerpPose(a, b, k) {
  return { p: a.p.map((v, i) => v + (b.p[i] - v) * k), r: a.r.map((v, i) => v + (b.r[i] - v) * k) };
}

function buildArm(sleeveMat, skinMat, side) {
  const arm = new THREE.Group();
  arm.name = 'fp-arm-' + side;
  const dir = side === 'R' ? 1 : -1;

  // Sculpted organic palm (tapered rounded palm + heel + knuckle ridge).
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), skinMat);
  palm.scale.set(0.92, 0.36, 1.05);
  palm.position.set(0, 0, 0.005);

  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), skinMat);
  heel.scale.set(0.95, 0.52, 0.9);
  heel.position.set(dir * 0.004, -0.004, 0.034);

  const knuckles = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.056, 6, 10), skinMat);
  knuckles.rotation.z = Math.PI / 2;
  knuckles.position.set(0, 0.003, -0.036);

  arm.add(palm, heel, knuckles);

  // Four individually sculpted fingers (index, middle, ring, pinky) with gentle natural curl.
  const fingerSpecs = [
    { x: -dir * 0.027, len: 0.034, rad: 0.0085, curl: 0.24, splay: -dir * 0.06 },
    { x: -dir * 0.009, len: 0.039, rad: 0.0088, curl: 0.28, splay: -dir * 0.015 },
    { x:  dir * 0.010, len: 0.035, rad: 0.0082, curl: 0.32, splay:  dir * 0.03 },
    { x:  dir * 0.027, len: 0.027, rad: 0.0072, curl: 0.36, splay:  dir * 0.08 }
  ];
  for (const f of fingerSpecs) {
    const base = new THREE.Group();
    base.position.set(f.x, 0.002, -0.04);
    base.rotation.set(f.curl, f.splay, 0);
    const prox = new THREE.Mesh(new THREE.CapsuleGeometry(f.rad, f.len * 0.55, 6, 8), skinMat);
    prox.rotation.x = Math.PI / 2;
    prox.position.z = -f.len * 0.38;
    const tipPivot = new THREE.Group();
    tipPivot.position.set(0, 0, -f.len * 0.72);
    tipPivot.rotation.x = f.curl * 1.15;
    const dist = new THREE.Mesh(new THREE.CapsuleGeometry(f.rad * 0.86, f.len * 0.42, 6, 8), skinMat);
    dist.rotation.x = Math.PI / 2;
    dist.position.z = -f.len * 0.32;
    tipPivot.add(dist);
    base.add(prox, tipPivot);
    arm.add(base);
  }

  // Opposable two-segment thumb angled naturally at the side of the palm.
  const thumbBase = new THREE.Group();
  thumbBase.position.set(-dir * 0.034, -0.004, 0.014);
  thumbBase.rotation.set(0.18, -dir * 0.58, dir * 0.32);
  const thumbProx = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.024, 6, 8), skinMat);
  thumbProx.rotation.x = Math.PI / 2;
  thumbProx.position.z = -0.018;
  const thumbTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.020, 6, 8), skinMat);
  thumbTip.rotation.x = Math.PI / 2 + 0.22;
  thumbTip.position.set(0, -0.004, -0.042);
  thumbBase.add(thumbProx, thumbTip);
  arm.add(thumbBase);

  // Smooth tapered wrist leading into the forearm cuff.
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.029, 0.068, 16), skinMat);
  wrist.rotation.x = Math.PI / 2;
  wrist.scale.set(1.04, 1, 0.80);
  wrist.position.set(0, -0.004, 0.072);
  arm.add(wrist);

  // Slim tapered forearm sleeve with realistic ribbed cuff & jacket trim (matches character outfit).
  const sleeve = new THREE.Group();
  sleeve.name = 'fp-sleeve-' + side;
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.039, SLEEVE_LENGTH, 18), sleeveMat);
  forearm.rotation.x = Math.PI / 2;
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.031, 0.046, 18), sleeveMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.z = -SLEEVE_LENGTH / 2 + 0.023;
  const cuffTrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.0325, 0.0022, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0x6e7888, roughness: 0.35, metalness: 0.72, fog: false })
  );
  cuffTrim.position.z = -SLEEVE_LENGTH / 2 + 0.008;
  cuffTrim.visible = false;
  sleeve.add(forearm, cuff, cuffTrim);
  sleeve.userData.forearm = forearm;
  sleeve.userData.cuff = cuff;
  sleeve.userData.cuffTrim = cuffTrim;

  arm.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; } });
  sleeve.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; } });
  arm.userData.sleeve = sleeve;
  // The simple-shape hand stays as a fallback until the real hand model loads.
  arm.userData.procedural = [...arm.children];
  arm.userData.shoulder = new THREE.Vector3(side === 'R' ? SHOULDER[0] : -SHOULDER[0], SHOULDER[1], SHOULDER[2]);
  return arm;
}

const WRIST_LOCAL = new THREE.Vector3(0, -0.006, 0.095);
const _wrist = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _back = new THREE.Vector3(0, 0, 1);
function layForearm(arm) {
  const sleeve = arm.userData.sleeve;
  arm.updateMatrix();
  _wrist.copy(WRIST_LOCAL).applyMatrix4(arm.matrix);
  _dir.copy(arm.userData.shoulder).sub(_wrist).normalize();
  sleeve.position.copy(_wrist).addScaledVector(_dir, SLEEVE_LENGTH / 2);
  sleeve.quaternion.setFromUnitVectors(_back, _dir);
}

function buildKeys() {
  const g = new THREE.Group();
  g.name = 'fp-keys';
  const steel = new THREE.MeshStandardMaterial({ color: 0xc8cfd6, metalness: 0.88, roughness: 0.24, fog: false });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd6aa52, metalness: 0.86, roughness: 0.26, fog: false });
  const silver = new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.88, roughness: 0.22, fog: false });
  const leather = new THREE.MeshStandardMaterial({ color: 0x6e2b26, metalness: 0.05, roughness: 0.72, fog: false });

  // Split metallic keyring at the base.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0135, 0.0022, 10, 22), steel);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  function makeDetailedKey(mat, { angle = 0, len = 0.044, bowRadius = 0.0115 } = {}) {
    const key = new THREE.Group();
    // Rounded bow with keyhole cutout ring
    const bowOuter = new THREE.Mesh(new THREE.CylinderGeometry(bowRadius, bowRadius, 0.0028, 12), mat);
    bowOuter.position.z = -0.022;
    const bowRing = new THREE.Mesh(new THREE.TorusGeometry(bowRadius * 0.42, 0.0016, 6, 12), mat);
    bowRing.rotation.x = Math.PI / 2;
    bowRing.position.set(0, 0.0012, -0.017);
    // Shoulder collar
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0034, 0.004), mat);
    collar.position.z = -0.033;
    // Grooved key blade
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.0056, 0.0024, len), mat);
    blade.position.z = -0.035 - len / 2;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.0032, len * 0.92), mat);
    ridge.position.set(0.0012, 0, -0.035 - len / 2);
    key.add(bowOuter, bowRing, collar, blade, ridge);
    // Sculpted bitting teeth along the blade edge
    const teeth = [0.22, 0.42, 0.64, 0.82];
    const depths = [0.0032, 0.0044, 0.0028, 0.0040];
    teeth.forEach((f, idx) => {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(depths[idx], 0.0022, 0.0042), mat);
      tooth.position.set(-0.0028 - depths[idx] * 0.35, 0, -0.035 - len * f);
      key.add(tooth);
    });
    key.rotation.y = angle;
    return key;
  }

  // Primary brass house key pointing straight forward (-z) for unlocking the door.
  g.add(makeDetailedKey(brass, { angle: 0.0, len: 0.046, bowRadius: 0.012 }));
  // Secondary silver mailbox key fanned neatly to the side.
  g.add(makeDetailedKey(silver, { angle: -0.58, len: 0.036, bowRadius: 0.010 }));

  // Rounded burgundy leather Maple Lane key fob with brass eyelet.
  const fob = new THREE.Group();
  const fobBody = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0085, 0.0038, 12), leather);
  fobBody.scale.set(1.0, 1.0, 1.55);
  fobBody.position.set(0, 0, 0.024);
  const eyelet = new THREE.Mesh(new THREE.TorusGeometry(0.003, 0.0009, 6, 12), brass);
  eyelet.rotation.x = Math.PI / 2;
  eyelet.position.set(0, 0, 0.014);
  fob.add(fobBody, eyelet);
  fob.rotation.y = 0.45;
  g.add(fob);

  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
  return g;
}

function buildBox() {
  const g = new THREE.Group();
  g.name = 'fp-box';
  const card = new THREE.MeshLambertMaterial({ color: 0xb98d5b });
  const tape = new THREE.MeshLambertMaterial({ color: 0xd9c9a3 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.3), card);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.004, 0.302), tape);
  strip.position.y = 0.131;
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.362, 0.003, 0.004), new THREE.MeshLambertMaterial({ color: 0x8a6640 }));
  seam.position.y = 0.131;
  g.add(body, strip, seam);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  return g;
}

function buildBasket() {
  const g = new THREE.Group();
  g.name = 'fp-basket';
  const plastic = new THREE.MeshLambertMaterial({ color: 0xe8e4d8 });
  const parts = [
    [0.38, 0.02, 0.26, 0, -0.08, 0],
    [0.38, 0.16, 0.02, 0, 0, 0.12], [0.38, 0.16, 0.02, 0, 0, -0.12],
    [0.02, 0.16, 0.26, 0.18, 0, 0], [0.02, 0.16, 0.26, -0.18, 0, 0]
  ];
  for (const [w, h, d, x, y, z] of parts) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plastic);
    m.position.set(x, y, z);
    g.add(m);
  }
  const load = new THREE.MeshLambertMaterial({ color: 0x8a6d52 });
  const clothes = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), load);
  clothes.scale.set(1.15, 0.5, 0.8);
  clothes.position.y = 0.06;
  g.add(clothes);
  const stack = new THREE.Group();
  const stackColors = [0x4a7fb8, 0xd8d2c4, 0xb85a4a, 0x5d8a5a];
  stackColors.forEach((c, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.3 - i * 0.02, 0.035, 0.2), new THREE.MeshLambertMaterial({ color: c }));
    m.position.y = -0.05 + i * 0.037;
    stack.add(m);
  });
  g.add(stack);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  g.userData.setLoad = (kind) => {
    clothes.visible = kind !== 'folded';
    stack.visible = kind === 'folded';
    load.color.setHex(kind === 'wet' ? 0x3d4f66 : kind === 'dry' ? 0xc9b8e0 : 0x8a6d52);
  };
  return g;
}

function buildSnack() {
  const g = new THREE.Group();
  g.name = 'fp-snack';
  const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.022, 0.095), new THREE.MeshLambertMaterial({ color: 0x9b3b2c }));
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.024, 0.026), new THREE.MeshLambertMaterial({ color: 0xe2c37c }));
  g.add(wrap, stripe);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  return g;
}

function buildCup() {
  const g = new THREE.Group();
  g.name = 'fp-cup';
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.105, 10), new THREE.MeshLambertMaterial({ color: 0xd8cfc0 }));
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.032, 0.042, 10), new THREE.MeshLambertMaterial({ color: 0x8d6744 }));
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.012, 10), new THREE.MeshLambertMaterial({ color: 0x26282b }));
  lid.position.y = 0.056;
  g.add(body, sleeve, lid);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  return g;
}

function buildSpatula() {
  const g = new THREE.Group();
  g.name = 'fp-spatula';
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.14), new THREE.MeshLambertMaterial({ color: 0x3b2a1d }));
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.004, 0.09), new THREE.MeshLambertMaterial({ color: 0x9ba2a8 }));
  neck.position.z = -0.105;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.004, 0.075), new THREE.MeshLambertMaterial({ color: 0x878f96 }));
  blade.position.set(0, -0.006, -0.18);
  blade.rotation.x = 0.14;
  g.add(handle, neck, blade);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  return g;
}

function buildRemote() {
  const g = new THREE.Group();
  g.name = 'fp-remote';
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.015, 0.145),
    new THREE.MeshLambertMaterial({ color: 0x22262e, fog: false })
  );
  const powerBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.004, 10),
    new THREE.MeshLambertMaterial({ color: 0xd93829, fog: false })
  );
  powerBtn.position.set(-0.011, 0.0085, -0.052);
  const dpad = new THREE.Mesh(
    new THREE.TorusGeometry(0.011, 0.0026, 6, 14),
    new THREE.MeshLambertMaterial({ color: 0x454c58, fog: false })
  );
  dpad.rotation.x = Math.PI / 2;
  dpad.position.set(0, 0.0085, -0.018);
  const okBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 10),
    new THREE.MeshLambertMaterial({ color: 0x626b78, fog: false })
  );
  okBtn.position.set(0, 0.0085, -0.018);
  const irTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.004, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0x5c1919, fog: false })
  );
  irTip.position.set(0, 0, -0.073);
  g.add(body, powerBtn, dpad, okBtn, irTip);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  return g;
}

const FP_TRACK_BASE = './assets/characters/fp-actions/';
const fpTrackCache = new Map();

function loadFpTrack(file) {
  if (!file || typeof fetch !== 'function' || typeof window === 'undefined') return null;
  const cached = fpTrackCache.get(file);
  if (cached !== undefined) return cached && typeof cached.then === 'function' ? null : cached;
  const p = fetch(FP_TRACK_BASE + file)
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => { fpTrackCache.set(file, data); return data; })
    .catch(() => { fpTrackCache.set(file, null); return null; });
  fpTrackCache.set(file, p);
  return null;
}

export function sampleFpTrack(track, t, def) {
  if (!track || !track.frames || !Array.isArray(track.R)) return null;
  const n = track.frames;
  const u = Math.max(0, Math.min(1, t)) * (n - 1);
  const i0 = Math.min(n - 1, Math.floor(u));
  const i1 = Math.min(n - 1, i0 + 1);
  const f = u - i0;
  const lerpArr = (arr, stride) => {
    const out = new Array(stride);
    const o0 = i0 * stride;
    const o1 = i1 * stride;
    for (let k = 0; k < stride; k++) out[k] = arr[o0 + k] + (arr[o1 + k] - arr[o0 + k]) * f;
    return out;
  };
  const r6 = lerpArr(track.R, 6);
  const l6 = track.L ? lerpArr(track.L, 6) : null;
  let R = { p: r6.slice(0, 3), r: r6.slice(3, 6) };
  let L = (track.both || def.both) && l6 ? { p: l6.slice(0, 3), r: l6.slice(3, 6) } : REST_L;
  const dip = Array.isArray(track.dip) ? track.dip[i0] + (track.dip[i1] - track.dip[i0]) * f : 0;

  // Smoothly rise from REST and return to REST on non-looping one-off clips.
  if (!def.loop) {
    const edgeIn = smooth(Math.min(1, t / 0.14));
    const edgeOut = smooth(Math.min(1, (1 - t) / 0.16));
    const env = Math.min(edgeIn, edgeOut);
    R = lerpPose(REST, R, env);
    if (track.both || def.both) L = lerpPose(REST_L, L, env);
  }

  const toFingers = (arr) => {
    if (!arr) return null;
    const c = lerpArr(arr, 5);
    return { index: c[0], middle: c[1], ring: c[2], pinky: c[3], thumb: c[4], spread: 0.05 };
  };
  return {
    R,
    L,
    dip,
    fR: toFingers(track.fR),
    fL: (track.both || def.both) ? toFingers(track.fL) : null
  };
}

export function createPlayerActions({ camera, appearance = null } = {}) {
  let fabricBump = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 64, 64);
      for (let y = 0; y < 64; y += 2) {
        for (let x = 0; x < 64; x += 2) {
          const v = ((x + y) % 4 === 0) ? 148 : 112;
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
      fabricBump = new THREE.CanvasTexture(c);
      fabricBump.wrapS = THREE.RepeatWrapping;
      fabricBump.wrapT = THREE.RepeatWrapping;
      fabricBump.repeat.set(4, 8);
    }
  }
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x4a90d9,
    roughness: 0.84,
    metalness: 0,
    bumpMap: fabricBump,
    bumpScale: 0.003,
    fog: false
  });
  const cuffBandMat = new THREE.MeshStandardMaterial({
    color: 0x20242c,
    roughness: 0.55,
    metalness: 0.18,
    fog: false
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0b896, roughness: 0.62, metalness: 0, fog: false });
  const rig = new THREE.Group();
  rig.name = 'fp-arms';
  const armR = buildArm(sleeveMat, skinMat, 'R');
  const armL = buildArm(sleeveMat, skinMat, 'L');
  const basket = buildBasket();
  basket.scale.setScalar(0.62);
  basket.visible = false;
  const box = buildBox();
  box.visible = false;
  const keys = buildKeys();
  keys.position.set(0, -0.008, -0.018);
  keys.scale.setScalar(1.25);
  keys.visible = false;
  const snack = buildSnack();
  snack.position.set(0, 0.024, -0.025);
  snack.visible = false;
  const cup = buildCup();
  cup.position.set(0, 0.038, -0.03);
  cup.visible = false;
  const spatula = buildSpatula();
  spatula.position.set(0, 0.015, -0.04);
  spatula.visible = false;
  const remote = buildRemote();
  remote.position.set(0, 0.014, -0.032);
  remote.rotation.set(-0.08, 0, 0);
  remote.visible = false;
  const handProps = { keys, snack, cup, spatula, remote };
  armR.add(keys, snack, cup, spatula, remote);
  rig.add(armR, armL, armR.userData.sleeve, armL.userData.sleeve, basket, box);
  // Poses are authored for a ~60° view; lift them so hands sit in the lower third of the screen.
  rig.position.set(0, 0.09, 0);
  rig.visible = false;
  if (camera) camera.add(rig);

  // Realistic hands (fp-hands.glb) replace the simple-shape hands once loaded.
  const hands = { R: null, L: null };
  let skinHex = 0xe0b896;
  let slimHands = false;
  function applySkinTone() {
    for (const h of Object.values(hands)) {
      if (!h) continue;
      if (typeof h.setProportions === 'function') h.setProportions(slimHands);
      h.object.traverse((o) => {
        if (o.isMesh && o.material && o.material.name === 'hands-skin') skinTint(o.material.color, skinHex);
      });
    }
  }
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    loadFpHands(loadGltf).then(() => {
      for (const [side, arm] of [['R', armR], ['L', armL]]) {
        const h = makeHand(side);
        if (!h) continue;
        arm.add(h.object);
        for (const part of arm.userData.procedural) part.visible = false;
        hands[side] = h;
      }
      applySkinTone();
    }).catch(() => { /* keep the simple hands */ });
  }
  let handClock = 0;
  const typingPose = (phase) => {
    const tap = (k) => Math.max(0, Math.sin(handClock * 13 + phase + k * 1.7));
    return { index: 0.25 + 0.3 * tap(0), middle: 0.28 + 0.3 * tap(1), ring: 0.3 + 0.25 * tap(2), pinky: 0.34 + 0.2 * tap(3), thumb: 0.2, spread: 0.1 };
  };
  /** Finger pose for one hand this frame. */
  function fingerPose(side, base, t, def) {
    if (!def) return base;
    const usesSide = side === 'R' || def.both || def.keys.some((k) => k.L);
    if (!usesSide) return base;
    if (def.hand === 'typing') return typingPose(side === 'R' ? 0 : 2.1);
    let preset = HAND_POSES[def.hand] || base;
    // Keys: palm open to receive them, then the fingers close around them.
    if (current && current.name === 'takeKeys') preset = blendHandPose(HAND_POSES.cupped, HAND_POSES.hold, Math.min(1, Math.max(0, (t - 0.42) / 0.12)));
    if (def.loop) return preset;
    const inK = Math.min(1, t / 0.3);
    const outK = Math.max(0, (t - 0.85) / 0.15);
    const fromStart = blendHandPose(base, preset, inK * inK * (3 - 2 * inK));
    return blendHandPose(fromStart, base, outK);
  }
  function setFingers(R, L) {
    // A tiny idle movement so resting hands never look frozen.
    const breathe = Math.sin(handClock * 1.3) * 0.025;
    const lift = (p) => ({ ...p, index: p.index + breathe, middle: p.middle + breathe, ring: p.ring + breathe * 1.2, pinky: p.pinky + breathe * 1.4 });
    if (hands.R) hands.R.setPose(lift(R));
    if (hands.L) hands.L.setPose(lift(L));
  }

  let current = null; // { name, def, t, elapsed, loop, duration }
  let carry = null;   // null, a laundry load kind ('dirty' | 'wet' | 'dry' | 'folded') or 'box'
  let shown = 0;      // 0..1 fade of the arms rig
  let dip = 0;

  function applyLook(data) {
    const s = normalizeAppearance(data);
    const isMariaMaple = s.outfit === 'mariaMaple';
    const isMariaJacket = s.outfit === 'maria';
    const isMariaNoJacket = s.outfit === 'mariaNoJacket' || s.outfit === 'mariaLight';
    slimHands = isMariaMaple || isMariaJacket || isMariaNoJacket;
    skinMat.color.set(getOptionColor('skin', s.skin));
    skinHex = skinMat.color.getHex();
    if (isMariaJacket) {
      // Sleek matte charcoal-black Cyber Pop jacket sleeves with metallic cuff trim.
      sleeveMat.color.setHex(0x22252e);
      sleeveMat.roughness = 0.56;
      sleeveMat.metalness = 0.14;
      sleeveMat.bumpScale = 0.004;
    } else if (isMariaMaple || isMariaNoJacket) {
      // Bare forearms matching Maria's skin tone (short-sleeve Maple Lane tee / no jacket).
      sleeveMat.color.copy(skinMat.color);
      sleeveMat.roughness = 0.62;
      sleeveMat.metalness = 0;
      sleeveMat.bumpScale = 0;
    } else {
      sleeveMat.color.set(getOptionColor('shirt', s.shirt));
      sleeveMat.roughness = 0.84;
      sleeveMat.metalness = 0;
      sleeveMat.bumpScale = 0.003;
    }
    for (const arm of [armR, armL]) {
      const sl = arm.userData.sleeve;
      if (!sl) continue;
      if (sl.userData.cuff) sl.userData.cuff.material = isMariaNoJacket ? cuffBandMat : sleeveMat;
      if (sl.userData.cuffTrim) sl.userData.cuffTrim.visible = isMariaJacket;
    }
    applySkinTone();
  }
  if (appearance) {
    applyLook(appearance.get());
    if (typeof appearance.onChange === 'function') appearance.onChange(applyLook);
  }

  function emit(name, def, extra = {}) {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('maple-action', {
      detail: { name, clip: def ? def.clip : null, duration: def ? (def.duration || null) : null, loop: !!(def && def.loop), carrying: carry, ...extra }
    }));
  }

  // Preload the most common everyday ActorCore FP hand tracks in the browser so first use is instant.
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    for (const f of ['door-pull.json', 'door-push.json', 'light-switch.json', 'tv-remote.json', 'heavy-lift.json', 'low-shelf.json', 'low-lift-shelf.json']) {
      loadFpTrack(f);
    }
  }

  /** Play a named action. Looping actions run until stop() (or `duration` seconds if given). */
  function play(name, opts = {}) {
    const def = ACTIONS[name];
    if (!def) return false;
    if (def.fpClip) loadFpTrack(def.fpClip);
    current = {
      name, def,
      elapsed: 0,
      loop: !!def.loop,
      duration: opts.duration != null ? opts.duration : (def.loop ? Infinity : def.duration),
      hold: opts.hold != null ? opts.hold : null // development: freeze at this 0..1 point
    };
    emit(name, def, { duration: Number.isFinite(current.duration) ? current.duration : null });
    return true;
  }

  function stop(name) {
    if (!current || (name && current.name !== name)) return;
    current = null;
    emit('idle', null);
  }

  /** Show (or with null, hide) the laundry basket, or with 'box' a moving box, in your hands. */
  function setCarry(kind) {
    carry = kind || null;
    basket.visible = !!carry && carry !== 'box';
    box.visible = carry === 'box';
    if (carry && carry !== 'box') basket.userData.setLoad(carry);
    emit('carry', carry ? { clip: 'Carrying', loop: true } : null);
  }

  const tmp = new THREE.Euler();
  function pose(arm, s) {
    arm.position.set(s.p[0], s.p[1], s.p[2]);
    tmp.set(s.r[0], s.r[1], s.r[2]);
    arm.rotation.copy(tmp);
  }

  function update(delta) {
    const dt = Math.max(0, Math.min(0.1, Number(delta) || 0));
    handClock += dt;
    const handBase = carry === 'box' ? HAND_POSES.carryBox : (carry ? HAND_POSES.grip : HAND_POSES.relaxed);
    let fingersR = handBase;
    let fingersL = handBase;
    const hold = carry === 'box' ? BOX_CARRY : CARRY;
    const swayX = carry ? Math.sin(handClock * 1.9) * 0.008 : 0;
    const swayY = carry ? Math.sin(handClock * 3.8) * 0.006 : 0;
    const holdSway = carry ? { p: [hold.p[0] + swayX, hold.p[1] + swayY, hold.p[2]], r: hold.r } : REST;
    const holdSwayL = carry ? { p: [-hold.p[0] + swayX, hold.p[1] + swayY, hold.p[2]], r: mirror(hold).r } : REST_L;
    let R = holdSway;
    let L = holdSwayL;
    let propT = -1;
    let targetDip = 0;
    let active = !!carry;
    if (current) {
      current.elapsed += dt;
      const { def } = current;
      let t;
      if (current.hold != null) {
        t = current.hold;
      } else if (current.loop) {
        t = (current.elapsed % def.loop) / def.loop;
        if (current.elapsed >= current.duration) { stop(); }
      } else {
        t = Math.min(1, current.elapsed / current.duration);
      }
      if (current) {
        const track = def.fpClip ? loadFpTrack(def.fpClip) : null;
        const sampled = track ? sampleFpTrack(track, t, def) : null;
        if (sampled) {
          R = sampled.R;
          L = sampled.L;
          targetDip = sampled.dip;
          const baseFR = fingerPose('R', handBase, t, def);
          const baseFL = fingerPose('L', handBase, t, def);
          // Blend ActorCore finger curls with preset poses so held props stay gripped cleanly.
          const blendW = def.prop ? 0.35 : 0.72;
          fingersR = sampled.fR ? blendHandPose(baseFR, sampled.fR, blendW) : baseFR;
          fingersL = sampled.fL ? blendHandPose(baseFL, sampled.fL, blendW) : baseFL;
        } else {
          const a = sample(def.keys, t, 'R', def.both);
          const b = sample(def.keys, t, 'L', def.both);
          R = a; L = b; targetDip = a.dip;
          fingersR = fingerPose('R', handBase, t, def);
          fingersL = fingerPose('L', handBase, t, def);
        }
        propT = t;
        active = true;
        // A one-off ending on its own is not a cancel: the third-person clip may run longer.
        if (!current.loop && t >= 1) current = null;
      }
    }
    shown += ((active ? 1 : 0) - shown) * Math.min(1, dt * 12);
    rig.visible = shown > 0.02;
    if (rig.visible) {
      setFingers(fingersR, fingersL);
      // Fade in/out by sliding from the rest pose, so arms rise into view.
      pose(armR, lerpPose(REST, R, shown));
      pose(armL, lerpPose(REST_L, L, shown));
      layForearm(armR);
      layForearm(armL);
      const midX = (armR.position.x + armL.position.x) / 2;
      const midY = (armR.position.y + armL.position.y) / 2;
      const midZ = (armR.position.z + armL.position.z) / 2;
      // Folding needs both hands on the table, so the basket is set down meanwhile.
      basket.visible = !!carry && carry !== 'box' && !(current && current.name === 'fold');
      if (basket.visible) {
        basket.position.set(midX, midY + 0.005, midZ);
        basket.rotation.set(0.1, 0, 0);
      }
      // The box sits between the palms (it shows only once grabbed, or until set down).
      const boxFrom = current && current.def.boxFrom != null ? current.def.boxFrom : 0;
      box.visible = (carry === 'box' && (!current || propT >= boxFrom)) ||
        !!(current && current.name === 'setBoxDown' && propT < 0.7);
      if (box.visible) {
        box.position.set(midX, midY + 0.02, midZ);
        box.rotation.set(0.05, 0, 0);
      }
      const prop = current && current.def.prop;
      for (const [name, mesh] of Object.entries(handProps)) {
        mesh.visible = !!(prop && prop.name === name && propT >= prop.from && propT <= prop.to);
      }
      if (keys.visible) {
        if (current && current.name === 'unlockDoor') {
          // Pinched cleanly between thumb & index finger, brass blade pointing straight into the lock.
          keys.position.set(-0.014, -0.015, -0.036);
          keys.rotation.set(0.06, 0, Math.PI / 2);
        } else {
          // Resting snugly inside the cupped palm (takeKeys).
          keys.position.set(0, -0.008, -0.018);
          keys.rotation.set(0, 0, 0);
        }
      }
    }
    dip += (targetDip - dip) * Math.min(1, dt * 10);
    if (camera && Math.abs(dip) > 0.001) camera.position.y += dip;
    rig.userData.dip = dip;
    rig.userData.active = rig.visible || Math.abs(dip) > 0.004 || !!current || !!carry;
  }

  const gripRotation = new THREE.Quaternion();
  const cameraInverse = new THREE.Quaternion();
  function drive(grips) {
    rig.visible = true;
    basket.visible = box.visible = false;
    for (const mesh of Object.values(handProps)) mesh.visible = false;
    rig.updateWorldMatrix(true, false);
    camera.getWorldQuaternion(cameraInverse).invert();
    for (const [index, arm] of [armL, armR].entries()) {
      const grip = grips[index];
      grip.getWorldPosition(arm.position);
      rig.worldToLocal(arm.position);
      grip.getWorldQuaternion(gripRotation);
      arm.quaternion.copy(cameraInverse).multiply(gripRotation);
      arm.rotateZ(index ? -0.54 : 0.54);
      layForearm(arm);
    }
    setFingers(HAND_POSES.grip, HAND_POSES.grip);
  }

  return {
    drive,
    play,
    stop,
    setCarry,
    update,
    get current() { return current ? current.name : null; },
    get carrying() { return carry; },
    get dip() { return dip; },
    rig
  };
}
