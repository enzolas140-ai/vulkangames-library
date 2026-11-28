# VulkanFPS — rebuild specification

## Product goal

Rebuild VulkanFPS as an original, competitive arena FPS in the VulkanGames universe. The current public 0.1 prototype is retained as a fallback; this branch is the replacement track and is not published to GitHub Pages until the required gates pass.

## Creative direction and world

Working title: **VulkanFPS: The Caldera Wars**.

The game takes place on Vulkara, a volcanic world built around the sleeping Primordial Forge. When the Forge fractured, its living magma was split into Cinder Cores. Three factions fight over the cores and the routes between unstable calderas:

- **Ashen Guard** — former wardens of the Forge, using precision weapons and defensive tech.
- **Pyrebound** — scavengers who bind living lava into melee weapons, including the signature twin **Lava Scythes**.
- **Obsidian Choir** — exiles who weaponize seismic resonance and volcanic glass.

The story is delivered through an intro cinematic, map briefings, character/weapon unlock records, seasonal events and post-match lore fragments. This is original VulkanFPS lore, not a Veck.io/RIVALS reskin.

## Game feel and controls

### Desktop

| Input | Action |
|---|---|
| W A S D | Move |
| Mouse | Aim / look |
| Left mouse | Fire / light attack |
| Right mouse | Aim / guard / alternate attack |
| Space | Jump; hold-to-bhop option |
| C | Crouch; hold into slide when moving fast |
| Q | Directional dash |
| Left Shift | Sprint |
| R | Reload |
| E | Interact |
| 1–4 / wheel | Weapon slots |
| Tab | Scoreboard |
| Esc | Pause |

Movement requirements:
- Fixed-step simulation independent of render FPS.
- Ground acceleration/friction, air acceleration and momentum retention.
- Bunny hopping with consistent jump buffering and optional auto-bhop.
- Crouch and momentum-preserving slide on C.
- Directional dash with cooldown/energy rules, trail and recovery animation.
- Camera/weapon bob, landing, jump, slide, dash, recoil and hit reactions.
- No input handlers bound to menu buttons that accidentally toggle pointer lock.

### Mobile and controller

- Left virtual stick for movement; right-side drag region for look.
- Independent pointer IDs so movement, aiming and firing can happen at the same time.
- Large, separated fire, jump, slide, dash, reload and interact buttons.
- Configurable sensitivity, dead zone, left/right handed layout and HUD scale.
- Controller/gamepad support with remapping and vibration where available.
- Keyboard, mouse, touch and gamepad feed one normalized input layer.

## Combat and content

- Signature weapon: **Lava Scythes**, a paired 3D melee weapon with chained light/heavy combos, hit-stop, sparks, heat trails, dash-strike and recovery frames.
- Ranged weapon families: assault rifle, precision rail weapon, burst pistol, volcanic shotgun and explosive launcher. Each needs original weapon model, recoil, firing/reload animations, muzzle FX, sound and balance data.
- Full viewmodel arms with rigged hands/fingers, weapon IK/grip alignment, inspect, sprint, reload, fire and melee animations.
- Opponent characters have full-body rigs, locomotion blend trees, jump/fall/land, slide, dash, hit, death and emote animations.
- Maps are authored in Blender and exported as optimized glTF/GLB, with collision meshes separate from render meshes, LODs, baked lighting and original props.
- Visual bar: premium stylized realism, detailed readable materials, strong lighting and silhouettes; not primitive-only placeholder geometry. Use texture atlases, baked lighting, compressed textures and LODs to stay light.

## Progression and economy

- Server-owned account profile and opaque session token.
- Persistent **Cinder Credits** wallet; every earning/spend is an append-only transaction.
- XP, level, seasonal rank, lifetime stats, match history and combat challenges.
- Cosmetic inventory for weapon skins, scythe variants, character outfits, gloves, finishers, banners and emotes.
- Store previews use the real 3D model; purchases are atomic and checked server-side.
- Competitive ranks: Ember → Basalt → Obsidian → Magmaheart → Caldera → Primordial. Ranked rating is calculated server-side; seasonal rewards are based on final validated rank.
- No paid/random gambling loot boxes. Unlocks are earned or bought with transparent fixed prices.

## Multiplayer and security

- Cloudflare Durable Object per match/room for real-time coordination.
- Server-authoritative movement, weapon fire cadence, hit validation, damage, kills, round state and score.
- Client prediction and server reconciliation; interpolation for remote players.
- Matchmaking queues, private codes, party flow, reconnect grace, region/ping display, team balance and match-end results.
- D1 for persistent accounts, wallet ledger, inventory, cosmetics, match records, seasonal ranks and leaderboard queries.
- Durable Objects are not a global in-memory leaderboard. Match state and persistent profile data have separate ownership.
- Never trust client-supplied kills, credits, XP, inventory, damage, coordinates or rank.
- Rate limiting, schema validation, replay protection for purchases, audit logs and moderation hooks.

## Technical architecture

- Browser client: Three.js/WebGL2 renderer, modular ES modules, GLTFLoader/AnimationMixer, physically based materials and a single normalized input system.
- Simulation: fixed-step movement/combat layer, independent of rendering and UI.
- Content: GLB models with skeletons/animations, KTX2/Basis textures, audio sprite/streaming, map manifest and collision metadata.
- Audio: original VulkanFPS music theme and original layered combat sounds. Music ducking and spatial effects.
- Backend: Cloudflare Worker API + Durable Objects for match rooms + D1 for persistent player data.
- Tests: deterministic movement physics tests, input tests, weapon/server validation, economy transaction tests, multiplayer room integration and desktop/mobile browser smoke tests.

## Reference project and licensing

FPS2 reference: https://github.com/Parking-Master/FPS2 (MIT source license). Study its Three.js/GLTF/AnimationMixer structure, touch/gamepad handling, inventory/store patterns and menu responsiveness. Do not copy its branding, game identity or external assets blindly. The FPS2 README credits multiple third-party model artists and licenses; each reused asset would need its own verified attribution/license. VulkanFPS will use original models, textures, sounds, maps, lore and UI.

## Milestones and release gates

1. **Core movement/input** — fixed-step Quake-style movement, reliable PC controls, multi-touch, slide, bunny-hop and dash. Automated physics/input tests pass.
2. **Combat foundation** — scythes and one ranged weapon, hit validation, recoil, combos, animation state machine, effects and audio.
3. **Art pipeline** — one production-quality character, hands/viewmodel, weapon and vertical-slice arena with LOD/texture budgets. No primitive placeholder assets in the release build.
4. **Online matches** — authoritative rooms, client prediction, interpolation, reconnect and end-of-match validation.
5. **Accounts/progression** — authentication, D1 profile, Cinder Credits ledger, inventory, store, ranked rating and leaderboard.
6. **Content/lore** — maps, factions, intro sequence, briefings, unlock story and original soundtrack.
7. **Release gate** — 30-minute soak, 8+ player test, movement abuse/security tests, desktop/browser compatibility, touch devices, target FPS/performance and persistence tests.

No stage is described as complete until its tests and visual/browser evidence pass. The public site remains on the last working build until the replacement passes the release gate.
