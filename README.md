# Starfall Vanguard

Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

A fast-paced, zero-paywall 2D orbital action arena roguelite ("bullet-heaven" / survivor-like) built as an offline-ready Progressive Web App using TypeScript (strict), HTML5 2D Canvas, Vite 6, Vitest 3, and synthesized Web Audio API sound effects. Zero external image or audio assets.

## Highlights

- **6 Playable Vanguard Pilots** (3 unlocked immediately + 3 unlockable with earned Star Shards), each with a distinct hull silhouette, starting weapon, passive perk, and Ultimate ability.
- **8 Active Weapons + 4 Weapon Evolutions**:
  - *Pulse Repeater* + *Coolant Core* → **Hyperion Gatling**
  - *Orbit Blades* + *Servo Stabilizer* → **Tempest Ring** (shreds enemy projectiles)
  - *Arc Coil* + *Capacitor Bank* → **Mjolnir Relay**
  - *Nova Mortar* + *Blast Optics* → **Supernova Barrage**
  - *Rail Lance*, *Cryo Drones*, *Gravity Well*, *Chakram*
- **6 Passive Modules** & **6 Permanent Hangar Meta-Upgrades** (persisted in `localStorage`).
- **3 Orbital Biomes**: *Cobalt Deck*, *Solaris Foundry*, and *Glacier Relay* — rendered with cached offscreen tiled deck plates, bevels, hazard bays, conduit veins, and parallax starfields.
- **8 Enemy Archetypes & 3 Multi-Phase Bosses**: *Iron Warden* (1:30), *Vortex Weaver* (3:00), *Solar Leviathan* (4:30), with Victory at 5:00 and an optional **Endless Overdrive** mode.
- **Live AI Title Battle**: Full-screen autonomous demo battle running behind the floating launch dock.
- **Responsive Controls**: Desktop keyboard/mouse + mobile virtual thumbstick & touch buttons.

## Controls

| Action | Input |
| --- | --- |
| Move | `WASD` / Arrow Keys / Touch Thumbstick |
| Dash (i-frames) | `Space` / `Shift` / Dash button |
| Ultimate Ability | `Q` / `E` / Right-Click / Ult button |
| Toggle Auto / Manual Aim | `F` / HUD Toggle |
| Level-Up Choice | `1` / `2` / `3` / Click |
| Pause | `P` / `Esc` |
| Mute Audio | `M` |

## Architecture

- `src/sim/` — **100% pure, DOM-free deterministic simulation**: Mulberry32 PRNG (`rng.ts`), reusable spatial hash grid (`spatial.ts`), catalogs (`catalog.ts`), pure meta-progression math & save sanitizer (`meta.ts`), fixed-timestep `1/60` Hz engine (`engine.ts`).
- `src/render/renderer.ts` — High-DPI Canvas renderer with offscreen cached biome tiles, contact shadows, telegraphs, beams, particles, and floating damage numbers.
- `src/audio/sound.ts` — Zero-asset Web Audio API synthesizer with pentatonic XP streaks and toggleable ambient synth pulse.
- `src/ui/` — Glassmorphic cockpit HUD, bespoke inline SVG icon library, modals, and mobile touch controls.
- `tests/` — Deterministic Vitest simulation suite and bundle verification script.

## Development & Verification

```bash
npm install
npm test
npm run build
npm run verify
```
