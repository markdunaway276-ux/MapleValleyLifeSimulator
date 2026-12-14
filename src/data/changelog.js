/**
 * "What's New" patch notes shown from the title screen.
 *
 * Whoever ships an update (Claude, ChatGPT, Gemini) adds an entry at the TOP
 * with a higher version. The title screen shows a NEW badge until the
 * player opens What's New for the latest version.
 */

export const CHANGELOG = [
  {
    version: '0.50.1',
    date: '2026-12-14',
    title: 'Move-In Box 2 Drop Spot & Chair Trigger Fix',
    notes: [
      'Relocated the second Day 1 moving box drop spot by the office desk onto open floor well clear of the desk chair collider, lowered the drop-target aim height, and increased box drop reach to 2.5 m.',
      'Disabled chair and sofa sit prompts while carrying a moving box in both hands so nearby seats can never block setting a box down.'
    ]
  },
  {
    version: '0.50',
    date: '2026-12-14',
    title: 'New Default Main Character — Mark',
    notes: [
      'Added your custom Mark character (mark-maple-valley.glb, WebP-optimized from 5.9 MB down to 4.7 MB with fast MeshStandardMaterial shaders) to the character roster and set him as the default main character for new games.',
      'Preserved his authored shirt, jeans, and shoe textures on the default swatches while keeping Maria (Maple Valley), Maria (Cyber Pop), Foundation Casual, Classic Jacket, and every other character/outfit selectable in the Style app.'
    ]
  },
  {
    version: '0.49.1',
    date: '2026-12-13',
    title: 'Smooth Light Fade-In (No Pop-On While Walking)',
    notes: [
      'Added smooth distance fade-in/out (18 m–34 m) in lightPool.js and expanded the desktop light pool from 4+3 to 6 PointLights + 5 SpotLights so streetlamps and room lights glow in smoothly instead of snapping on as you walk up to them.'
    ]
  },
  {
    version: '0.49',
    date: '2026-12-13',
    title: 'Smooth First-Person Hands & 3-Room Move-In Box Drop-Offs',
    notes: [
      'Fixed Maria’s hands flipping wildly while unpacking boxes (restored clean camera-authored two-handed unpacking motion) and smoothed/unwrapped all 16 ActorCore first-person hand tracks so no wrist rotation can ever snap or flip.',
      'Upgraded the Day 1 move-in sequence so the 3 moving boxes go to 3 distinct house locations — Living Room, Office Desk, and Kitchen — with a glowing golden floor drop ring and room-specific prompts.'
    ]
  },
  {
    version: '0.48.1',
    date: '2026-12-13',
    title: 'Fix Fireplace Glow Visible Across the Living Room',
    notes: [
      'Weighted vertical floor separation in lightPool.js so upstairs ceiling lamps never steal pooled light slots from downstairs lights, and expanded the fireplace’s warm glow reach (6.5 m → 9.5 m) so it stays lit from anywhere in the living room.'
    ]
  },
  {
    version: '0.48',
    date: '2026-12-13',
    title: 'Performance Boost — Shared Light Pool, Faster Maria Shaders & Lazy Clips',
    notes: [
      'Re-enabled the shared dynamic light pool (4 point + 3 spot lights on desktop, 1+1 on mobile) instead of evaluating 35+ indoor & street lights across every pixel in the scene, and removed the unused tv-wall-glow point light.',
      'Stripped heavy MeshPhysicalMaterial extensions (clearcoat/sheen/specular) from maria-maple-valley.glb so Maria renders on fast MeshStandardMaterial.',
      'Switched non-core ActorCore action clips in playerRig.js to load lazily on first use (cutting startup & outfit-switch retargeting by ~80%) and capped Auto desktop pixel fill on HiDPI displays (~2.2M px) for smoother framerates.'
    ]
  },
  {
    version: '0.47.1',
    date: '2026-12-13',
    title: 'Remove Misplaced Wall Glow Next to TV',
    notes: [
      'Removed the misplaced extra point light that was sitting off to the side of the TV stand against the east wall (leaving only the self-lit 256×144 TV screen and a whisper-soft screen tint in front of the glass).'
    ]
  },
  {
    version: '0.47',
    date: '2026-12-13',
    title: 'Real Animated 3-Channel Maple Valley TV Broadcasts',
    notes: [
      'Upgraded the living-room TV from a 48×32 color-bar rectangle to a crisp 256×144 animated 3-channel broadcast that rotates through MVN 4 (Maple Valley News with anchor & scrolling local ticker), CH 07 (Maple Wildlife sunset lake with clouds & birds), and CH 12 (Maple Kitchen cooking show with steaming skillet).',
      'Replaced the bright warm flickering wall light next to the TV with a subtle, realistic screen bounce glow.'
    ]
  },
  {
    version: '0.46.1',
    date: '2026-12-13',
    title: 'Fix TV Toggle Freeze & Remote Animation',
    notes: [
      'Fixed a multi-second WebGL shader-recompile freeze when turning the living-room TV on or off (kept the TV point light visible at intensity 0 when off and kept the screen canvas texture bound so Three.js never recompiles scene shaders mid-frame).',
      'Enabled the 3D TV remote animation when turning the TV both on and off, and switched the remote mesh to lightweight Lambert materials for instant display.'
    ]
  },
  {
    version: '0.46',
    date: '2026-12-13',
    title: 'ActorCore First-Person Hand Mocap, 3D TV Remote & Key-Turn Polish',
    notes: [
      'Extracted 16 camera-space first-person hand & finger tracks (assets/characters/fp-actions/*.json) directly from your ActorCore FBX files so Maria’s first-person hands now play real mocap motion and per-frame finger curls for door pull/push, light switches, TV remote, fridge, drawers, eating/drinking, box lifting/setting, stocking, chores, laundry, and typing.',
      'Added a 3D TV remote prop for TV interactions, upgraded door-unlocking with a thumb-and-index pinch grip and realistic lock-twist wrist motion, and added organic carry sway when holding moving boxes or laundry baskets.'
    ]
  },
  {
    version: '0.45',
    date: '2026-12-13',
    title: 'New Default Main Character — Maria (Maple Valley)',
    notes: [
      'Added your new Maria (Maple Valley) character (maria-maple-valley.glb, WebP-optimized from 15.9 MB down to 3.1 MB) as the default main character when starting a new game.',
      'Preserved her baked Maple Lane logo tee & black spandex colors on the default swatches, matched her first-person hands & forearms to her short-sleeve look, and kept all previous outfits (Foundation Casual, Maria Cyber Pop, Classic Jacket, etc.) selectable in the Style app.'
    ]
  },
  {
    version: '0.44',
    date: '2026-12-12',
    title: '24 New ActorCore Full-Body Animations (Player & Shop NPCs)',
    notes: [
      'Baked and integrated 24 new Reallusion ActorCore full-body animations into Maple Lane’s lightweight JSON action library: separate pull/push door open & close, light switch toggles, TV remote grab, fridge & drawer opens, standing & seated eating/drinking (sofa, desk, and dining table), heavy box lifts, mid/low shelf stocking, squatting chores, laundry ironing/folding, and a 3-stage start/loop/end deliberate typing sequence.',
      'Enabled seated 3rd-person actions so eating, drinking, and typing play naturally while sitting without double-bending legs, and gave shopkeepers live idle work loops (Vince sorting stock at Maple Lane Market, Dottie ironing/folding at the Laundromat, and Dr. Maya typing at the Clinic).'
    ]
  },
  {
    version: '0.43.2',
    date: '2026-12-12',
    title: 'Clean Dialogue Camera & Sealed Moving Boxes',
    notes: [
      'Hid the player’s 3D body during NPC dialogue cutscenes (like talking to Rita) so your head never drifts into the chat camera.',
      'Restored sealed, taped moving boxes with hinged top flaps for Day 1 move-in so boxes stay closed in the pickup bed and on the floor until you unpack them.'
    ]
  },
  {
    version: '0.43.1',
    date: '2026-12-12',
    title: 'Fix Sunken NPC Feet & New Everyday Outfit for June',
    notes: [
      'Fixed NPCs (Rita, June, Sam, Walt) standing 8 cm below sidewalk height — all NPCs now ground flush onto surfaceHeightAt(x, z) so shoes sit cleanly on sidewalks and front paths.',
      'Replaced June’s cropped gym outfit with a full everyday slate-blue jacket & trousers outfit with warm chestnut hair (and gave Dr. Maya a proper clinic coat outfit too).'
    ]
  },
  {
    version: '0.43',
    date: '2026-12-12',
    title: 'Cinematic Opening — Arrival, Door Step-Out & Maple Lane Look-Around',
    notes: [
      'Built a standalone Cinematic Opening (src/game/cinematicOpening.js, with the original roadTrip.js & v0.42.1 backup preserved) that trims the Route 9 drive to 24s with cleaner framing and zero UI clutter.',
      'Flows seamlessly from parking your pickup right into an unhurried 12s first-time step-out: look down at the chrome door handle, pull the latch & push the door open (cross-fading from cab audio into morning birdsong), step out onto Maple Lane, watch Sam & June chatting across the street with a quiet passing sedan, tilt up to see a 3D squirrel scampering across the power wire through drifting maple leaves, and settle on your new house & Rita waving.'
    ]
  },
  {
    version: '0.42.1',
    date: '2026-12-12',
    title: 'Fix Startup SyntaxError in Pickup Interior',
    notes: [
      'Fixed a duplicate variable declaration (bezelMat -> doorBezelMat) in carInterior.js that stalled loading on the "Waking up Maple Valley…" screen, and verified a clean zero-error boot in Chromium.'
    ]
  },
  {
    version: '0.42',
    date: '2026-12-12',
    title: 'Dialogue Cutscene Body Fix & First-Time Car Exit Sequence',
    notes: [
      'Fixed talking to Rita (and other NPC dialogue cutscenes) in 1st-person showing a headless/armless body and floating keys — dialogue cutscenes now render your full 3D character with head and arms and hide disembodied 1st-person hands.',
      'Added a sculpted interior driver’s door panel and animated chrome pull-handle inside the pickup cab.',
      'Choreographed your first-time arrival exit out of the pickup truck: the camera looks down at the chrome door handle, your hand pulls the latch and pushes the door open, you step out onto Maple Lane, and look around the street before settling on your new house and Rita. Regular exits no longer wave a phantom hand in empty air.'
    ]
  },
  {
    version: '0.41',
    date: '2026-12-12',
    title: 'Realistic Street Lamps, Utility Cabinets, Power Boxes & Cones (Batch 2)',
    notes: [
      'Replaced Maple Lane’s procedural streetlights with realistic iron street lamps (street-lamp-01.glb, Poly Haven CC0) whose glass lanterns warm up with golden emissive glow at dusk and night.',
      'Added 3 realistic curbside utility cabinets (utility-box.glb) along the north utility strip, 2 wall-mounted electrical meter/power boxes (power-box.glb) on the Market & Clinic flanks, and 3 reflective roadwork traffic cones (traffic-cone.glb).',
      'Fixed a loader argument mismatch so all Batch 1 realistic crates, wood pallets, cardboard moving boxes, and the Market stockroom platform trolley stream in cleanly in the browser.'
    ]
  },
  {
    version: '0.40',
    date: '2026-12-12',
    title: 'Realistic Supply Crates, Pallets, Moving Boxes & Stockroom Trolley (Batch 1)',
    notes: [
      'Upgraded the Supply Haul Run odd job (Vince & Dottie) with real 3D slatted wooden crates (wooden-crate.glb) and a realistic textured Euro wood pallet (wood-pallet.glb).',
      'Replaced the boxy procedural pallets in Maple Lane Market’s rear stockroom with real wooden pallets, stacked shipping boxes, wooden crates, and a loaded metal platform trolley (platform-trolley.glb).',
      'Upgraded Day 1 moving boxes (pickup truck bed & living room stack) to realistic taped cardboard shipping boxes (cardboard-011.glb & cardboard-013.glb).'
    ]
  },
  {
    version: '0.39',
    date: '2026-12-12',
    title: 'Smoother Door Swings & Vehicle Enter/Exit Transitions',
    notes: [
      'Upgraded hinged doors with a brief 0.15s handle-latch pause followed by a smooth 0.52s ease-in-out cubic swing so doors open right as your character reaches and turns the handle instead of snapping open in 0.25s.',
      'Replaced instant teleporting into and out of the pickup truck with smooth ease-in-out boarding (0.55s) and step-out (0.48s) glides, paired with smooth steering-wheel arm blending and a smooth 3rd-person camera zoom between walking and driving.',
      'Damped 3rd-person doorway camera pull-in and synced door/interaction animation playback speeds for cleaner movement across the world.'
    ]
  },
  {
    version: '0.38',
    date: '2026-12-12',
    title: 'Hands-On 3D Odd Jobs & Balanced Daily Cap',
    notes: [
      'Upgraded Supply Haul Run (Vince at Maple Lane Market / Dottie at the Laundromat, +$32) into a real 3D crate-hauling mini-game: pick up 4 wooden supply crates from the curb, carry them one at a time in 1st- or 3rd-person, and stack them onto the wooden loading pallet.',
      'Upgraded Snow Shoveling (Sam / June during snowy weather, +$28) into a 3D sidewalk-clearing mini-game with 6 frosty snowdrift mounds that leave cleared walkway patches and banked snow ridges as you shovel.',
      'Added a new quick odd job — Park & Street Sweep (Marcus at Maple Lane Park / Hank at the Post Office, +$18) — to pick up 5 scattered 3D cans, coffee cups, and flyers in mild weather.',
      'Capped odd jobs at 2 per day so they stay a fun side hustle without replacing regular shifts, fishing, gardening, or parcel delivery.'
    ]
  },
  {
    version: '0.37',
    date: '2026-12-10',
    title: 'Interactive 3D Leaf Cleanup Mini-Game for Walt & June',
    notes: [
      'Upgraded Walt’s (and June’s) Yard Cleanup odd job from an instant dialogue click into a real 3D leaf-bagging mini-game!',
      'Accepting the job spawns 6 interactive autumn leaf piles around the lot with golden ring markers, minimap guidance, and a live progress tracker — walk up and press E / tap each pile to bend down, bag it into a tied kraft yard bag, and earn $22 + Fitness XP + Friendship once all 6 are cleared.'
    ]
  },
  {
    version: '0.36.1',
    date: '2026-12-10',
    title: "Fix Walt's MakeHuman Helper Skirt & Tights Geometry",
    notes: [
      'Baked Walt’s 7 MPFB2 shape keys directly into his base mesh and stripped the hidden MakeHuman helper geometry (helper-skirt, helper-tights, and joint proxy cubes) that Blender exported unmasked, reducing npc-walt.glb to a clean 2.48 MB.'
    ]
  },
  {
    version: '0.36',
    date: '2026-12-10',
    title: 'Custom MakeHuman Character for Walt',
    notes: [
      'Imported your custom MakeHuman Walt character (npc-walt.glb, 53-bone Game engine rig, WebP-optimized from 22.9 MB to 4.92 MB with 100% original face, eyes, hair, and outfit resolution) and wired him in as Walt at the Trailer Park.'
    ]
  },
  {
    version: '0.35.6',
    date: '2026-12-10',
    title: "Redesigned Walt as a Young Stoner Supermarket Stocker",
    notes: [
      'Replaced Walt’s female model with a young male body, shaggy shoulder-length hair, slouchy knit beanie, Maple Lane Market green shirt, baggy dark pants, and worn sneakers.'
    ]
  },
  {
    version: '0.35.5',
    date: '2026-12-10',
    title: 'Fix 3D Prop Orientation, Flush Loft Placement & Level Car Screen',
    notes: [
      'Fixed placeGltfProp so extracted 3D sub-models (like the vintage TV & media console) preserve their parent world orientation instead of importing sideways or shrunken.',
      'Re-aligned all 2nd-floor loft props (full-height 2.02 m bookshelf, 0.76 m desk with flush laptop, chair, and 0.68 m vintage media console with flush TV) so nothing floats or sinks.',
      'Leveled the crooked center radio display in the pickup truck and softened its bezel and glow to blend naturally into the dashboard.'
    ]
  },
  {
    version: '0.35.4',
    date: '2026-12-10',
    title: "Sam's Front-Door Visit & Relocated Starting Patrol",
    notes: [
      'Moved Sam’s starting patrol down the street by his own house so he no longer loiters outside your front yard at the start of the game.',
      'Fixed Sam’s front-door knock after you finish reading Kyle’s note: Sam now actually walks up the sidewalk to your front door, knocks on arrival, and waits for you to answer.'
    ]
  },
  {
    version: '0.35.3',
    date: '2026-12-10',
    title: 'Upgraded 3D Unpacked Living-Room & Desk Keepsakes',
    notes: [
      'Replaced the blocky unpacked living-room crate & radio with a real 3D wooden nightstand (nightstand.glb), 3D potted houseplant (potted-plant.glb), detailed retro walnut tabletop radio with glowing amber dial & antenna, and stacked hardcover books.',
      'Upgraded the unpacked home-office desk setup with a real 3D laptop (laptop.glb), handled ceramic coffee mug, and framed Maple Lane sunset photo.'
    ]
  },
  {
    version: '0.35.2',
    date: '2026-12-10',
    title: "Fix Kyle's Folded Note Closing",
    notes: [
      "Fixed Kyle's folded note popup staying stuck open when clicking Close or pressing Esc/E (inline display:flex was overriding the hidden attribute)."
    ]
  },
  {
    version: '0.35.1',
    date: '2026-12-10',
    title: 'Bottom Cinematic Dialogue Bar & Detailed Hand-Fitted Keys',
    notes: [
      'Redesigned chat/dialogue windows into a sleek bottom-anchored frosted-glass bar with a speaker badge and clear scene visibility above, so dialogue never covers characters’ faces or the middle of the screen.',
      'Replaced the blocky low-poly keys with detailed metallic PBR brass & silver keys (with sculpted teeth, bow holes, split steel ring, and leather fob) seated cleanly between the thumb and fingers when unlocking doors instead of floating above the hand.'
    ]
  },
  {
    version: '0.35',
    date: '2026-12-10',
    title: 'Upgraded Pickup Cab Interior & Opening Drive Hands',
    notes: [
      'Upgraded the pickup truck interior with a leather-wrapped rotating steering wheel, glowing MPH/RPM/Fuel instrument cluster with brushed chrome bezels, illuminated center radio screen with climate knobs, dash phone cradle, rear-view mirror with swaying pine air freshener, and warm cabin lighting.',
      'Fixed the missing camera matrix sync during the opening cinematic drive so your character’s hands now grip the steering wheel cleanly at 9-and-3 and turn with the wheel.',
      'Seated your full 3D character behind the wheel during the exterior Route 9 highway shots so you can see her driving the pickup from outside.'
    ]
  },
  {
    version: '0.34.3',
    date: '2026-12-10',
    title: "Interactive Kyle's Folded Note & Sam's Snack Fix",
    notes: [
      "Made Kyle's folded note on the living room floor interactive with a handwritten creased-paper look — press E / tap it anytime to open and read the full note.",
      "Fixed Sam's Day 1 housewarming snack so it is properly added to your inventory."
    ]
  },
  {
    version: '0.34.2',
    date: '2026-12-10',
    title: 'Realistic Outfit-Matched First-Person Hands & Sleeves',
    notes: [
      'Upgraded first-person hand shading with natural skin sheen and realistic nails, and slimmed hand proportions to match Maria.',
      'Replaced the chunky untextured blue cylinders with slim tapered sleeves featuring a woven fabric bump texture — automatically switching to sleek matte-black Cyber Pop jacket sleeves (with metallic cuff trim) for Maria, or bare skin forearms with a dark wristband for Maria (No Jacket).'
    ]
  },
  {
    version: '0.34.1',
    date: '2026-12-10',
    title: 'Smooth Grab/Interact Animations & Fix Body-Zoom / Ghost Hands',
    notes: [
      'Locked the full-body mesh hidden for the entire duration of first-person actions and camera dips (plus a settle buffer) so bending down to pick up items never zooms a 3D body into the camera.',
      'Permanently suppressed floating first-person hands whenever 3rd-person mode is enabled, even when standing close to walls, washers, or counters.',
      'Slowed grab, pickup, load, door, and button animations from frantic 2.4× speed to natural human pacing (1.1×–1.35×) with smoother 0.32s cross-fades.',
      'Added smooth auto-turn in 3rd-person to face the object you are interacting with, and synced carried box/basket appearance to the actual grab moment.'
    ]
  },
  {
    version: '0.34',
    date: '2026-12-10',
    title: 'Living Character Animations & World Interactions Pack',
    notes: [
      '3rd-Person Driving & Steering Hands: toggle 3rd-person (V / 3P) while driving the pickup to see your character seated behind the wheel with steering-reactive hands and turn glances.',
      'Visible 3D Held Phone: opening your phone in 3rd-person raises a glowing 3D smartphone in your hand with a natural downward glance.',
      'Stairs, Banking & Stop Momentum: subtle forward/backward lean on stairs, smooth torso banking into turns while running, and a brief momentum settle when stopping from a sprint.',
      'World-Interactive Props: cast and reel a 3D fishing rod with bobber at the Maple Lane pond, and carry a visible Maple Lane Market shopping bag after purchases.',
      'Living Idle, Weather & Mood: organic idle look-around and breathing sway, shivering/arm-hug in freezing weather, and a subtle tired slouch when Energy drops below 25.',
      'Social Gestures & NPC Awareness: wave hello when starting conversations, nod while listening, and see nearby Maple Lane townsfolk turn their heads to glance at you as you walk past.'
    ]
  },
  {
    version: '0.33.3',
    date: '2026-12-10',
    title: 'Remove Ground Disc Between Character Feet',
    notes: [
      'Removed the extra flat contact-shadow disc sitting between the character’s feet so the ground stays completely clean and relies on the natural 3D shadow.'
    ]
  },
  {
    version: '0.33.2',
    date: '2026-12-10',
    title: 'Restore Full-Res Maria Face & Grounded Foot Shadow',
    notes: [
      'Rebuilt Maria (Cyber Pop) with selective cloth optimization only, keeping her face, eyes, eyebrows, eyelashes, hair, and feet at 100% original resolution so her face renders cleanly without distortion.',
      'Lowered, shrunk, and softened the 3rd-person contact shadow disc so it sits cleanly beneath her soles instead of clipping across her feet.'
    ]
  },
  {
    version: '0.33.1',
    date: '2026-12-10',
    title: 'Fix Body Clipping During First-Person Actions',
    notes: [
      'Hid the full-body character mesh during active first-person actions and carrying (and increased first-person body clearance to 0.24 m) so leaning torso or jacket geometry never clips into the first-person view.'
    ]
  },
  {
    version: '0.33',
    date: '2026-12-10',
    title: 'GTA-Style 3rd-Person Character Polish Pack',
    notes: [
      'Free-Orbit 3rd-Person Camera & Directional Turning: orbit the camera 360° around your character while standing still, and watch her turn smoothly toward any WASD movement direction.',
      'Full-Body Sitting & NPC Head Look-At: stay in 3rd-person while seated on benches, swings, and sofas with a natural seated pose, and turn your head smoothly toward NPCs during conversations.',
      'Wardrobe & Hairstyles: added "Maria (No Jacket)" toggle in Phone → Style to take off her Cyber Pop outer jacket anytime, plus sculpted 3D hair for Human Foundation tinted by your Hair swatch.',
      'Held Props & Weather Details: automatically open a 3D umbrella in the rain, hold a coffee cup when drinking, plus a crisp grounding contact shadow, cold-morning breath mist, and sprint dust/snow puffs.'
    ]
  },
  {
    version: '0.32.1',
    date: '2026-12-10',
    title: 'Natural Night Sky Stars, Soft Particles & Ground Headlights',
    notes: [
      'Replaced the grid-patterned sky stars with organically scattered, soft circular pinpoint stars across two twinkling layers.',
      'Added a soft radial glow texture to golden-hour dust motes and nighttime fireflies so they appear as smooth glowing orbs instead of pixelated squares.',
      'Replaced the floating mid-air headlight cones on traffic cars and the pickup truck with realistic ground-projected light pools on the asphalt.'
    ]
  },
  {
    version: '0.32',
    date: '2026-12-10',
    title: 'Laundry Supply Vending Machine & Quarter Change Machine',
    notes: [
      'Replaced the plain outdoor box at Maple Lane Laundromat with a detailed 3D Laundry Supplies Vending Machine featuring a lit glass display, 3 shelves of detergent boxes & lavender softener bottles, glowing LED readout, coin/bill slots, selection buttons, and a chrome delivery chute.',
      'Stocked the laundromat vending machine exclusively with laundry supplies (Detergent $2 and Fabric Softener $2 — no snacks).',
      'Added an interactive commercial Quarter Change Machine right beside it with a glowing bill slot, status LED, silver quarters tray, and coin-clink change exchange.'
    ]
  },
  {
    version: '0.31.5',
    date: '2026-12-10',
    title: 'Straighter Natural Walk Stance & Brisker Speed',
    notes: [
      'Straightened splayed A-stance legs on MPFB/MakeHuman rigs (Maria & Human Foundation) into vertical T-pose reference so walking steps cleanly forward instead of bow-legged.',
      'Raised casual walking speed to a brisker 3.3 m/s (and Shift-run to 6.5 m/s) while keeping smooth acceleration and braking.'
    ]
  },
  {
    version: '0.31.4',
    date: '2026-12-10',
    title: 'Foot-Matched Walk Speed & Smooth Movement',
    notes: [
      'Matched casual walking speed (2.25 m/s) and Shift-running speed (5.6 m/s) directly to each character’s scaled stride length so footsteps stay planted on the road with no sliding.',
      'Added smooth acceleration and braking when starting or stopping movement for a natural third-person feel.'
    ]
  },
  {
    version: '0.31.3',
    date: '2026-12-10',
    title: 'Fix Carried Box & Truck-Grab Hand Placement',
    notes: [
      'Fixed carried boxes and laundry baskets floating beside the character or clipping into the torso/shoulders by refreshing posed arm world matrices each frame and tracking the box cleanly in front of both hands during grab, lift, and walk animations.'
    ]
  },
  {
    version: '0.31.2',
    date: '2026-12-10',
    title: 'Steady Casual Third-Person Walk',
    notes: [
      'Tuned third-person walk and run playback cadence so Maria, Foundation, and other playable characters stroll at a relaxed, steady pace (~1.15×) instead of speed-walking at 2.6×.',
      'Centered and dampened lateral hip sway and vertical crouch sink during the walk cycle for a smooth, natural casual stride.'
    ]
  },
  {
    version: '0.31.1',
    date: '2026-12-10',
    title: 'Fix Character Transparency Holes in Phone Style Viewer',
    notes: [
      'Fixed solid skin, eyes, clothing, and hair materials on Human Foundation, Maria (Cyber Pop), and other MakeHuman characters so they write properly to the depth buffer instead of showing see-through holes when spinning in the Phone Style 3D viewer or third-person camera.'
    ]
  },
  {
    version: '0.31',
    date: '2026-12-10',
    title: 'Playable Character: Maria (Cyber Pop)',
    notes: [
      'Added Maria (Cyber Pop) as a selectable playable character in the phone Style app (Outfit → Maria (Cyber Pop)), built on the 53-bone MPFB rig with full support for walking, running, opening doors, carrying, and third-person actions.',
      'Optimized Maria_CyberPop.glb for smooth browser and phone play (mesh simplification + WebP textures) while preserving her articulated fingers and Cyber Pop outfit details.'
    ]
  },
  {
    version: '0.30',
    date: '2026-12-10',
    title: 'Real 3D Upstairs Loft Furniture & Vintage Media Console',
    notes: [
      'Replaced the blocky procedural upstairs bookshelf, computer desk, chair, laptop, armchair, coffee table, nightstand, and corner potted plants with detailed CC0 3D GLB models.',
      'Imported and WebP-optimized the Vintage Living Room Furniture pack (CC-BY-4.0, Renend Studio) for a real 3D wooden media console and vintage TV along the east loft wall.'
    ]
  },
  {
    version: '0.29',
    date: '2026-12-10',
    title: 'Ceiling Flicker Fix, Craftsman Staircase & Furnished Loft',
    notes: [
      'Fixed ground-floor ceiling z-fighting flicker by giving the second-floor hardwood slab a clean 3 cm clearance above the downstairs ceiling.',
      'Upgraded the staircase with closed white risers, PBR oak bullnose treads, a woven stair runner with brass stair rods, angled oak stringer beams, carved newel posts with brass collars, and dual oak handrails.',
      'Furnished the second-floor loft with PBR wood flooring, exposed timber ceiling beams, sage curtains, a reading armchair & window lounge, a quilted guest daybed with nightstand lamp, a stocked 3D library bookcase, a home-office desk with glowing monitor & chair, a vinyl turntable credenza with speakers, framed wall art, and potted plants.'
    ]
  },
  {
    version: '0.28.1',
    date: '2026-12-10',
    title: 'Fix Double Hands During First-Person Actions',
    notes: [
      'Hid the full-body character rig arms while in first-person mode so opening doors, carrying, and other interactions only show the dedicated first-person hands (while keeping full-body arms visible in third-person).'
    ]
  },
  {
    version: '0.28',
    date: '2026-12-10',
    title: 'Human Foundation Playable Character & A-Pose Rig Upgrade',
    notes: [
      'Upgraded the default playable character ("Foundation Casual") to the new 53-joint Human Foundation 3D rig with articulated fingers, crisp WebP textures, and full support for walking, running, opening doors, carrying, and Style app outfit tinting.',
      'Preserved the previous playable character as "Classic Jacket" in the phone Style app so you can switch between them anytime.',
      'Added automatic A-pose to T-pose arm compensation and lowercase head bone mapping in the Mixamo animation retargeter so A-posed characters interact cleanly with the world.'
    ]
  },
  {
    version: '0.27',
    date: '2026-11-28',
    title: 'Two-Story House, Crisp 3D Textures & Backyard Patio',
    notes: [
      'Texture Sharpness Fix: enabled high anisotropic filtering (up to 16×) across all downloaded 3D GLB/glTF models so buildings, vehicles, furniture, and props stay crisp instead of blurring at angles.',
      'Full Two-Story House: added a walkable 3D hardwood staircase with handrail rising into a cozy Second-Floor Loft with safety railings, a wide Maple Lane lookout window, reading bench, bookcase, trophy credenza, and lounge daybed.',
      'Kitchen, Shower & Backyard Patio: removed the painted side/garage door from the kitchen wall, added an interactive Bathroom Shower (+35 Clean, +10 Energy), and built a cedar Backyard Patio Deck with lounge seating and cafe string lights.'
    ]
  },
  {
    version: '0.26',
    date: '2026-11-28',
    title: 'Cozy Home Interior & Curb Appeal Overhaul',
    notes: [
      'Added crisp white baseboards, crown moulding, doorway casings, wooden window sills, brass curtain rods, and soft sage-linen curtains across the living room, bedroom, and kitchen.',
      'Built a cozy interactive brick hearth fireplace in the living room with flickering embers and warm light (press E to light/extinguish for +8 Energy).',
      'Upgraded the kitchen with upper wall cabinets, a stainless steel sink & gooseneck faucet, hanging copper/steel cookware rack, and warm under-cabinet glow.',
      'Polished the bedroom and bathroom with an interactive standing full-length mirror, glowing bedside lamp & alarm clock, backlit bathroom vanity mirror, chrome rain showerhead, and folded towel rack.',
      'Upgraded the front yard with a brass "14 MAPLE LANE" house plaque, woven welcome mat, and 6 warm glowing solar pathway lights along the stone walkway.'
    ]
  },
  {
    version: '0.25',
    date: '2026-11-28',
    title: 'Gas Station Hoses, Canopy Glow & Store Details',
    notes: [
      'Added smooth hanging rubber fuel hoses and chrome nozzles in holsters on both sides of all 4 fuel pumps.',
      'Mounted 8 recessed glowing canopy LED light panels with soft warm asphalt light pools that illuminate the forecourt at dusk and night.',
      'Added glowing cherry & blue-raspberry slushie barrels with spinning swirl paddles plus gentle rising steam wisps above the coffee pots.',
      'Dressed the storefront with a "BAGGED ICE" emblem, a wire-mesh Propane Exchange Cage stocked with cylinders, entrance planter boxes, overhead aisle signs, a convex chrome security mirror, and a glowing green register readout.'
    ]
  },
  {
    version: '0.24',
    date: '2026-11-28',
    title: 'Maple Lane Fuel & Go Visual Overhaul',
    notes: [
      'Upgraded the gas station with a modern PBR surface polish on fuel pumps, brushed steel trim, glossy coffee/slushie machines, cool-lit drink coolers, and polished store floor tiles.',
      'Added glowing digital price displays and Regular/Plus/Premium octane buttons on all 4 pumps, plus illuminated Pump #1–#4 canopy plaques.',
      'Dressed the forecourt with painted parking stalls, yellow pump-island guide lanes, glossy safety bollards, windshield squeegee/trash stations, and a Free Air & Water station.',
      'Added a glowing double-sided LED Roadside Fuel Price Sign, warm canopy fascia accent lighting, a glowing "FRESH COFFEE & SLUSHIES" bar sign, entrance welcome mat, and a neon "OPEN" window sign.'
    ]
  },
  {
    version: '0.23',
    date: '2026-11-28',
    title: 'Laundromat Doors, Timers & Cozy Waiting Nook',
    notes: [
      'Hinged chrome porthole doors now swing open smoothly when loading or unloading a washer/dryer and crack ajar when a cycle finishes.',
      'Added live digital LED countdown displays (RDY / minutes left / DONE) on every washer and dryer control strip.',
      'Dressed the interior with rolling chrome wire laundry carts, a warm counter desk lamp, potted plant, folded pastel towels, 3D ceiling light fixtures, and a glowing "OPEN 24 HOURS" neon window sign.',
      'Added a cozy waiting nook with a retro red $1 Gumball Machine (+5 Energy) and a $2 Hot Coffee & Tea Station (+15 Energy).'
    ]
  },
  {
    version: '0.22',
    date: '2026-11-28',
    title: 'Modern Brushed Stainless Washers & Dryers',
    notes: [
      'Upgraded all laundromat washers and dryers to a sleek modern brushed stainless steel finish with smooth 48-segment chrome porthole bezels, dark rubber gaskets, door handles, and curved specular glass domes.',
      'Added always-visible 256×256 perforated stainless-steel inner drums with soft interior lighting while running, plus sleek dark-acrylic control strips with rotary cycle dials and glowing status bars.',
      'Added warm-white overhead interior strip lights and a freshly-mopped sheen to the laundromat floor tiles so the stainless steel and curved glass gleam.'
    ]
  },
  {
    version: '0.21',
    date: '2026-11-28',
    title: 'Cozy Laundromat Experience',
    notes: [
      'New Magazine Rack by the indoor benches: read Maple Valley Monthly while your washer or dryer runs to pass time straight to completion (+5 Energy).',
      'Warm clothes refresh & Fabric Softener ($2): pulling your clothes fresh out of the dryer restores +8 Energy (+15 Energy with lavender Fabric Softener from the new island dispenser).',
      'Richer Laundromat Shifts: live Drop-Off Order Board, color-coded customer bags with deadline timers, +$5 bonus for every 3 on-time orders in a row, and Dottie Friendship rewards.',
      'Lucky finds & sensory polish: chance to find $1–$3 in stray quarters when unloading machines, soapy suds in running washers, warm rising steam above running dryers, and an overhead Self-Serve Washers sign.'
    ]
  },
  {
    version: '0.20.1',
    date: '2026-11-28',
    title: 'Fixes: Chapter 3, Mood & Odd Jobs',
    notes: [
      'Chapter 3 no longer gets stuck when your bag is full — Walt and the time capsule wait until you have room, and Walt keeps a spare flashlight.',
      'Mood rewards (Maple the cat, fishing, story moments, notice board jobs) now give you a little Energy instead of nothing.',
      'Cold days now count for the winter odd jobs, the "Today:" town-event message only shows once a day, and the laundromat folding table gives the right hint for your own load.'
    ]
  },
  {
    version: '0.20',
    date: '2026-11-28',
    title: 'Laundromat & Soap Overhaul',
    notes: [
      'Added a clearly labeled indoor Soap & Detergent Dispenser ($2) mounted right beside the center-island washers, plus Dottie now sells Detergent directly across the counter and Maple Lane Market stocks it in the household aisle.',
      'One-step washing: if you walk up to a washer without detergent in your bag, you can now start a wash directly for $5 (wash + soap included).',
      'Made washers, dryers, and the outdoor vending machine much easier to reach and trigger, added glowing blue Ready LEDs on usable machines, and added clearer signage and status hints.'
    ]
  },
  {
    version: '0.19',
    date: '2026-11-28',
    title: 'Mystery Chapter 3: The East Creek Signal (Phase B Complete)',
    notes: [
      'New Story Chapter: after completing Chapter 2 (PO Box #14), Walt texts you about a strange amber glint by Maple Lane Park Pond after dark and lends you his Field Flashlight (press F or toggle from Bag).',
      'Night-Time Investigation: explore the north-east bank of Maple Lane Pond after 7 PM with your Flashlight ON to uncover the East Creek Time Capsule.',
      'Friendship-Aware Dialogue Branches: close friendships with Walt and Vince unlock extra hints, heartfelt backstory, and a $100 Town Steward bonus ($75 standard) plus an epilogue from Dr. Maya.'
    ]
  },
  {
    version: '0.18',
    date: '2026-11-28',
    title: 'Adoptable Pet (Maple) & Cozy Home Upgrade',
    notes: [
      'Meet Maple, a friendly ginger tabby cat wandering Maple Lane! Pet her daily or offer fresh fish/snacks to build Bond (3/3) and adopt her — once adopted, press E anytime to have her follow you on walks or curl up for a nap inside your house.',
      'Cozy Home Upgrade: added 3 new 3D items in the Phone Home app — Cozy Pet Bed (where Maple naps!), Warm String Lights, and Kitchen Espresso Corner.',
      'Added 4 switchable Home Themes in the Phone Home app (Classic, Valley Sage, Autumn Cabin, and Misty Morning) that tint your house interior live.'
    ]
  },
  {
    version: '0.17',
    date: '2026-11-28',
    title: 'Weekly Town Events (Live Calendar)',
    notes: [
      "Saturday Park Farmers' Market (8 AM–6 PM): 3 striped pop-up stalls appear in Maple Lane Park Plaza with rotating weekly seeds, homemade treats, and a +20% bonus when selling backyard produce or fish.",
      'Sunday Pond Fishing Derby (7 AM–7 PM): fish caught at Maple Lane Pond score points on the town leaderboard against Walt, Sam, and Hank — beat 1st place to win $45 and unlock a permanent 3D Golden Trout Trophy inside your house!',
      'Phone Calendar App now highlights Saturday Market (green dot) and Sunday Derby (gold dot) days with a live weekly events schedule.'
    ]
  },
  {
    version: '0.16',
    date: '2026-11-28',
    title: 'Photo Gigs, Framed Home Photos & Seasonal Odd Jobs',
    notes: [
      'Notice Board Photo Gigs: pick up 3 new photography commissions at the Post Office (Park Wildlife Snap with Camera Zoom for Sam, Golden-Hour Maple Lane with Warm/Golden filter for June, and Vintage Valley Portrait in Cozy B&W for Dottie).',
      'Framed Gallery Photos at Home: 3 wooden picture frames mounted in your Living Room, Kitchen, and Bedroom — tap "Hang at home" on any photo in your Phone Gallery or press E on a wall frame to cycle your photos.',
      'Weather-Reactive Seasonal Odd Jobs: help neighbours with Snow Shoveling during cold/snowy spells (Sam & June), Yard Cleanup in mild weather (Walt & June), and Supply Haul Runs (Vince & Dottie) for daily cash, Fitness XP, and Friendship.'
    ]
  },
  {
    version: '0.15.2',
    date: '2026-11-28',
    title: 'Sleek Phone Style & Wardrobe Layout',
    notes: [
      'Removed the old 2D ghost character from appearing behind the live 3D character in the Phone Style app.',
      'Redesigned the Style & Wardrobe layout into a compact, sleek 3D stage with Wardrobe / Colors tabs and inline color rows so you can customize without bulky scrolling.'
    ]
  },
  {
    version: '0.15.1',
    date: '2026-11-28',
    title: 'Phone Hand Alignment & Mesh Fix',
    notes: [
      'Fixed the duplicate floating hand in front of the camera when opening your phone in first-person.',
      'Fixed missing wrist/palm triangles on the realistic first-person hand mesh and reseated the fingers behind the phone case so they wrap cleanly around the edge without poking through the screen.'
    ]
  },
  {
    version: '0.15',
    date: '2026-11-28',
    title: 'Home Cooking & Backyard Gardening',
    notes: [
      'Interactive Kitchen Stove Recipe Menu: cook 7 home-cooked meals (Home Meal, Morning Pancakes, Garden Salad, Fresh Tomato Soup, Pan-Seared Trout, Hearty Harvest Stew, and Warm Cocoa) for stronger Hunger & Energy buffs.',
      'Share any home-cooked meal with Maple Lane neighbours during conversation for a big Friendship boost.',
      'Backyard Kitchen Garden: 4 cedar raised garden beds behind your house — buy Tomato, Herb, or Pumpkin Seeds at Vince\'s Market, water them (rain waters them automatically!), grow crops overnight, and harvest produce to cook or sell back to Vince.'
    ]
  },
  {
    version: '0.14',
    date: '2026-11-28',
    title: 'Realism Pass 5: Park Squirrels (Phase A Complete)',
    notes: [
      'Upgraded Maple Lane Park\'s scurrying squirrels with a realistic 3D tree squirrel model, completing the Phase A 3D realism pass alongside the pond mallard ducks and roadside deer.'
    ]
  },
  {
    version: '0.13',
    date: '2026-11-28',
    title: '3D Wardrobe & Style Viewer',
    notes: [
      'Upgraded the Phone Style app with a live interactive 3D turntable character viewer—drag to spin 360° and toggle Idle/Walk poses.',
      'Added 5 switchable 3D Outfits (Casual Jacket, Town Clerk, Relaxed Tee, Cozy Sweater, Classic Coat) and 4 wearable 3D Accessories (Baseball Cap, Knit Beanie, Glasses, Daypack).',
      'Shirt, Pants, Hair, and Shoes color swatches now recolor your rigged 3D character live, with smoother walk/run animation blending.'
    ]
  },
  {
    version: '0.12.2',
    date: '2026-11-28',
    title: 'First-Person Rigged Body & Smooth Boot',
    notes: [
      'Looking down in first-person now shows your real rigged 3D character (torso, arms, clothes, and shoes) instead of the blocky placeholder body.',
      'Removed the extra blocky door from the pickup truck and throttled background asset loading for a smoother, faster startup.'
    ]
  },
  {
    version: '0.12.1',
    date: '2026-11-28',
    title: 'Real Hands on Your Phone',
    notes: [
      'Your phone is now held by the same realistic hand: palm on the back, fingers curled around the left edge, and your thumb reaching onto the screen as you tap.'
    ]
  },
  {
    version: '0.12',
    date: '2026-11-28',
    title: 'Real First-Person Hands',
    notes: [
      'Your first-person hands are now a detailed, textured 3D model with knuckles, nails and natural skin colour that follows your skin choice.',
      'Fingers move with what you do: they grip doors, baskets and the steering wheel, make a fist to knock, point to press buttons, open to wave, close around your new keys and tap while typing.'
    ]
  },
  {
    version: '0.11',
    date: '2026-11-28',
    title: 'Welcoming Title Screen Overhaul',
    notes: [
      'Replaced the plain boot box with a warm golden-hour Maple Lane welcome splash and hid the controls box and crosshair while on the title screen.',
      'Redesigned the live 3D title screen with drifting autumn maple leaves, a glowing frosted-glass hero card, a live time-of-day postcard pill, a shimmering "Enter Maple Lane" button, and a clean 2-column menu.'
    ]
  },
  {
    version: '0.10',
    date: '2026-11-28',
    title: 'Realism Pass 4: Town Traffic & Pond Ducks',
    notes: [
      'Upgraded passing AI traffic on Maple Lane & Route 9 with 3 realistic 3D vehicles (Silver Sedan, Black SUV, Red Coupe) while keeping dusk/night headlights, brake lights, and yielding.',
      'Upgraded Maple Lane Park\'s pond ducks with a realistic 3D Mallard Duck model.'
    ]
  },
  {
    version: '0.9',
    date: '2026-11-28',
    title: 'Realism Pass 3: Street, Yard & Park Props',
    notes: [
      'Upgraded Maple Lane Park with realistic wooden picnic tables, painted wooden benches, planter boxes, galvanized trash cans, and a sunny plaza patio set.',
      'Added realistic curbside benches and trash cans along Maple Lane, plus wooden planter boxes and a cozy porch rocking chair in your front yard.'
    ]
  },
  {
    version: '0.8.1',
    date: '2026-11-28',
    title: 'Fishing & Town Fixes',
    notes: [
      'Fish you catch now actually go in your bag (and fishing costs energy and lifts your mood), so you can sell them to Vince and finish the chowder and locket quests.',
      'Quest mood rewards now apply, and the postcard quest needs a new photo taken after you accept it.',
      'Passing cars are solid, drive the whole road from Route 9 to the park, and never pop in or out where you can see.',
      'House furniture swaps to the new models piece by piece, so pieces never double up.',
      'The radio remembers your station and volume, and the pond & breeze sounds play from the start.'
    ]
  },
  {
    version: '0.8',
    date: '2026-11-28',
    title: 'Realism Pass 2: Cozy Home Furniture',
    notes: [
      'Upgraded your house interior with realistic 3D furniture: sofa, coffee table, mid-century reading armchair, wooden kitchen dining set, desk chair, classic laptop, and bedroom nightstand.',
      'Upgraded the Home Decor Potted Plant and Walnut Bookshelf with realistic 3D models.'
    ]
  },
  {
    version: '0.7',
    date: '2026-11-28',
    title: 'Realism Pass 1: PBR Surfaces',
    notes: [
      'Upgraded Maple Lane\'s lawns, asphalt road, concrete sidewalks, driveway, trailer park gravel, and your house\'s hardwood floors with real CC0 photographic PBR textures (diffuse, normal, and roughness maps).'
    ]
  },
  {
    version: '0.6',
    date: '2026-11-28',
    title: 'Living Valley, Camera & Maple FM',
    notes: [
      'Passing AI traffic now cruises Maple Lane & Route 9 with headlights, brake lights, and polite yielding for you and your pickup.',
      'Neighbours pop open colorful umbrellas when it rains, and playful squirrels scurry around Maple Lane Park.',
      'Phone Camera now supports 1×/1.5×/2× zoom, live film filters (Warm Film, Golden, Cozy B&W), and a 12-photo Gallery.',
      'New Maple FM Radio phone app with 3 cozy procedural stations (press R while driving to cycle stations) plus pond & breeze ambience.',
      'Pond Fishing at Maple Lane Park: cast from the footbridge for valley fish (sellable to Vince) or rare clues, plus an interactive Community Notice Board inside the Post Office with open-ended multi-source quests.',
      'Major graphics polish: sky reflections, 3D lighting relief on siding/brick/roofs, 3D grass & leaves, Fresnel pond water, 3D parallax mountains, and live Look Presets in Settings.'
    ]
  },
  {
    version: '0.5',
    date: '2026-11-27',
    title: 'A Maple Lane story',
    notes: [
      'The title screen now looks out over Maple Lane with the pickup parked out front, lit to match your device\'s clock.',
      'The Route 9 opening has new titles, a "Welcome to Maple Lane" sign at the town entrance, and a smooth hand-off to the driver\'s seat.',
      'After watching the intro once, hold the skip button (or X) on later viewings to jump to the arrival.'
    ]
  },
  {
    version: '0.4',
    date: '2026-11-27',
    title: 'Weather & Main Menu',
    notes: [
      'Weather now changes gradually over game hours: clear → partly cloudy → overcast → drizzle → rain, and back again.',
      'Snow! Cold spells bring flurries that build into snowfall, and snow settles on the lawns and sidewalks, then slowly melts.',
      'The phone Weather app shows the temperature, cold spells and snow on the ground.',
      'New, gentler opening song for the Route 9 drive ("Heartwarming" by Kevin MacLeod).',
      'Title screen: press-start screen, What\'s New patch notes and a Credits page.'
    ]
  },
  {
    version: '0.3',
    date: '2026-11-27',
    title: 'Day One',
    notes: [
      'Route 9 now flows seamlessly into Maple Lane, with a grazing roadside deer and story captions.',
      'Step out of the pickup, open the hinged bed cover and tailgate, and drag your boxes off.',
      'Rita and the townsfolk are real 3D clothed characters; cutscene cameras now face whoever is talking.',
      'Bigger house with an open living room, a walk-in Post Office (PO Box #14) and a rebuilt playground.',
      'Phone redesign with a two-way Messages app, a Map app with search and pins, and a Fullscreen button.'
    ]
  },
  {
    version: '0.2',
    date: '2026-11-27',
    title: 'Road Trip',
    notes: [
      'A cinematic road-trip opening: drive into town in your pickup truck with the radio on.',
      'Your own character as the player, plus new neighbours made from the same rig.',
      'Shift to run, a gas station with fuel for the truck, and a community clinic.',
      'The Market restocks its shelves at night.'
    ]
  },
  {
    version: '0.1',
    date: '2026-11-26',
    title: 'Moving In',
    notes: [
      'Title screen with three save slots, a pause menu and settings.',
      'Laundromat and trailer park, animated neighbours with daily routines.',
      'Third-person actions, a debug menu, and in-game feedback (F9).'
    ]
  }
];

export const LATEST_VERSION = CHANGELOG[0].version;

const SEEN_KEY = 'mapleValleyLife_seenVersion';

/** Compare "0.10" > "0.9" correctly. */
export function compareVersions(a, b) {
  const pa = String(a || '0').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

export function hasUnseenUpdate(seenVersion, latest = LATEST_VERSION) {
  return !seenVersion || compareVersions(latest, seenVersion) > 0;
}

export function readSeenVersion(storage = globalThis.localStorage) {
  try { return storage ? storage.getItem(SEEN_KEY) : null; } catch { return null; }
}

export function markUpdatesSeen(storage = globalThis.localStorage, latest = LATEST_VERSION) {
  try { storage?.setItem(SEEN_KEY, latest); } catch { /* private mode */ }
}

/** "2026-11-27" → "Nov 27, 2026" without timezone surprises. */
export function formatNoteDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return String(iso || '');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[Number(m[2]) - 1] || ''} ${Number(m[3])}, ${m[1]}`;
}
