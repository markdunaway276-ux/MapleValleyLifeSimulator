# Character & world interaction — rounds and open issues

Work on the `claude-dev` branch. Each round ships with its own Settings > Character
switches and a What's New entry.

## Rounds

- [x] Round 0 — building blocks: two-bone IK, interaction anchors, Character settings tab (v0.38)
- [x] Round 1 — step up to things, reach for the real spot, look around (v0.38)
- [x] Round 2 — feet on the ground, footsteps on the beat, weight on start/stop (v0.39)
- [x] Round 3 — camera: slides in at walls instead of popping, shoulder swap (Q / ⇆), auto swap to the open side (v0.40, `src/systems/thirdCamera.js`)
- [x] Round 4 — new motions: turn steps, jump, sit/stand, idles and moods (v0.41). All
  procedural (`src/systems/motions.js` timing + `fidgetPose`; bones turned in
  `playerRig.js` sections 1b and 5b). Bone axes on the foundation body: upper arm +X
  forward, left arm +Z / right arm −Z out to the side, forearm +X bends the elbow, thigh −X
  forward, calf +X bends the knee, head +X looks down, +Y turns left. The yawn hand uses
  two-bone IK to the mouth. Sitting now keeps the feet on the floor (`groundAt`), which
  fixed the body sinking below seats. Five new Settings > Character toggles.
- [x] Round 5 — the world reacts to you (v0.42): `src/world/worldReactions.js` (bushes tagged
  `userData.rustle` / `userData.rustleSpots` rustle; rain puddles splash + ripple + wet
  prints; snow prints with a fading `aFade` instance attribute; steps from the body's foot
  plants or a distance counter), `updateDoors(..., { pushSpeed })` in `src/systems/doors.js`
  (swing speed from the player's speed, bounce + `door-thud` on a hard push), new sounds in
  `sfx.js` (`rustle`, `splash`, `splash-big`, `footstep-snow`, `door-thud`). Four new
  Settings > Character toggles.

## Open issues (found while testing, not fixed yet)

- (none open)

## Added (v0.42.3)

- `src/world/yardBushes.js`: `planYardBushes(lots, { blocked })` (hedge pieces along each
  house front either side of the door, a round bush at each front corner, `PARK_BUSHES`)
  and `buildYardBushes` (one InstancedMesh `yard-bushes`, `rustleSpots` per bush). Called in
  `scene.js` after the porch shrubs. No colliders (walk-through, like the porch shrubs).
- `worldReactions.update(..., { walkers: [{ id, x, z, indoor }] })`: per-walker step
  counters; snow / wet prints, puddle splashes and bush brushing for neighbours (`loop.js`
  `npcWalkers()`); sounds only within `REACT.walkerHearing` (9 m). A jump of over 2 m in a
  frame (a new schedule stop) resets the counter. Drops now land on their own puddle's height.

## Fixed (v0.42.2)

- `foliage.js`: `applySnow(snow)` thins fallen leaves / flowers (instance `count`, random
  order so they thin out) and flattens + thins grass (`uSnow` in the grass shader); loop
  passes `snow` when Settings > Character > `weatherGround` is on. Drifting leaves stop in snow.
- Grass tufts: `createGrassTuftGeometry()` = 7 two-segment bent blades with a vertex-colour
  gradient, placed in clumps of 2–4; back faces keep the up-facing normal (no dark blades).
- `clearPavedInstances(mesh, paved, respot)` moves instances off paving to a new
  `pickSpot()` grass spot (hides only when 6 tries fail).
- Puddles (`livingWorld.js`): 21 now, placed at `surfaceHeightAt`; `stepPuddleWater`
  (`PUDDLES.fill` 14 s, `dry` 210 s) fills/drains standing water, each puddle shrinks and
  hides at its own `dryAt`. `worldReactions` skips hidden (dried) puddles.

## Fixed (v0.42.1)

- Old head pitches were upside down on the foundation body (+X looks down): the phone
  look-down, the tired droop, listening nods and looking at a neighbour now use
  `-lookPitch` in `playerRig.js` section 4 (fidget pitch already used +X = down).
- Held poses (umbrella, shop bag, cold arm-hug, fishing cast, phone) now place the hand with
  two-bone IK via `armTo(upper, lower, hand, offset, pole)`: an offset from the shoulder in
  body space (x = body right, y = up, z = back), so they don't depend on bone axes.
- Getting up eases from the seat to the stand spot (`sit.js` `STAND_EASE`, `isRising()`;
  `loop.js` keeps calling `sitter.update` while rising). `stand({ instant: true })` for
  sleep/work, and the Sitting motion toggle off also makes it instant.
- Third person while seated: the body (hidden for first person while sitting) shows in the
  3P draw; the camera ignores the seat's own collider and low furniture
  (`LOW_FURNITURE` in `presentation.js`; `overlaps` now takes a skip function), and when a
  wall is right behind the seat it looks back at you from in front.

## Fixed (v0.40.2)

- Park squirrels never showed: `livingWorld.js` placed them at `SURFACE_Y.ground`, which
  doesn't exist (`SURFACE_Y` is `{ grass, road, walk }`), so y was NaN. Same bug in
  `foliage.js` hid every grass tuft, fallen leaf and wildflower. Both now use
  `SURFACE_Y.grass`; `tests/graphics.test.mjs` checks the squirrels' positions.
- With foliage visible again, some of it sat on paving the street rules don't know about
  (gas station forecourt, lots, courts). `foliage.js` now ray-casts each instance down
  against opaque flat meshes and hides those on paving (`settle()`, run at build time and
  again 3 s and 12 s in for models that load late).
- Leaves: new `src/world/leaves.js` (canvas-drawn 2×2 leaf sheet: maple, birch, oak, dry;
  cupped leaf cards; per-instance `aCell` attribute picks the leaf). Used by lawn leaves,
  drifting leaves and the odd-job leaf piles (`buildLeafPileMesh`, now a lumpy textured
  mound covered in ~90 leaves with strays around it; the golden ring and the bag swap are
  unchanged).

## Fixed (v0.40.1)

- Barefoot player → procedural sneakers lofted from the foot's measured slices
  (`buildFittedShoes` in `src/world/characterAccessories.js`), skinned to foot/ball bones,
  coloured by the Style app's shoe colour.
- White dot on the back → the screen-centre crosshair (`#crosshair`), now hidden while the
  third-person camera is in use (`body.third-person-view`).

## Fixed (v0.39.1)

- Blocky hair that looked like an ill-fitting hat → hair fitted to the scalp.
- Kyle's note opened the pause menu on close.
- Drink cup floated between the feet in third person.
- Sam got stuck on the vending machine walking to the door.
