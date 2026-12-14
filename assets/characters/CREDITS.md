# Character credits

All files in this folder were made from two free packs by **Quaternius** (https://quaternius.com).
**License:** Creative Commons Zero (CC0 1.0), https://creativecommons.org/publicdomain/zero/1.0/
Free for personal, educational and commercial use. Credit is appreciated but not required.

| File | From | Changes |
| --- | --- | --- |
| `male.glb`, `female.glb` | Universal Base Characters [Standard]: `Superhero_Male_FullBody`, `Superhero_Female_FullBody` | Normal and roughness maps removed, colour textures resized to 512 px WebP. Clothes are painted on in the game's shader (`src/world/characterModel.js`). |
| `hair-*.glb` | Universal Base Characters [Standard]: `Hairstyles/Origin at 0` | Normal maps removed, textures resized to 256 px WebP. |
| `anims-extra.glb` | Universal Animation Library 2 [Standard]: `UAL2_Standard.glb` | Only `Idle_FoldArms_Loop` and `Idle_TalkingPhone_Loop` kept, same trimming as `anims.glb`. |
| `anims.glb` | Universal Animation Library [Standard]: `UAL1_Standard.glb` | Only `Idle_Loop`, `Walk_Loop`, `Idle_Talking_Loop` and `Interact` kept; mannequin mesh and scale tracks removed; keys resampled. |

To add more clips, rebuild `anims.glb` from `UAL1_Standard.glb` and add the name to `CLIPS` in `characterModel.js`.

## Standing animation

`mixamo-breathing-idle.json` is Mixamo's **Breathing Idle** (https://www.mixamo.com, Adobe), baked to per-bone rotations with the mixamo-handoff `mixamo_bake.py` tool and retargeted onto the Quaternius skeleton at load (`src/world/mixamoRetarget.js`). Mixamo animations are free to use in games under Adobe's Mixamo terms; they should not be redistributed as stand-alone animation files outside the game.

## Action clips (`actions/*.json`)

Third-person player actions, each a Mixamo animation (https://www.mixamo.com, Adobe) baked with the same `mixamo_bake.py` tool, trimmed, reduced to 15 fps and made in-place (hip drift removed, height kept). Same Mixamo terms as above: used inside the game, not for redistribution as stand-alone animation files.

| File | Mixamo animation | Used for |
| --- | --- | --- |
| door.json | Opening Door Inwards (0.3–2.9 s) | opening / closing doors |
| press.json | Button Pushing | buttons, vending machines, knocking |
| reach.json | Picking Up Object | grabbing from shelves, handing laundry back |
| pickup.json | Picking Up (0.3–6.0 s) | picking up bags, taking laundry out |
| load.json | Gathering Objects (0.4–5.6 s) | loading washers and dryers |
| fold.json | Rummaging | folding laundry |
| restock.json | Searching Files High | restocking the Market |
| typing.json | Looking Through Files Low | desk work |
| eat.json | Drinking (2.0–5.8 s) | eating |
| carry.json | Carrying | holding a laundry basket (arms also layered over the walk) |
| walk.json | Walking (in place) | walking, for the player's own character (surviver.glb) |

### ActorCore action clips (`actions/*.json`)

Twenty-four additional full-body action animations purchased/downloaded from **Reallusion ActorCore** (https://actorcore.reallusion.com) and baked from their Blender FBX exports (`CC_Base_*` rig) into Maple Lane's compact 15 fps world-space-delta JSON format via `tools/bake_actorcore.py`, retargeted at runtime by `src/world/mixamoRetarget.js`. Used inside the game; not for redistribution as stand-alone animation files.

| File | Source FBX | Used for |
| --- | --- | --- |
| door-pull.json | `pull-knob-door-f.fbx` | pulling doors open (`openDoor`) |
| door-push.json | `push-knob-door-f.fbx` | pushing doors closed / exiting car (`closeDoor`, `exitCar`) |
| light-switch.json | `toggle-light-switch-m.fbx` | toggling light switches (`toggleLight`) |
| tv-remote.json | `grab-tv-remote-m.fbx` | TV remote interaction (`grabRemote`) |
| fridge.json | `kitchen_refrigerator_f.fbx` | opening the refrigerator (`openFridge`) |
| drawer.json | `kitchen_opendrawer_f.fbx` | opening drawers / cabinets (`openDrawer`) |
| eat-standing.json | `eat-one-hand-bites.fbx` | eating snacks while standing (`eat`) |
| eat-table.json | `eat-at-dinner-table-f.fbx` | eating while seated (`eatSeated`) |
| drink-standing.json | `stand-lookarounddrink-f.fbx` | drinking beverages while standing (`drink`) |
| drink-desk.json | `desk_drink_m.fbx` | drinking while seated at a desk (`drinkDesk`) |
| drink-sofa.json | `drink-beverage-on-sofa-f.fbx` | drinking while seated on a sofa/chair (`drinkSeated`) |
| typing-start.json, typing-loop.json, typing-end.json | `typing-deliberately-1s/2l/3e.fbx` | 3-stage start/loop/end desk typing (`typing`, Dr. Maya) |
| heavy-lift.json | `04-groundleft-heavylift-toworkbench-r.fbx` | lifting moving boxes & supply crates (`liftBox`) |
| low-lift-shelf.json | `05-lowbend-lifttolowshelf-rh.fbx` | bending & picking up items (`pickUp`, `unload`, `openTruckBed`) |
| mid-shelf.json | `15-midheight-tomidshelf-rh.fbx` | loading washers/dryers & truck boxes (`load`, `reachTruckBox`) |
| low-shelf.json | `17-midheight-tolowshelf-rh.fbx` | setting boxes down (`setBoxDown`) |
| market-sort.json | `market_sales_sortout_m.fbx` | Market restocking & Vince's idle work loop (`restock`) |
| chores-squat.json | `livingroom_dochoresandsquat_f.fbx` | unpacking & squat chores (`unpack`, `chores`) |
| iron-clothes.json | `room_ironclothes_m.fbx` | folding/ironing laundry & Dottie's idle work loop (`fold`) |
| fall-start.json, fall-loop.json, fall-end.json | `fall-reachingout-1s/2l/3e.fbx` | 3-stage fall/reach-out sequence (`fall`, ready for triggers) |

Sixteen matching camera-space first-person hand & finger tracks (`assets/characters/fp-actions/*.json`, ~3–5 KB each) are also baked from the same ActorCore FBX files via `tools/bake_actorcore_fp.py` and replayed on `fp-hands.glb` in `src/systems/playerActions.js`.

## mark-maple-valley.glb (default playable Mark character)

The project owner's custom Mark character (`Maple-Male.glb`), made in Blender with MakeHuman / MPFB (UBC-compatible rigged skeleton, custom facial hair, crop hair, jeans, shirt, and shoes). Embedded textures converted to WebP (`EXT_texture_webp`, max 1024 px), heavy physical shader extensions stripped for fast `MeshStandardMaterial` rendering, and alpha modes normalized to `OPAQUE`.

## maria-maple-valley.glb (playable Maria character)

The user's new Maria (Maple Valley) character, made in Blender with MakeHuman / MPFB (53-bone game-engine armature, MakeHuman CC0 base mesh, skin, ponytail01, eyebrow006, eyelashes01, forest green eyes), wearing a custom Maple Lane blue logo shirt, black spandex pants, and Punkduck cycling shoes (cleats removed). Embedded textures converted to WebP (`EXT_texture_webp`, max 1024 px) and alpha modes normalized for fast real-time browser play.

## human-foundation.glb (playable foundation character)

The user's Human Foundation character, made in Blender 5.3 with MakeHuman / MPFB 2.0.18 (HM08 base mesh, young_lightskinned_male skin, brown eyes, male_casualsuit01 starter outfit — all CC0 MakeHuman system assets). Embedded PNG textures converted to WebP (`EXT_texture_webp`) for fast browser loading.

## maria-cyberpop.glb (playable Maria Cyber Pop character)

The user's Maria character, made in Blender 5.3 with MakeHuman / MPFB 2.0.18 (53-bone game-engine armature, MakeHuman CC0 base mesh, skin, ponytail01, eyebrows, eyelashes, eyes), wearing *A set of clothes in the style of cyber pop* by **deymar** — https://sketchfab.com/3d-models/a-set-of-clothes-in-the-style-of-cyber-pop-7183eeabaf2341c38e4be16bee801735 — licensed **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/). Changes: fitted and rigged to Maria's 53-bone skeleton, mesh simplified for real-time browser play, and embedded textures converted to WebP (`EXT_texture_webp`).

## surviver.glb (classic playable character)

The user's own character, made in Blender with MakeHuman / MPFB. The MakeHuman system assets it uses (base mesh, middle-aged skin, braid01 hair, eyebrow006, eyelashes03, brown eyes, female_casualsuit02, shoes02) are CC0. Converted with `tools/convert_makehuman.py`.

## npc-walt.glb (Walt neighbour)

The user's custom Walt character, made in Blender 5.3 with MakeHuman / MPFB 2.0.18 (53-bone game-engine armature, MakeHuman CC0 base mesh, skin, short03 hair, eyebrow001, eyelashes01, high-poly eyes, teeth_base, tongue01, male_casualsuit06, and mindfront_shoes_monk_strap_female). Embedded textures converted to WebP (`EXT_texture_webp`) with alpha modes normalized for real-time browser play.

## npc-sam.glb, npc-june.glb, npc-dottie.glb, npc-clerk.glb (neighbours)

Made with the same MakeHuman / MPFB rig as the player (MPFB add-on run headless, then `tools/convert_makehuman.py ... keep`). Assets used, all CC0 MakeHuman system assets: skins middleage_caucasian_male, young_african_female, old_caucasian_female, young_asian_male; hair short02, ponytail01, bob02, short04; clothes male_casualsuit05, female_sportsuit01, female_elegantsuit01, male_worksuit01, shoes01, shoes04, shoes05; eyebrow001/004/006/010, eyelashes01/03, low-poly eyes.

## fp-hands.glb (first-person hands)

"First Person hands rigged" by DavidFischer — https://sketchfab.com/3d-models/first-person-hands-rigged-547a45535f0c4fe787948f7a7a6a88db — licensed CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Changes for Maple Lane: re-textured (skin colour, normal and roughness maps baked to match the player's skin, pink nails), hand UVs enlarged; in game only the hands and wrists are shown, with finger poses driven by `src/systems/fpHands.js`.
