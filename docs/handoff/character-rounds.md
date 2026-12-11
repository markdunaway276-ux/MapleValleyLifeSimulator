# Character & world interaction — rounds and open issues

Work on the `claude-dev` branch. Each round ships with its own Settings > Character
switches and a What's New entry.

## Rounds

- [x] Round 0 — building blocks: two-bone IK, interaction anchors, Character settings tab (v0.38)
- [x] Round 1 — step up to things, reach for the real spot, look around (v0.38)
- [x] Round 2 — feet on the ground, footsteps on the beat, weight on start/stop (v0.39)
- [x] Round 3 — camera: slides in at walls instead of popping, shoulder swap (Q / ⇆), auto swap to the open side (v0.40, `src/systems/thirdCamera.js`)
- [ ] Round 4 — new motions: turn on the spot, jump, sit/stand, idles and moods
  (needs Mixamo clips or procedural fakes)
- [ ] Round 5 — the world reacts to you

## Open issues (found while testing, not fixed yet)

- None right now.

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
