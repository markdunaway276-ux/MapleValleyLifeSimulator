import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';

register(new URL('./helpers/threeHook.mjs', import.meta.url));

const THREE = await import('three');
const { mixamoToClip } = await import('../src/world/mixamoRetarget.js');
const { CUSTOM_BODIES } = await import('../src/world/characterModel.js');
const { outfitToBody } = await import('../src/world/characterAccessories.js');
const { DEFAULT_APPEARANCE, getOption } = await import('../src/data/appearance.js');

function makeSkeleton({ aPose = false, headName = 'head' }) {
  const root = new THREE.Group();
  const pelvis = new THREE.Bone();
  pelvis.name = 'pelvis';
  pelvis.position.set(0, 0.92, 0);
  root.add(pelvis);

  const spine = new THREE.Bone();
  spine.name = 'spine_03';
  spine.position.set(0, 0.45, 0);
  pelvis.add(spine);

  const head = new THREE.Bone();
  head.name = headName;
  head.position.set(0, 0.25, 0);
  spine.add(head);

  const drop = aPose ? -Math.PI * 0.27 : 0; // ~48.6 deg A-pose drop
  const upperL = new THREE.Bone();
  upperL.name = 'upperarm_l';
  upperL.position.set(0.18, 0.0, 0);
  upperL.rotation.z = drop;
  spine.add(upperL);

  const lowerL = new THREE.Bone();
  lowerL.name = 'lowerarm_l';
  lowerL.position.set(0.25, 0, 0);
  upperL.add(lowerL);

  const handL = new THREE.Bone();
  handL.name = 'hand_l';
  handL.position.set(0.24, 0, 0);
  lowerL.add(handL);

  root.updateMatrixWorld(true);
  return { root, upperL, lowerL, handL, head };
}

test('Mark, Maria (Maple Valley), Human Foundation, and Maria (Cyber Pop) characters are registered, WebP-optimized, and preserve Classic Jacket', () => {
  assert.equal(CUSTOM_BODIES.mark.file, 'mark-maple-valley.glb');
  assert.equal(CUSTOM_BODIES.mariaMaple.file, 'maria-maple-valley.glb');
  assert.equal(CUSTOM_BODIES.foundation.file, 'human-foundation.glb');
  assert.equal(CUSTOM_BODIES.maria.file, 'maria-cyberpop.glb');
  assert.equal(DEFAULT_APPEARANCE.outfit, 'mark');
  assert.equal(outfitToBody('mark'), 'mark');
  assert.equal(outfitToBody('mariaMaple'), 'mariaMaple');
  assert.equal(outfitToBody('casual'), 'foundation');
  assert.equal(outfitToBody('maria'), 'maria');
  assert.equal(outfitToBody('classicCasual'), 'surviver');
  assert.ok(getOption('outfit', 'mark'), 'Mark option must be available');
  assert.ok(getOption('outfit', 'mariaMaple'), 'Maria (Maple Valley) option must be available');
  assert.ok(getOption('outfit', 'maria'), 'Maria (Cyber Pop) option must be available');
  assert.ok(getOption('outfit', 'classicCasual'), 'Classic Jacket option must remain available');

  const markPath = path.resolve('assets/characters/mark-maple-valley.glb');
  assert.ok(fs.existsSync(markPath), 'mark-maple-valley.glb must exist in assets/characters/');
  const markSize = fs.statSync(markPath).size;
  assert.ok(markSize < 5.5 * 1024 * 1024, `mark-maple-valley.glb should stay web-optimized (<5.5 MB), got ${markSize}`);

  const mariaMaplePath = path.resolve('assets/characters/maria-maple-valley.glb');
  assert.ok(fs.existsSync(mariaMaplePath), 'maria-maple-valley.glb must exist in assets/characters/');
  const mariaMapleSize = fs.statSync(mariaMaplePath).size;
  assert.ok(mariaMapleSize < 4.5 * 1024 * 1024, `maria-maple-valley.glb should stay web-optimized (<4.5 MB), got ${mariaMapleSize}`);

  const glbPath = path.resolve('assets/characters/human-foundation.glb');
  assert.ok(fs.existsSync(glbPath), 'human-foundation.glb must exist in assets/characters/');
  const size = fs.statSync(glbPath).size;
  assert.ok(size < 2.5 * 1024 * 1024, `human-foundation.glb should stay web-optimized (<2.5 MB), got ${size}`);

  const mariaPath = path.resolve('assets/characters/maria-cyberpop.glb');
  assert.ok(fs.existsSync(mariaPath), 'maria-cyberpop.glb must exist in assets/characters/');
  const mariaSize = fs.statSync(mariaPath).size;
  assert.ok(mariaSize < 6.5 * 1024 * 1024, `maria-cyberpop.glb should stay web-optimized (<6.5 MB), got ${mariaSize}`);
});

test('mixamoToClip maps lowercase head bone and lifts A-pose arms to T-pose reference', () => {
  const identityClip = {
    fps: 15,
    frames: 2,
    bones: {
      Hips: [0, 0, 0, 1, 0, 0, 0, 1],
      Head: [0, 0, 0, 1, 0, 0, 0, 1],
      LeftArm: [0, 0, 0, 1, 0, 0, 0, 1],
      LeftForeArm: [0, 0, 0, 1, 0, 0, 0, 1],
      LeftHand: [0, 0, 0, 1, 0, 0, 0, 1]
    }
  };

  // A-pose character with lowercase `head`
  const aChar = makeSkeleton({ aPose: true, headName: 'head' });
  const aClip = mixamoToClip(identityClip, aChar.root, 'test-a', { fingers: null });
  assert.ok(aClip, 'A-pose skeleton should retarget');
  assert.ok(aClip.tracks.some((t) => t.name === 'head.quaternion'), 'lowercase head bone must be mapped');

  const upperTrack = aClip.tracks.find((t) => t.name === 'upperarm_l.quaternion');
  assert.ok(upperTrack, 'upperarm_l track must exist');
  // Applying the identity Mixamo frame should lift the A-pose upper arm back near horizontal (rotation.z ~ 0)
  aChar.upperL.quaternion.fromArray(upperTrack.values, 0);
  aChar.root.updateMatrixWorld(true);
  const pUpper = new THREE.Vector3().setFromMatrixPosition(aChar.upperL.matrixWorld);
  const pLower = new THREE.Vector3().setFromMatrixPosition(aChar.lowerL.matrixWorld);
  const liftedDir = pLower.sub(pUpper).normalize();
  assert.ok(liftedDir.x > 0.99 && Math.abs(liftedDir.y) < 0.05, `expected T-pose +X arm, got (${liftedDir.x.toFixed(3)}, ${liftedDir.y.toFixed(3)})`);

  // Existing T-pose character should remain completely unchanged
  const tChar = makeSkeleton({ aPose: false, headName: 'Head' });
  const tClip = mixamoToClip(identityClip, tChar.root, 'test-t', { fingers: null });
  const tUpper = tClip.tracks.find((t) => t.name === 'upperarm_l.quaternion');
  const q = new THREE.Quaternion().fromArray(tUpper.values, 0);
  assert.ok(Math.abs(q.w) > 0.9999, 'T-pose upperarm_l should stay at identity on identity frame');
});

test('second-floor loft slabs stay cleanly above CEILING_Y to prevent z-fighting and staircase/loft are furnished', async () => {
  const { CEILING_Y, SECOND_FLOOR_Y } = await import('../src/world/interior.js');
  const { buildHouseInteriorUpgrades } = await import('../src/world/houseUpgrades.js');
  const built = buildHouseInteriorUpgrades({ shadows: false }, null);
  const loft = built.group.getObjectByName('house-second-floor-loft');
  const stairs = built.group.getObjectByName('house-staircase');
  assert.ok(loft, 'second-floor loft group must exist');
  assert.ok(stairs, 'craftsman staircase group must exist');
  assert.ok(stairs.children.length >= 90, 'craftsman staircase should include risers, treads, runner, rods, balusters, stringers, newels, and rails');

  // Verify every floor slab in the loft stays at least 2 cm above CEILING_Y so the downstairs ceiling never z-fights.
  let checkedSlabs = 0;
  loft.children.forEach((child) => {
    if (!child.isMesh || !child.geometry?.parameters) return;
    const { height } = child.geometry.parameters;
    if (height && height <= 0.1 && Math.abs((child.position.y + height / 2) - SECOND_FLOOR_Y) < 0.01) {
      const bottomY = child.position.y - height / 2;
      assert.ok(bottomY >= CEILING_Y + 0.02, `2nd-floor slab bottom (${bottomY}) must be >= CEILING_Y + 0.02 (${CEILING_Y + 0.02})`);
      checkedSlabs++;
    }
  });
  assert.equal(checkedSlabs, 5, 'expected 5 second-floor loft slabs framing the stairwell');
});
