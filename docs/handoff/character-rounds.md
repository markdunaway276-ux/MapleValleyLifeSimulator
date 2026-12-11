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

- **The player is barefoot.** The Human Foundation body (`human-foundation.glb`) has no
  shoe mesh, so the Style app's shoe colour does nothing. Needs CC0/CC-BY shoes fitted
  to that body, or shoes painted onto the foot area.
- **Small white dot on the upper back** of the player's shirt in third person. Not a
  stray object (checked: only HumanBody and StarterOutfit are drawn there), so it is
  probably a light reflection or a mark in the StarterOutfit texture.
- **Park squirrel meshes have NaN world positions** (`park-squirrel-glb`, seen while
  probing the scene). Not visible to players as far as we know; worth a look.

## Fixed (v0.39.1)

- Blocky hair that looked like an ill-fitting hat → hair fitted to the scalp.
- Kyle's note opened the pause menu on close.
- Drink cup floated between the feet in third person.
- Sam got stuck on the vending machine walking to the door.
