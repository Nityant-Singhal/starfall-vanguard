<p align="center">
  <img src="screenshots/banner.svg" alt="Starfall Vanguard — 2D Orbital Action Arena Roguelite PWA" width="100%" />
</p>

<p align="center">
  <a href="https://nityant-singhal.github.io/starfall-vanguard/"><img src="https://img.shields.io/badge/▶_Play_Live-22D3EE?style=for-the-badge&logoColor=050816" alt="Play Live" /></a>
  <img src="https://img.shields.io/badge/6_Pilots-0D1033?style=for-the-badge" alt="6 Pilots" />
  <img src="https://img.shields.io/badge/8_Weapons_•_4_Evolutions-0D1033?style=for-the-badge" alt="8 Weapons 4 Evolutions" />
  <img src="https://img.shields.io/badge/Under_50_KB_Gzipped-0D1033?style=for-the-badge" alt="Under 50 KB Gzipped" />
</p>

<p align="center">
  A fast-paced, zero-paywall <strong>2D orbital action arena roguelite PWA</strong> built with <strong>TypeScript (strict), HTML5 Canvas, Vite 6, Vitest 3, and procedural Web Audio</strong> — zero external image or audio assets.
</p>

---

## Gallery

<p align="center">
  <img src="screenshots/starfall-home.png" alt="Starfall Vanguard Title Screen & Live AI Battle" width="96%" />
  <br/><sub><strong>Launch Dock</strong> · 6 pilots, 3 orbital biomes &amp; live AI demo battle</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="screenshots/starfall-combat.png" alt="Starfall Vanguard Orbital Arena Combat" width="100%" />
      <br/><sub><strong>Orbital Arena Combat</strong> · Fixed 60 Hz spatial-hash bullet-heaven action</sub>
    </td>
    <td width="50%" align="center">
      <img src="screenshots/starfall-hangar.png" alt="Starfall Vanguard Hangar — 6 Permanent Upgrades" width="100%" />
      <br/><sub><strong>Vanguard Hangar</strong> · 6 permanent chassis upgrades earned with Star Shards</sub>
    </td>
  </tr>
</table>

---

## Highlights

- **6 Playable Vanguard Pilots** — Distinct hull silhouettes, starting weapons, passive perks, and Ultimate abilities (3 unlocked immediately + 3 via earned Star Shards).
- **8 Active Weapons + 4 Evolutions** — *Hyperion Gatling*, *Tempest Ring*, *Mjolnir Relay*, and *Supernova Barrage*, plus *Rail Lance*, *Cryo Drones*, *Gravity Well* &amp; *Chakram*.
- **3 Orbital Biomes** — *Cobalt Deck*, *Solaris Foundry*, and *Glacier Relay* with cached offscreen tiled deck plates and parallax starfields.
- **8 Enemies &amp; 3 Multi-Phase Bosses** — *Iron Warden* (1:30), *Vortex Weaver* (3:00), and *Solar Leviathan* (4:30), Victory at 5:00 + **Endless Overdrive**.
- **6 Passive Modules &amp; 6 Hangar Meta-Upgrades** — Saved locally in `localStorage`.

---

## Controls

| Action | Input |
| :--- | :--- |
| Move | `WASD` / Arrow Keys / Touch Thumbstick |
| Dash (i-frames) | `Space` / `Shift` / Dash button |
| Ultimate Ability | `Q` / `E` / Right-Click / Ult button |
| Auto / Manual Aim | `F` / HUD Toggle |
| Level-Up Choice | `1` / `2` / `3` / Click |
| Pause / Mute | `P` or `Esc` · `M` |

```bash
npm install
npm test
npm run build
npm run verify
```

<p align="center"><sub>Built by <strong>Nityant Singhal</strong> — © 2026 All Rights Reserved.</sub></p>
