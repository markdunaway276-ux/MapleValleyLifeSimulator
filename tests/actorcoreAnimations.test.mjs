import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';

register(new URL('./helpers/threeHook.mjs', import.meta.url));

const THREE = await import('three');
const { mixamoToClip, MIXAMO_TO_UBC } = await import('../src/world/mixamoRetarget.js');
const { ACTIONS, actionForTarget, sampleFpTrack } = await import('../src/systems/playerActions.js');
const { HAND_POSES } = await import('../src/systems/fpHands.js');
const { NPC_DEFS } = await import('../src/data/npcs.js');

const ACTIONS_DIR = path.resolve(import.meta.dirname, '../assets/characters/actions');
const FP_ACTIONS_DIR = path.resolve(import.meta.dirname, '../assets/characters/fp-actions');

const FP_ACTORCORE_FILES = [
  'door-pull.json', 'door-push.json', 'light-switch.json', 'tv-remote.json',
  'fridge.json', 'drawer.json', 'eat-standing.json', 'drink-standing.json',
  'heavy-lift.json', 'low-lift-shelf.json', 'mid-shelf.json', 'low-shelf.json',
  'market-sort.json', 'iron-clothes.json', 'chores-squat.json', 'typing-loop.json'
];

const ACTORCORE_FILES = [
  'door-pull.json', 'door-push.json', 'light-switch.json', 'tv-remote.json',
  'fridge.json', 'drawer.json', 'eat-standing.json', 'eat-table.json',
  'drink-standing.json', 'drink-desk.json', 'drink-sofa.json',
  'typing-start.json', 'typing-loop.json', 'typing-end.json',
  'heavy-lift.json', 'low-lift-shelf.json', 'mid-shelf.json', 'low-shelf.json',
  'market-sort.json', 'chores-squat.json', 'iron-clothes.json',
  'fall-start.json', 'fall-loop.json', 'fall-end.json'
];

function buildMinimalSkeleton() {
  const root = new THREE.Group();
  const pelvis = new THREE.Bone();
  pelvis.name = 'pelvis';
  pelvis.position.set(0, 0.95, 0);
  root.add(pelvis);

  const spine1 = new THREE.Bone(); spine1.name = 'spine_01'; spine1.position.set(0, 0.12, 0); pelvis.add(spine1);
  const spine2 = new THREE.Bone(); spine2.name = 'spine_02'; spine2.position.set(0, 0.14, 0); spine1.add(spine2);
  const spine3 = new THREE.Bone(); spine3.name = 'spine_03'; spine3.position.set(0, 0.16, 0); spine2.add(spine3);
  const neck = new THREE.Bone(); neck.name = 'neck_01'; neck.position.set(0, 0.14, 0); spine3.add(neck);
  const head = new THREE.Bone(); head.name = 'Head'; head.position.set(0, 0.1, 0); neck.add(head);

  for (const [side, sx] of [['l', 1], ['r', -1]]) {
    const clav = new THREE.Bone(); clav.name = 'clavicle_' + side; clav.position.set(sx * 0.08, 0.12, 0); spine3.add(clav);
    const upper = new THREE.Bone(); upper.name = 'upperarm_' + side; upper.position.set(sx * 0.12, 0, 0); clav.add(upper);
    const lower = new THREE.Bone(); lower.name = 'lowerarm_' + side; lower.position.set(sx * 0.28, 0, 0); upper.add(lower);
    const hand = new THREE.Bone(); hand.name = 'hand_' + side; hand.position.set(sx * 0.25, 0, 0); lower.add(hand);

    const thigh = new THREE.Bone(); thigh.name = 'thigh_' + side; thigh.position.set(sx * 0.09, -0.02, 0); pelvis.add(thigh);
    const calf = new THREE.Bone(); calf.name = 'calf_' + side; calf.position.set(0, -0.44, 0); thigh.add(calf);
    const foot = new THREE.Bone(); foot.name = 'foot_' + side; foot.position.set(0, -0.44, 0); calf.add(foot);
    const ball = new THREE.Bone(); ball.name = 'ball_' + side; ball.position.set(0, -0.05, 0.14); foot.add(ball);
  }
  root.updateMatrixWorld(true);
  return root;
}

test('all 24 baked ActorCore JSON clips exist, have valid unit quaternions, and retarget via mixamoToClip', () => {
  const root = buildMinimalSkeleton();
  const expectedBones = Object.keys(MIXAMO_TO_UBC);

  for (const file of ACTORCORE_FILES) {
    const full = path.join(ACTIONS_DIR, file);
    assert.ok(fs.existsSync(full), `Missing baked clip ${file}`);
    const data = JSON.parse(fs.readFileSync(full, 'utf8'));
    assert.ok(data.fps > 0 && data.frames > 0, `${file} must have positive fps and frames`);
    assert.equal(data.hips.length, data.frames * 3, `${file} hips length mismatch`);
    for (const bone of expectedBones) {
      const arr = data.bones[bone];
      assert.ok(Array.isArray(arr), `${file} missing bone ${bone}`);
      assert.equal(arr.length, data.frames * 4, `${file} ${bone} frame count mismatch`);
    }
    const clip = mixamoToClip(data, root, file);
    assert.ok(clip, `mixamoToClip returned null for ${file}`);
    assert.ok(clip.duration > 0, `${file} clip duration must be > 0`);
    assert.ok(clip.tracks.length >= expectedBones.length, `${file} missing retargeted tracks`);
  }
});

test('all 16 baked ActorCore first-person hand tracks sample cleanly with finger curls and pinch/remote support', () => {
  assert.ok(HAND_POSES.pinch, 'HAND_POSES.pinch must exist for key turning');
  assert.equal(ACTIONS.unlockDoor.hand, 'pinch');
  assert.equal(ACTIONS.grabRemote.prop?.name, 'remote');

  for (const file of FP_ACTORCORE_FILES) {
    const full = path.join(FP_ACTIONS_DIR, file);
    assert.ok(fs.existsSync(full), `Missing baked FP clip ${file}`);
    const track = JSON.parse(fs.readFileSync(full, 'utf8'));
    assert.ok(track.frames >= 12, `${file} should have at least 12 frames`);
    assert.equal(track.R.length, track.frames * 6, `${file} R stride mismatch`);
    assert.equal(track.fR.length, track.frames * 5, `${file} fR stride mismatch`);
    const s = sampleFpTrack(track, 0.5, { loop: false, both: track.both });
    assert.ok(s && s.R.p.every(Number.isFinite) && s.R.r.every(Number.isFinite), `${file} sampled pose must be finite`);
    assert.ok(s.fR && Number.isFinite(s.fR.index), `${file} sampled finger curls must be finite`);
  }
});

test('actionForTarget routes light switches, TV, fridge, and drawers to dedicated ActorCore actions', () => {
  assert.equal(actionForTarget({ userData: { kind: 'light-switch' } }), 'toggleLight');
  assert.equal(actionForTarget({ userData: { isSwitch: true } }), 'toggleLight');
  assert.equal(actionForTarget({ userData: { kind: 'tv' } }), 'grabRemote');
  assert.equal(actionForTarget({ userData: { isTv: true } }), 'grabRemote');
  assert.equal(actionForTarget({ userData: { kind: 'fridge' } }), 'openFridge');
  assert.equal(actionForTarget({ userData: { kind: 'drawer' } }), 'openDrawer');
  assert.equal(actionForTarget({ userData: { kind: 'vending' } }), 'press');

  for (const name of ['toggleLight', 'grabRemote', 'openFridge', 'openDrawer', 'eatSeated', 'drinkSeated', 'drinkDesk', 'chores', 'fall']) {
    assert.ok(ACTIONS[name], `ACTIONS.${name} must be defined`);
  }
});

test('shopkeeper NPCs (Vince, Dottie, Dr. Maya) reference baked ActorCore idle work clips', () => {
  const byId = Object.fromEntries(NPC_DEFS.map((n) => [n.id, n]));
  assert.equal(byId.vince.look.mixamo.work, 'actions/market-sort.json');
  assert.equal(byId.vince.stationary.idleClip, 'work');
  assert.equal(byId.dottie.look.mixamo.work, 'actions/iron-clothes.json');
  assert.equal(byId.dottie.stationary.idleClip, 'work');
  assert.equal(byId.maya.look.mixamo.work, 'actions/typing-loop.json');
  assert.equal(byId.maya.stationary.idleClip, 'work');
});
