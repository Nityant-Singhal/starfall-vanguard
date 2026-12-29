// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.
import { BIOME_MAP, BOSS_MAP, ENEMY_MAP, PILOT_MAP } from '../sim/catalog';
import { ARENA_RADIUS } from '../sim/types';
import type {
  BiomeDef,
  BiomeId,
  BossId,
  EnemyEntity,
  EnemyId,
  GameState,
  HazardZone,
  OwnedWeapon,
  PickupEntity,
  PilotId,
  ProjectileEntity,
} from '../sim/types';

const TWO_PI = Math.PI * 2;
const TILE_SIZE = 512;

interface StarDot {
  x: number;
  y: number;
  size: number;
  alpha: number;
  twinkleOffset: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

/** High-DPI 2D Canvas renderer with cached biome floor tiles and layered visual polish. */
export class ArenaRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly tileCache: Map<BiomeId, HTMLCanvasElement> = new Map();
  private readonly patternCache: Map<BiomeId, CanvasPattern | null> = new Map();
  private readonly stars: StarDot[] = [];
  private readonly motes: AmbientMote[] = [];
  private width = 1280;
  private height = 720;
  private dpr = 1;
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('2D canvas context unavailable');
    }
    this.ctx = context;

    // Seed deterministic decorative starfield & drifting orbital dust
    let seed = 13379;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 85; i++) {
      this.stars.push({
        x: rand(),
        y: rand(),
        size: 0.9 + rand() * 1.9,
        alpha: 0.25 + rand() * 0.65,
        twinkleOffset: rand() * TWO_PI,
      });
    }
    for (let i = 0; i < 48; i++) {
      this.motes.push({
        x: rand(),
        y: rand(),
        vx: (rand() - 0.5) * 0.015,
        vy: -0.006 - rand() * 0.012,
        size: 1.4 + rand() * 2.6,
        alpha: 0.16 + rand() * 0.35,
      });
    }

    this.resize();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(240, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  public screenToWorld(clientX: number, clientY: number, state: GameState): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: state.cameraX + (sx - this.width * 0.5),
      y: state.cameraY + (sy - this.height * 0.5),
    };
  }

  private getBiomeTile(biomeId: BiomeId): HTMLCanvasElement {
    const cached = this.tileCache.get(biomeId);
    if (cached) return cached;

    const b = BIOME_MAP[biomeId];
    const off = document.createElement('canvas');
    off.width = TILE_SIZE;
    off.height = TILE_SIZE;
    const g = off.getContext('2d')!;

    // Rich mid-tone orbital deck base (never muddy pitch-black!)
    g.fillStyle = b.floorBase;
    g.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

    // Subtle micro-grain speckles for tactile sci-fi metal surface
    g.fillStyle = 'rgba(255,255,255,0.025)';
    for (let i = 0; i < 420; i++) {
      const gx = (i * 73) % TILE_SIZE;
      const gy = (i * 139 + Math.floor(i / 7) * 19) % TILE_SIZE;
      g.fillRect(gx, gy, 2, 2);
    }

    // Recessed deck plating grid (4x4 macro panels)
    const step = 128;
    for (let py = 0; py < TILE_SIZE; py += step) {
      for (let px = 0; px < TILE_SIZE; px += step) {
        const inset = 6;
        // Outer groove
        g.strokeStyle = b.floorGroove;
        g.lineWidth = 3;
        g.strokeRect(px + 1.5, py + 1.5, step - 3, step - 3);

        // Raised deck plate with subtle alternating shade
        const alt = ((px / step + py / step) & 1) === 0;
        g.fillStyle = alt ? b.floorPanel : b.floorBase;
        g.fillRect(px + inset, py + inset, step - inset * 2, step - inset * 2);

        // Crisp bevel highlights (top/left light, bottom/right shadow)
        g.strokeStyle = b.floorBevel;
        g.globalAlpha = 0.55;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(px + inset, py + step - inset);
        g.lineTo(px + inset, py + inset);
        g.lineTo(px + step - inset, py + inset);
        g.stroke();

        g.strokeStyle = b.floorGroove;
        g.globalAlpha = 0.65;
        g.beginPath();
        g.moveTo(px + step - inset, py + inset);
        g.lineTo(px + step - inset, py + step - inset);
        g.lineTo(px + inset, py + step - inset);
        g.stroke();
        g.globalAlpha = 1;

        // Corner rivets
        g.fillStyle = b.floorGroove;
        const rOff = 13;
        const corners = [
          [px + rOff, py + rOff],
          [px + step - rOff, py + rOff],
          [px + rOff, py + step - rOff],
          [px + step - rOff, py + step - rOff],
        ];
        for (const [rx, ry] of corners) {
          g.beginPath();
          g.arc(rx!, ry!, 2.2, 0, TWO_PI);
          g.fill();
        }
      }
    }

    // Biome-specific energy conduit veins & painted hazard bay accents
    g.save();
    g.strokeStyle = b.conduitColor;
    g.globalAlpha = biomeId === 'solaris_foundry' ? 0.24 : 0.16;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 128);
    g.lineTo(TILE_SIZE, 128);
    g.moveTo(256, 0);
    g.lineTo(256, TILE_SIZE);
    g.stroke();

    // Glowing intersection node
    g.globalAlpha = biomeId === 'solaris_foundry' ? 0.34 : 0.25;
    g.fillStyle = b.conduitColor;
    g.beginPath();
    g.arc(256, 128, 7, 0, TWO_PI);
    g.fill();

    // Painted deck stencil bay (subtle hazard stripe band on one tile)
    g.globalAlpha = 0.18;
    g.fillStyle = b.hazardColor;
    g.save();
    g.beginPath();
    g.rect(14, 396, 100, 14);
    g.clip();
    for (let sx = -20; sx < 140; sx += 18) {
      g.beginPath();
      g.moveTo(sx, 412);
      g.lineTo(sx + 8, 412);
      g.lineTo(sx + 18, 394);
      g.lineTo(sx + 10, 394);
      g.closePath();
      g.fill();
    }
    g.restore();

    // Small deck marker cross
    g.globalAlpha = 0.2;
    g.strokeStyle = b.hazardColor;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(384, 384, 22, 0, TWO_PI);
    g.moveTo(354, 384);
    g.lineTo(372, 384);
    g.moveTo(396, 384);
    g.lineTo(414, 384);
    g.moveTo(384, 354);
    g.lineTo(384, 372);
    g.moveTo(384, 396);
    g.lineTo(384, 414);
    g.stroke();
    g.restore();

    if (biomeId === 'glacier_relay') {
      // Crisp frost seam diagonals
      g.save();
      g.strokeStyle = '#bae6fd';
      g.globalAlpha = 0.12;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(128, 256);
      g.lineTo(176, 304);
      g.lineTo(192, 344);
      g.moveTo(384, 128);
      g.lineTo(432, 86);
      g.stroke();
      g.restore();
    }

    this.tileCache.set(biomeId, off);
    return off;
  }

  public render(state: GameState, dt: number): void {
    this.time += dt;
    const ctx = this.ctx;
    const biome = BIOME_MAP[state.biomeId];
    const w = this.width;
    const h = this.height;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Deep orbital space backdrop + soft nebula wash
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, biome.spaceTop);
    bgGrad.addColorStop(1, biome.spaceBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle parallax nebula glows
    const nebX1 = w * 0.25 - state.cameraX * 0.04;
    const nebY1 = h * 0.3 - state.cameraY * 0.04;
    const ng1 = ctx.createRadialGradient(nebX1, nebY1, 10, nebX1, nebY1, Math.max(w, h) * 0.55);
    ng1.addColorStop(0, biome.nebulaA);
    ng1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ng1;
    ctx.fillRect(0, 0, w, h);

    const nebX2 = w * 0.78 - state.cameraX * 0.03;
    const nebY2 = h * 0.72 - state.cameraY * 0.03;
    const ng2 = ctx.createRadialGradient(nebX2, nebY2, 10, nebX2, nebY2, Math.max(w, h) * 0.5);
    ng2.addColorStop(0, biome.nebulaB);
    ng2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ng2;
    ctx.fillRect(0, 0, w, h);

    // Distant parallax twinkling stars (visible around platform rim!)
    ctx.fillStyle = '#f8fafc';
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i]!;
      const sx = ((st.x * w - state.cameraX * 0.08) % w + w) % w;
      const sy = ((st.y * h - state.cameraY * 0.08) % h + h) % h;
      const twinkle = 0.7 + 0.3 * Math.sin(this.time * 2.2 + st.twinkleOffset);
      ctx.globalAlpha = st.alpha * twinkle;
      ctx.beginPath();
      ctx.arc(sx, sy, st.size, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 2. Apply camera + screen shake transform
    const shakeX = state.shake > 0.1 ? (Math.random() - 0.5) * state.shake * 1.9 : 0;
    const shakeY = state.shake > 0.1 ? (Math.random() - 0.5) * state.shake * 1.9 : 0;
    const camX = state.cameraX + shakeX;
    const camY = state.cameraY + shakeY;

    ctx.save();
    ctx.translate(w * 0.5 - camX, h * 0.5 - camY);

    // Draw circular orbital deck platform with cached tile pattern
    this.drawArenaFloor(ctx, state.biomeId, biome);

    // 3. Ground hazards, telegraphs, vortexes, burn zones
    for (let i = 0; i < state.hazards.length; i++) {
      this.drawHazard(ctx, state.hazards[i]!);
    }

    // 4. Enemy telegraphs (dart wasp & charger ram lane lines, turret aim beam)
    this.drawEnemyTelegraphs(ctx, state);

    // 5. Boss Iron Warden laser spokes
    this.drawBossLasers(ctx, state);

    // 6. Pickups (XP gems, medkits, magnets, bombs, boss chests)
    for (let i = 0; i < state.pickups.length; i++) {
      this.drawPickup(ctx, state.pickups[i]!, state.player.x, state.player.y);
    }

    // 7. Player shadows & entities
    // Orbiting blades & cryo drones shadows
    this.drawOrbitals(ctx, state, true);

    // Enemy contact shadows
    ctx.fillStyle = 'rgba(7, 12, 24, 0.36)';
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i]!;
      if (Math.abs(e.x - camX) > w * 0.62 || Math.abs(e.y - camY) > h * 0.62) continue;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + e.radius * 0.55, e.radius * 0.88, e.radius * 0.42, 0, 0, TWO_PI);
      ctx.fill();
    }

    // Player contact shadow
    ctx.beginPath();
    ctx.ellipse(
      state.player.x,
      state.player.y + state.player.radius * 0.65,
      state.player.radius * 0.92,
      state.player.radius * 0.46,
      0,
      0,
      TWO_PI,
    );
    ctx.fill();

    // 8. Dash afterimages
    for (const img of state.player.afterimages) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, img.alpha * 0.5);
      ctx.translate(img.x, img.y);
      ctx.rotate(img.angle + Math.PI / 2);
      this.drawPilotHull(ctx, state.pilotId, true, img.color);
      ctx.restore();
    }

    // 9. Enemies & Bosses
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i]!;
      if (Math.abs(e.x - camX) > w * 0.65 || Math.abs(e.y - camY) > h * 0.65) continue;
      this.drawEnemy(ctx, e);
    }

    // 10. Player pilot + orbiting blades / cryo drones
    this.drawPlayer(ctx, state);
    this.drawOrbitals(ctx, state, false);

    // 11. Beams & lightning arcs
    this.drawBeams(ctx, state);
    this.drawLightningArcs(ctx, state);

    // 12. Projectiles
    for (let i = 0; i < state.projectiles.length; i++) {
      const pr = state.projectiles[i]!;
      if (Math.abs(pr.x - camX) > w * 0.62 || Math.abs(pr.y - camY) > h * 0.62) continue;
      this.drawProjectile(ctx, pr);
    }

    // 13. Particles
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i]!;
      const t = 1 - pt.life / pt.maxLife;
      const alpha = Math.max(0, 1 - t);
      ctx.globalAlpha = alpha;
      if (pt.ring) {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1.5, 5 * (1 - t));
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(4, pt.size * (0.25 + 0.75 * t)), 0, TWO_PI);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0.8, pt.size * (1 - t * 0.55)), 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 14. Floating damage numbers
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < state.damageNumbers.length; i++) {
      const dn = state.damageNumbers[i]!;
      const lifeRatio = dn.life / dn.maxLife;
      const pop = lifeRatio > 0.8 ? 1 + (lifeRatio - 0.8) * 1.4 : 1;
      const size = Math.round((dn.crit ? 18 : 13) * dn.scale * pop);
      ctx.globalAlpha = Math.min(1, lifeRatio * 1.6);
      ctx.font = `800 ${size}px "Segoe UI", system-ui, sans-serif`;
      ctx.strokeStyle = 'rgba(10, 15, 28, 0.85)';
      ctx.lineWidth = 3.5;
      ctx.strokeText(dn.text, dn.x, dn.y);
      ctx.fillStyle = dn.color;
      ctx.fillText(dn.text, dn.x, dn.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore(); // end world transform

    // 15. Subtle drifting orbital motes in screen space
    ctx.fillStyle = biome.particleColor;
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i]!;
      m.x = (m.x + m.vx * dt + 1) % 1;
      m.y = (m.y + m.vy * dt + 1) % 1;
      ctx.globalAlpha = m.alpha;
      ctx.beginPath();
      ctx.arc(m.x * w, m.y * h, m.size, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 16. Offscreen boss indicator arrow
    this.drawOffscreenBossIndicator(ctx, state, camX, camY, w, h);

    // 17. Soft vignette & low-HP danger pulse
    const vig = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.34,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.72,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(7, 12, 24, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    const hpRatio = state.player.hp / Math.max(1, state.player.maxHp);
    if (!state.isDemo && state.mode === 'playing' && hpRatio < 0.3) {
      const pulse = 0.16 + 0.14 * Math.sin(this.time * 7);
      const redVig = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.28,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.7,
      );
      redVig.addColorStop(0, 'rgba(239, 68, 68, 0)');
      redVig.addColorStop(1, `rgba(239, 68, 68, ${pulse.toFixed(3)})`);
      ctx.fillStyle = redVig;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private drawArenaFloor(ctx: CanvasRenderingContext2D, biomeId: BiomeId, b: BiomeDef): void {
    const tile = this.getBiomeTile(biomeId);
    let pat = this.patternCache.get(biomeId);
    if (pat === undefined) {
      pat = ctx.createPattern(tile, 'repeat');
      this.patternCache.set(biomeId, pat);
    }

    ctx.save();
    // Outer drop shadow separating orbital station platform from space
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.arc(0, 18, ARENA_RADIUS + 26, 0, TWO_PI);
    ctx.fill();

    // Platform hull ring
    ctx.beginPath();
    ctx.arc(0, 0, ARENA_RADIUS, 0, TWO_PI);
    ctx.clip();

    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(-ARENA_RADIUS, -ARENA_RADIUS, ARENA_RADIUS * 2, ARENA_RADIUS * 2);
    } else {
      ctx.fillStyle = b.floorBase;
      ctx.fillRect(-ARENA_RADIUS, -ARENA_RADIUS, ARENA_RADIUS * 2, ARENA_RADIUS * 2);
    }

    // Center landing pad emblem for strong spatial orientation
    ctx.save();
    ctx.strokeStyle = b.accent;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 140, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([18, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, 210, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = b.hazardColor;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.arc(0, 0, 480, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Glowing arena boundary energy rim
    ctx.save();
    ctx.strokeStyle = b.hazardColor;
    ctx.lineWidth = 10;
    ctx.globalAlpha = 0.72;
    ctx.setLineDash([36, 20]);
    ctx.beginPath();
    ctx.arc(0, 0, ARENA_RADIUS - 5, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = b.accent;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, ARENA_RADIUS + 4, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }

  private drawHazard(ctx: CanvasRenderingContext2D, h: HazardZone): void {
    ctx.save();
    const progress = 1 - Math.max(0, h.timer) / h.duration;

    switch (h.kind) {
      case 'mortar_telegraph': {
        ctx.fillStyle = h.fromPlayer ? 'rgba(251, 146, 60, 0.16)' : 'rgba(239, 68, 68, 0.22)';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, TWO_PI);
        ctx.fill();

        // Filling inner ring telegraph
        ctx.fillStyle = h.fromPlayer ? 'rgba(253, 186, 116, 0.26)' : 'rgba(239, 68, 68, 0.34)';
        ctx.beginPath();
        ctx.arc(h.x, h.y, Math.max(4, h.radius * progress), 0, TWO_PI);
        ctx.fill();

        ctx.strokeStyle = h.color;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);

        // Falling mortar shell streak
        const shellY = h.y - (1 - progress) * 260;
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(h.x, shellY, h.isEvolved ? 8 : 6, 0, TWO_PI);
        ctx.fill();
        break;
      }
      case 'burn_zone': {
        const fade = Math.min(1, h.timer / 0.6);
        const grad = ctx.createRadialGradient(h.x, h.y, 6, h.x, h.y, h.radius);
        grad.addColorStop(0, `rgba(251, 146, 60, ${(0.38 * fade).toFixed(3)})`);
        grad.addColorStop(0.7, `rgba(239, 68, 68, ${(0.22 * fade).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, TWO_PI);
        ctx.fill();
        break;
      }
      case 'gravity_well': {
        const fade = Math.min(1, h.timer / 0.45);
        const grad = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, h.radius);
        grad.addColorStop(0, `rgba(30, 12, 58, ${(0.85 * fade).toFixed(3)})`);
        grad.addColorStop(0.4, `rgba(192, 132, 252, ${(0.36 * fade).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(192, 132, 252, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, TWO_PI);
        ctx.fill();

        // Swirling vortex arms
        ctx.strokeStyle = `rgba(233, 213, 255, ${(0.68 * fade).toFixed(3)})`;
        ctx.lineWidth = 2.4;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.radius * (0.35 + k * 0.24), h.angle + k * 1.4, h.angle + k * 1.4 + 1.8);
          ctx.stroke();
        }
        break;
      }
      case 'aegis_dome': {
        const fade = Math.min(1, h.timer / 0.4);
        const grad = ctx.createRadialGradient(h.x, h.y, h.radius * 0.4, h.x, h.y, h.radius);
        grad.addColorStop(0, `rgba(245, 158, 11, ${(0.06 * fade).toFixed(3)})`);
        grad.addColorStop(1, `rgba(251, 191, 36, ${(0.36 * fade).toFixed(3)})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 3.5;
        ctx.globalAlpha = 0.85 * fade;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, TWO_PI);
        ctx.stroke();
        break;
      }
      case 'bomb_ring':
      case 'boss_slam': {
        ctx.fillStyle = h.kind === 'boss_slam' ? 'rgba(244, 63, 94, 0.22)' : 'rgba(251, 146, 60, 0.22)';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = h.kind === 'boss_slam' ? 'rgba(244, 63, 94, 0.36)' : 'rgba(251, 146, 60, 0.38)';
        ctx.beginPath();
        ctx.arc(h.x, h.y, Math.max(4, h.radius * progress), 0, TWO_PI);
        ctx.fill();

        ctx.strokeStyle = h.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, TWO_PI);
        ctx.stroke();
        break;
      }
      default:
        break;
    }

    ctx.restore();
  }

  private drawEnemyTelegraphs(ctx: CanvasRenderingContext2D, state: GameState): void {
    ctx.save();
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i]!;
      if (e.aiState !== 1) continue;
      if (e.kind === 'dart_wasp' || e.kind === 'charger_ram') {
        const len = e.kind === 'charger_ram' ? 320 : 190;
        const x2 = e.x + Math.cos(e.aimAngle) * len;
        const y2 = e.y + Math.sin(e.aimAngle) * len;
        ctx.strokeStyle = e.kind === 'charger_ram' ? 'rgba(244, 63, 94, 0.78)' : 'rgba(250, 204, 21, 0.72)';
        ctx.lineWidth = e.kind === 'charger_ram' ? 14 : 6;
        ctx.globalAlpha = 0.28 + 0.14 * Math.sin(this.time * 28);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (e.kind === 'spire_turret') {
        ctx.strokeStyle = 'rgba(244, 114, 182, 0.7)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.aimAngle) * 340, e.y + Math.sin(e.aimAngle) * 340);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  private drawBossLasers(ctx: CanvasRenderingContext2D, state: GameState): void {
    ctx.save();
    for (let i = 0; i < state.enemies.length; i++) {
      const b = state.enemies[i]!;
      if (!b.isBoss || b.kind !== 'iron_warden') continue;
      const spokes = b.phase === 2 ? 6 : 4;
      const len = 300;
      for (let k = 0; k < spokes; k++) {
        const ang = b.spokeAngle + (k / spokes) * TWO_PI;
        const x2 = b.x + Math.cos(ang) * len;
        const y2 = b.y + Math.sin(ang) * len;
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
        ctx.lineWidth = 18;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawPickup(ctx: CanvasRenderingContext2D, pk: PickupEntity, px: number, py: number): void {
    const bob = Math.sin(this.time * 4.5 + pk.id * 0.7) * 2.2;
    const x = pk.x;
    const y = pk.y + bob;

    ctx.save();
    if (pk.magnetized && pk.kind.startsWith('xp_')) {
      // Crisp magnet trail line toward player
      const dx = px - x;
      const dy = py - y;
      const d = Math.hypot(dx, dy) || 1;
      ctx.strokeStyle = pk.kind === 'xp_gold' ? '#fde047' : pk.kind === 'xp_emerald' ? '#34d399' : '#38bdf8';
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - (dx / d) * 16, y - (dy / d) * 16);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (pk.kind.startsWith('xp_')) {
      const color = pk.kind === 'xp_gold' ? '#fde047' : pk.kind === 'xp_emerald' ? '#34d399' : '#38bdf8';
      const s = pk.kind === 'xp_gold' ? 8.5 : pk.kind === 'xp_emerald' ? 7 : 5.5;
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(x, y - s * 1.25);
      ctx.lineTo(x + s * 0.9, y);
      ctx.lineTo(x, y + s * 1.25);
      ctx.lineTo(x - s * 0.9, y);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.9);
      ctx.lineTo(x + s * 0.35, y - s * 0.1);
      ctx.lineTo(x, y + s * 0.15);
      ctx.lineTo(x - s * 0.35, y - s * 0.1);
      ctx.closePath();
      ctx.fill();
    } else if (pk.kind === 'medkit') {
      ctx.fillStyle = '#0f2e24';
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(x - 2.5, y - 6.5, 5, 13);
      ctx.fillRect(x - 6.5, y - 2.5, 13, 5);
    } else if (pk.kind === 'magnet') {
      ctx.fillStyle = '#172554';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y + 1, 5.5, Math.PI, 0);
      ctx.lineTo(x + 5.5, y + 5.5);
      ctx.moveTo(x - 5.5, y + 1);
      ctx.lineTo(x - 5.5, y + 5.5);
      ctx.stroke();
    } else if (pk.kind === 'bomb') {
      ctx.fillStyle = '#3b1d0c';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 12.5, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(x, y + 1, 5.5, 0, TWO_PI);
      ctx.fill();
    } else if (pk.kind === 'chest') {
      // Ornate glowing Supply/Boss Chest!
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#451a03';
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.roundRect(x - 14, y - 11, 28, 22, 5);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x - 14, y - 2, 28, 4);
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity): void {
    const isFlash = e.hitFlash > 0.25;
    const slowed = e.slowTimer > 0;
    const stunned = e.stunTimer > 0;

    ctx.save();
    ctx.translate(e.x, e.y);

    // Elite golden crown aura
    if (e.isElite) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 9 + Math.sin(this.time * 6) * 2, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (e.isBoss) {
      this.drawBossHull(ctx, e, isFlash);
      ctx.restore();
      return;
    }

    const def = ENEMY_MAP[e.kind as EnemyId];
    const main = isFlash ? '#ffffff' : slowed ? '#67e8f9' : def.color;
    const core = isFlash ? '#ffffff' : def.coreColor;
    const r = e.radius;

    ctx.save();
    ctx.rotate(e.angle);

    switch (e.kind) {
      case 'skitter_drone': {
        ctx.fillStyle = main;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r * 1.15, 0);
        ctx.lineTo(-r * 0.8, -r * 0.85);
        ctx.lineTo(-r * 0.35, 0);
        ctx.lineTo(-r * 0.8, r * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(r * 0.12, 0, r * 0.32, 0, TWO_PI);
        ctx.fill();
        break;
      }
      case 'hex_brute': {
        ctx.fillStyle = main;
        ctx.strokeStyle = '#1e1b2e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TWO_PI;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.42, 0, TWO_PI);
        ctx.fill();
        break;
      }
      case 'dart_wasp': {
        ctx.fillStyle = main;
        ctx.strokeStyle = '#1e1b2e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r * 1.35, 0);
        ctx.lineTo(0, -r * 0.6);
        ctx.lineTo(-r * 1.05, -r * 0.95);
        ctx.lineTo(-r * 0.55, 0);
        ctx.lineTo(-r * 1.05, r * 0.95);
        ctx.lineTo(0, r * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(r * 0.2, 0, r * 0.26, 0, TWO_PI);
        ctx.fill();
        break;
      }
      case 'spire_turret': {
        ctx.fillStyle = main;
        ctx.strokeStyle = '#1e1b2e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.88, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, -5, r * 1.18, 10);
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.4, 0, TWO_PI);
        ctx.fill();
        break;
      }
      case 'splitter_cube': {
        ctx.fillStyle = main;
        ctx.strokeStyle = '#1e1b2e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-r * 0.82, -r * 0.82, r * 1.64, r * 1.64, 4);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = core;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.65, -r * 0.65);
        ctx.lineTo(r * 0.65, r * 0.65);
        ctx.moveTo(r * 0.65, -r * 0.65);
        ctx.lineTo(-r * 0.65, r * 0.65);
        ctx.stroke();
        break;
      }
      case 'shieldbearer': {
        ctx.fillStyle = main;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.84, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.34, 0, TWO_PI);
        ctx.fill();
        // Bold directional cyan front energy shield!
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.16, -1.05, 1.05);
        ctx.stroke();
        break;
      }
      case 'charger_ram': {
        ctx.fillStyle = main;
        ctx.strokeStyle = '#1e1b2e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(r * 1.25, 0);
        ctx.lineTo(r * 0.25, -r * 0.9);
        ctx.lineTo(-r, -r * 0.55);
        ctx.lineTo(-r * 0.7, 0);
        ctx.lineTo(-r, r * 0.55);
        ctx.lineTo(r * 0.25, r * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(r * 0.1, -3, r * 0.8, 6);
        break;
      }
      case 'bomber_mite': {
        const pulse = 1 + 0.12 * Math.sin(this.time * 12 + e.pulse);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = main;
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.45, 0, TWO_PI);
        ctx.fill();
        break;
      }
    }
    ctx.restore();

    // Stun spark badge
    if (stunned) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, this.time * 6, this.time * 6 + 1.8);
      ctx.stroke();
    }

    // Mini health bar for damaged elites / brutes
    if (e.hp < e.maxHp && (e.isElite || e.maxHp >= 65)) {
      const bw = r * 1.8;
      const ratio = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(-bw * 0.5, -r - 11, bw, 4.5);
      ctx.fillStyle = e.isElite ? '#fbbf24' : '#f87171';
      ctx.fillRect(-bw * 0.5, -r - 11, bw * ratio, 4.5);
    }

    ctx.restore();
  }

  private drawBossHull(ctx: CanvasRenderingContext2D, b: EnemyEntity, isFlash: boolean): void {
    const def = BOSS_MAP[b.kind as BossId];
    const r = b.radius;
    const main = isFlash ? '#ffffff' : def.color;
    const accent = isFlash ? '#ffffff' : def.accent;

    // Outer HP arc ring directly in world space
    const hpRatio = Math.max(0, b.hp / b.maxHp);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, r + 14, 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = b.phase === 2 ? '#ef4444' : def.color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, r + 14, -Math.PI / 2, -Math.PI / 2 + hpRatio * TWO_PI);
    ctx.stroke();

    // Articulated rotating armor frame
    ctx.save();
    ctx.rotate(b.angle);
    ctx.fillStyle = main;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;

    const sides = b.kind === 'iron_warden' ? 8 : b.kind === 'vortex_weaver' ? 6 : 10;
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TWO_PI;
      const rad = i % 2 === 0 ? r * 1.06 : r * 0.82;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Counter-rotating inner ring
    ctx.rotate(-b.angle * 2.2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4.5;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);

    // Core reactor
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.36, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = b.phase === 2 ? '#fef08a' : accent;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.2 + 0.04 * Math.sin(this.time * 10)), 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, state: GameState): void {
    const p = state.player;
    const pilot = PILOT_MAP[state.pilotId];
    const isFlash = p.hitFlash > 0.25;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Subtle ground glow ring under pilot so they POP instantly in chaotic swarms!
    ctx.fillStyle = pilot.accent;
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 14, 0, TWO_PI);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Brief i-frame / overdrive aura
    if (p.invulnTimer > 0 && !p.aegisShieldActive) {
      ctx.strokeStyle = '#e0f2fe';
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(this.time * 24);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 8, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (p.overdriveTimer > 0) {
      ctx.strokeStyle = '#c4b5fd';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 13, this.time * 5, this.time * 5 + TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.rotate(p.angle + Math.PI / 2);

    // Animated twin thruster exhaust plumes
    const plumeLen = 14 + p.thrustIntensity * 14 + Math.sin(this.time * 42) * 3.5;
    const thrustColor = p.dashTimer > 0 ? '#fde047' : pilot.accent;
    ctx.fillStyle = thrustColor;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(-7, 13);
    ctx.lineTo(-3.5, 13 + plumeLen);
    ctx.lineTo(-0.5, 13);
    ctx.moveTo(0.5, 13);
    ctx.lineTo(3.5, 13 + plumeLen);
    ctx.lineTo(7, 13);
    ctx.fill();
    ctx.globalAlpha = 1;

    this.drawPilotHull(ctx, state.pilotId, false, isFlash ? '#ffffff' : undefined);
    ctx.restore();
  }

  private drawPilotHull(
    ctx: CanvasRenderingContext2D,
    pilotId: PilotId,
    silhouetteOnly: boolean,
    overrideColor?: string,
  ): void {
    const pilot = PILOT_MAP[pilotId];
    const main = overrideColor ?? pilot.accent;
    const body = overrideColor ?? pilot.hullColor;
    const alt = overrideColor ?? pilot.accentAlt;

    ctx.fillStyle = main;
    ctx.strokeStyle = silhouetteOnly ? main : '#f8fafc';
    ctx.lineWidth = silhouetteOnly ? 1 : 2.1;
    ctx.lineJoin = 'round';

    ctx.beginPath();
    switch (pilotId) {
      case 'valkyrie':
        // Sleek swept-wing starfighter
        ctx.moveTo(0, -21);
        ctx.lineTo(8, -4);
        ctx.lineTo(20, 12);
        ctx.lineTo(8, 12);
        ctx.lineTo(5, 17);
        ctx.lineTo(-5, 17);
        ctx.lineTo(-8, 12);
        ctx.lineTo(-20, 12);
        ctx.lineTo(-8, -4);
        break;
      case 'aegis':
        // Armored diamond bastion cruiser
        ctx.moveTo(0, -20);
        ctx.lineTo(13, -7);
        ctx.lineTo(19, 8);
        ctx.lineTo(10, 17);
        ctx.lineTo(-10, 17);
        ctx.lineTo(-19, 8);
        ctx.lineTo(-13, -7);
        break;
      case 'volt':
        // Forward-swept split-delta stealth blade
        ctx.moveTo(0, -22);
        ctx.lineTo(7, -2);
        ctx.lineTo(21, -8);
        ctx.lineTo(14, 15);
        ctx.lineTo(4, 10);
        ctx.lineTo(0, 16);
        ctx.lineTo(-4, 10);
        ctx.lineTo(-14, 15);
        ctx.lineTo(-21, -8);
        ctx.lineTo(-7, -2);
        break;
      case 'solaris':
        // Twin-pronged lance gunship
        ctx.moveTo(-6, -22);
        ctx.lineTo(0, -10);
        ctx.lineTo(6, -22);
        ctx.lineTo(11, -3);
        ctx.lineTo(19, 13);
        ctx.lineTo(7, 15);
        ctx.lineTo(0, 18);
        ctx.lineTo(-7, 15);
        ctx.lineTo(-19, 13);
        ctx.lineTo(-11, -3);
        break;
      case 'cryo':
        // Hex-wing cryo frigate
        ctx.moveTo(0, -19);
        ctx.lineTo(18, -9);
        ctx.lineTo(18, 9);
        ctx.lineTo(0, 18);
        ctx.lineTo(-18, 9);
        ctx.lineTo(-18, -9);
        break;
      case 'nova':
        // Halo-winged siege craft
        ctx.moveTo(0, -21);
        ctx.lineTo(10, -8);
        ctx.lineTo(22, 2);
        ctx.lineTo(15, 16);
        ctx.lineTo(5, 12);
        ctx.lineTo(0, 18);
        ctx.lineTo(-5, 12);
        ctx.lineTo(-15, 16);
        ctx.lineTo(-22, 2);
        ctx.lineTo(-10, -8);
        break;
    }
    ctx.closePath();
    ctx.fill();
    if (!silhouetteOnly) {
      ctx.stroke();
      // Fuselage plate
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(6.5, 4);
      ctx.lineTo(0, 11);
      ctx.lineTo(-6.5, 4);
      ctx.closePath();
      ctx.fill();

      // Glowing cockpit canopy
      ctx.fillStyle = alt;
      ctx.beginPath();
      ctx.ellipse(0, -3, 3.3, 6.2, 0, 0, TWO_PI);
      ctx.fill();
    }
  }

  private drawOrbitals(ctx: CanvasRenderingContext2D, state: GameState, shadowOnly: boolean): void {
    const p = state.player;
    const orbitW = state.weapons.find((w) => w.id === 'orbit_blades' || w.id === 'tempest_ring') as
      | OwnedWeapon
      | undefined;

    if (orbitW) {
      const isEvo = orbitW.id === 'tempest_ring';
      const count = isEvo ? 6 : 1 + orbitW.level;
      const orbitRadius = (isEvo ? 116 : 92 + (orbitW.level - 1) * 6) * state.stats.areaMult;
      const bladeR = (isEvo ? 21 : 15 + orbitW.level * 1.1) * Math.min(1.45, state.stats.areaMult);

      if (!shadowOnly) {
        ctx.save();
        ctx.strokeStyle = isEvo ? 'rgba(251, 191, 36, 0.25)' : 'rgba(245, 158, 11, 0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, orbitRadius, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = 0; i < count; i++) {
        const ang = p.orbitAngle + (i / count) * TWO_PI;
        const bx = p.x + Math.cos(ang) * orbitRadius;
        const by = p.y + Math.sin(ang) * orbitRadius;

        if (shadowOnly) {
          ctx.fillStyle = 'rgba(7, 12, 24, 0.28)';
          ctx.beginPath();
          ctx.ellipse(bx, by + 9, bladeR * 0.72, bladeR * 0.35, 0, 0, TWO_PI);
          ctx.fill();
          continue;
        }

        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(this.time * (isEvo ? 14 : 9) + i);
        if (isEvo) {
          // 6 flaming sawteeth!
          ctx.fillStyle = '#fbbf24';
          ctx.strokeStyle = '#fef3c7';
          ctx.lineWidth = 2;
          ctx.beginPath();
          const teeth = 8;
          for (let t = 0; t < teeth * 2; t++) {
            const ta = (t / (teeth * 2)) * TWO_PI;
            const tr = t % 2 === 0 ? bladeR : bladeR * 0.6;
            const tx = Math.cos(ta) * tr;
            const ty = Math.sin(ta) * tr;
            if (t === 0) ctx.moveTo(tx, ty);
            else ctx.lineTo(tx, ty);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(0, 0, bladeR * 0.35, 0, TWO_PI);
          ctx.fill();
        } else {
          // Twin-winged plasma glaive
          ctx.fillStyle = '#f59e0b';
          ctx.strokeStyle = '#fef3c7';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(0, -bladeR);
          ctx.lineTo(bladeR * 0.45, 0);
          ctx.lineTo(0, bladeR);
          ctx.lineTo(-bladeR * 0.45, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    const cryoW = state.weapons.find((w) => w.id === 'cryo_drones');
    if (cryoW) {
      const count = 1 + Math.ceil(cryoW.level * 0.65);
      const orbitR = 58 * Math.min(1.3, state.stats.areaMult);
      for (let i = 0; i < count; i++) {
        const ang = p.droneAngle + (i / count) * TWO_PI;
        const dx = p.x + Math.cos(ang) * orbitR;
        const dy = p.y + Math.sin(ang) * orbitR;
        if (shadowOnly) {
          ctx.fillStyle = 'rgba(7,12,24,0.28)';
          ctx.beginPath();
          ctx.ellipse(dx, dy + 8, 7, 3.5, 0, 0, TWO_PI);
          ctx.fill();
          continue;
        }
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(ang + Math.PI / 2);
        ctx.fillStyle = '#2dd4bf';
        ctx.strokeStyle = '#ccfbf1';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(7, 4);
        ctx.lineTo(0, 8);
        ctx.lineTo(-7, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawBeams(ctx: CanvasRenderingContext2D, state: GameState): void {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < state.beams.length; i++) {
      const b = state.beams[i]!;
      const alpha = Math.max(0, b.timer / b.maxTimer);
      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width * 2.1;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = b.width * 0.55;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLightningArcs(ctx: CanvasRenderingContext2D, state: GameState): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < state.lightningArcs.length; i++) {
      const arc = state.lightningArcs[i]!;
      if (arc.points.length < 2) continue;
      const alpha = Math.max(0, arc.timer / arc.maxTimer);

      ctx.globalAlpha = alpha * 0.55;
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = arc.width * 2.8;
      ctx.beginPath();
      ctx.moveTo(arc.points[0]!.x, arc.points[0]!.y);
      for (let j = 1; j < arc.points.length; j++) {
        ctx.lineTo(arc.points[j]!.x, arc.points[j]!.y);
      }
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = arc.width * 0.85;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, pr: ProjectileEntity): void {
    ctx.save();
    if (pr.kind === 'chakram') {
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.spin);
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, pr.radius, 0, TWO_PI);
      ctx.stroke();
      ctx.strokeStyle = '#dcfce7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, pr.radius * 0.65, 0, Math.PI * 1.4);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (pr.fromPlayer) {
      // Sleek elongated velocity streak
      const trailLen = pr.kind === 'hyperion' ? 24 : pr.kind === 'missile' ? 22 : 16;
      const dx = Math.cos(pr.angle);
      const dy = Math.sin(pr.angle);
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = pr.radius * 1.75;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pr.x - dx * trailLen, pr.y - dy * trailLen);
      ctx.lineTo(pr.x, pr.y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = pr.radius * 0.72;
      ctx.beginPath();
      ctx.moveTo(pr.x - dx * trailLen * 0.55, pr.y - dy * trailLen * 0.55);
      ctx.lineTo(pr.x, pr.y);
      ctx.stroke();
    } else {
      // High-contrast enemy bullet with dark outline + bright core for effortless dodging!
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius + 2.5, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius + 0.5, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius * 0.48, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawOffscreenBossIndicator(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    camX: number,
    camY: number,
    w: number,
    h: number,
  ): void {
    const boss = state.enemies.find((e) => e.isBoss);
    if (!boss) return;
    const sx = boss.x - camX + w * 0.5;
    const sy = boss.y - camY + h * 0.5;
    const margin = 44;
    if (sx > margin && sx < w - margin && sy > margin && sy < h - margin) return;

    const ang = Math.atan2(sy - h * 0.5, sx - w * 0.5);
    const ix = Math.max(margin, Math.min(w - margin, w * 0.5 + Math.cos(ang) * (w * 0.45)));
    const iy = Math.max(margin + 46, Math.min(h - margin, h * 0.5 + Math.sin(ang) * (h * 0.42)));

    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(ang);
    ctx.fillStyle = BOSS_MAP[boss.kind as BossId].color;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
