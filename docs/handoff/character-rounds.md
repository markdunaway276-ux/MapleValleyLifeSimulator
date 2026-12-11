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

- **Park squirrel meshes have NaN world positions** (`park-squirrel-glb`, seen while
  probing the scene). Not visible to players as far as we know; worth a look.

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
