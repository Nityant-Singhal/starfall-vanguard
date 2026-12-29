// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.
import {
  BASE_WEAPONS,
  BIOME_MAP,
  BOSSES,
  BOSS_MAP,
  ENEMIES,
  ENEMY_MAP,
  EVOLUTION_PAIRS,
  PASSIVES,
  PASSIVE_MAP,
  PILOT_MAP,
  WEAPON_MAP,
  getPassiveLevelDiff,
  getWeaponLevelDiff,
} from './catalog';
import { SeededRng } from './rng';
import { SpatialHash } from './spatial';
import type {
  AnyWeaponId,
  BossId,
  ComputedStats,
  EnemyEntity,
  EnemyId,
  EvolutionId,
  GameState,
  HazardZone,
  InputState,
  MetaId,
  OwnedWeapon,
  PassiveId,
  PickupKind,
  PilotId,
  ProjectileEntity,
  RunSummary,
  SimConfig,
  SimEvent,
  UpgradeChoice,
  Vec2,
  WeaponId,
} from './types';
import {
  ARENA_RADIUS,
  BOSS_INTERVAL,
  FIXED_DT,
  MAX_ACCUMULATED_DT,
  MAX_DAMAGE_NUMBERS,
  MAX_ENEMIES,
  MAX_ENEMY_PROJECTILES,
  MAX_ITEM_LEVEL,
  MAX_PARTICLES,
  MAX_PASSIVE_SLOTS,
  MAX_PICKUPS,
  MAX_PLAYER_PROJECTILES,
  MAX_WEAPON_SLOTS,
  MAX_XP_SHARDS,
  SURVIVAL_GOAL,
} from './types';

const TWO_PI = Math.PI * 2;
const CONTACT_COOLDOWN_SEC = 0.22;
const ORBIT_HIT_COOLDOWN_SEC = 0.34;
const DEMO_MIN_HP_RATIO = 0.35;

export function xpNeededForLevel(level: number): number {
  const n = Math.max(0, level - 1);
  return Math.round(14 + n * 10 + Math.pow(n, 1.5) * 3.8);
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return distSq(px, py, x1, y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const projX = x1 + dx * t;
  const projY = y1 + dy * t;
  return distSq(px, py, projX, projY);
}

function normalizeAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= TWO_PI;
  while (diff < -Math.PI) diff += TWO_PI;
  return diff;
}

/** Pure, DOM-free deterministic simulation engine for Starfall Vanguard. */
export class GameEngine {
  public state: GameState;
  public readonly rng: SeededRng;
  private readonly enemyHash = new SpatialHash<EnemyEntity>(128);
  private readonly queryScratch: EnemyEntity[] = [];
  private readonly orbitCooldowns: Map<number, number> = new Map();
  private lastConfig: SimConfig;
  private orbitCooldownPruneTimer = 0;

  constructor(config: SimConfig) {
    this.rng = new SeededRng(config.seed);
    this.lastConfig = { ...config, metaLevels: { ...config.metaLevels } };
    this.state = this.createInitialState(config);
    this.seedOpeningWave();
  }

  private createInitialState(config: SimConfig): GameState {
    const pilot = PILOT_MAP[config.pilotId] ?? PILOT_MAP.valkyrie;
    const biome = BIOME_MAP[config.biomeId] ? config.biomeId : 'cobalt_deck';
    const metaLevels: Record<MetaId, number> = {
      hull_armor: config.metaLevels.hull_armor ?? 0,
      plasma_output: config.metaLevels.plasma_output ?? 0,
      thruster_tune: config.metaLevels.thruster_tune ?? 0,
      magnet_array: config.metaLevels.magnet_array ?? 0,
      lucky_core: config.metaLevels.lucky_core ?? 0,
      shard_harvester: config.metaLevels.shard_harvester ?? 0,
    };

    const startingWeapon: OwnedWeapon = {
      id: pilot.startWeapon,
      baseId: pilot.startWeapon,
      level: 1,
      evolved: false,
      cooldownTimer: 0.2,
      damageDealt: 0,
    };

    const stats = this.computeStats(config.pilotId, metaLevels, [], 0);

    return {
      mode: config.isDemo ? 'title' : 'playing',
      isDemo: Boolean(config.isDemo),
      pilotId: pilot.id,
      biomeId: biome,
      autoAim: config.autoAim,
      elapsed: 0,
      waveIndex: 0,
      endlessMode: false,
      victoryTriggered: false,
      bossesSpawned: 0,
      nextBossTime: BOSS_INTERVAL,
      nextEliteTime: 42,
      spawnTimer: 0.55,
      score: 0,
      kills: 0,
      elitesKilled: 0,
      bossesKilled: 0,
      damageDealt: 0,
      shardsEarned: 0,
      xpStreak: 0,
      xpStreakTimer: 0,
      hitstopTimer: 0,
      shake: 0,
      cameraX: 0,
      cameraY: 0,
      pointerX: 160,
      pointerY: 0,
      pendingLevelUps: 0,
      pendingChestChoice: false,
      choices: [],
      banner: null,
      player: {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        radius: 17,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        xp: 0,
        xpToNext: xpNeededForLevel(1),
        level: 1,
        invulnTimer: 0.9,
        hitFlash: 0,
        dashTimer: 0,
        dashCooldownTimer: 0,
        dashDirX: 1,
        dashDirY: 0,
        ultCooldownTimer: config.isDemo ? 6 : 0,
        ultActiveTimer: 0,
        ultType: null,
        ultAngle: 0,
        aegisShieldActive: false,
        orbitAngle: 0,
        droneAngle: 0,
        droneCooldown: 0.3,
        overdriveTimer: 0,
        thrustIntensity: 0,
        afterimages: [],
      },
      stats,
      weapons: [startingWeapon],
      passives: [],
      enemies: [],
      projectiles: [],
      pickups: [],
      hazards: [],
      beams: [],
      lightningArcs: [],
      damageNumbers: [],
      particles: [],
      events: [],
      metaLevels,
      nextEntityId: 1,
      accumulator: 0,
      ultStormTicks: 0,
      ultStormTimer: 0,
    };
  }

  public reset(config?: Partial<SimConfig>): void {
    const merged: SimConfig = {
      ...this.lastConfig,
      ...config,
      metaLevels: config?.metaLevels
        ? { ...config.metaLevels }
        : { ...this.lastConfig.metaLevels },
    };
    this.lastConfig = merged;
    this.rng.seed(merged.seed);
    this.enemyHash.clear();
    this.orbitCooldowns.clear();
    this.state = this.createInitialState(merged);
    this.seedOpeningWave();
  }

  private seedOpeningWave(): void {
    const count = this.state.isDemo ? 14 : 6;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * TWO_PI + this.rng.range(-0.18, 0.18);
      const dist = this.state.isDemo ? this.rng.range(240, 440) : this.rng.range(340, 440);
      this.spawnEnemy('skitter_drone', Math.cos(ang) * dist, Math.sin(ang) * dist, false, false);
    }
    if (this.state.isDemo) {
      // Give the title demo battle extra spectacle right away!
      this.addOrUpgradeWeapon('orbit_blades', true);
      this.addOrUpgradeWeapon('arc_coil', true);
      this.addOrUpgradeWeapon('pulse_repeater', true);
      this.spawnEnemy('hex_brute', 340, -190, false, false);
      this.spawnEnemy('hex_brute', -320, 210, false, false);
    }
  }

  public computeStats(
    pilotId: PilotId,
    metaLevels: Record<MetaId, number>,
    passives: readonly { id: PassiveId; level: number }[],
    overdriveTimer: number,
  ): ComputedStats {
    const pilot = PILOT_MAP[pilotId] ?? PILOT_MAP.valkyrie;
    const pLv = (id: PassiveId) => passives.find((p) => p.id === id)?.level ?? 0;

    const coolantLv = pLv('coolant_core');
    const servoLv = pLv('servo_stabilizer');
    const capLv = pLv('capacitor_bank');
    const opticsLv = pLv('blast_optics');
    const magnetLv = pLv('magnet_halo');
    const nanoLv = pLv('nano_plating');

    const overdriveActive = overdriveTimer > 0;
    const maxHp = Math.round(pilot.baseHp + metaLevels.hull_armor * 14 + nanoLv * 22);
    const regen = nanoLv * 0.7;
    const armor = pilot.baseArmor;
    const moveSpeed =
      pilot.baseSpeed *
      (1 + metaLevels.thruster_tune * 0.04 + magnetLv * 0.06 + (overdriveActive ? 0.25 : 0));
    const damageMult = 1 + pilot.damageBonus + metaLevels.plasma_output * 0.06 + capLv * 0.14;
    const fireRateMult =
      1 + pilot.fireRateBonus + coolantLv * 0.12 + (overdriveActive ? 0.4 : 0);
    const areaMult = 1 + pilot.areaBonus + servoLv * 0.12;
    const projSpeedMult = 1 + pilot.projSpeedBonus + servoLv * 0.1;
    const critChance = clamp(
      pilot.baseCrit + metaLevels.lucky_core * 0.03 + opticsLv * 0.06,
      0,
      0.85,
    );
    const critDamage = 1.65 + pilot.critDamageBonus + metaLevels.lucky_core * 0.1 + opticsLv * 0.18;
    const pickupRange = 115 * (1 + metaLevels.magnet_array * 0.18 + magnetLv * 0.28);
    const dashCooldown = Math.max(
      0.95,
      2.15 * pilot.dashCdMult * Math.max(0.6, 1 - metaLevels.thruster_tune * 0.04),
    );
    const shardMult = 1 + metaLevels.shard_harvester * 0.15;
    const slowMult = 1 + pilot.slowBonus;

    return {
      maxHp,
      regen,
      armor,
      moveSpeed,
      damageMult,
      fireRateMult,
      areaMult,
      projSpeedMult,
      critChance,
      critDamage,
      pickupRange,
      dashCooldown,
      shardMult,
      slowMult,
    };
  }

  private refreshStats(healDeltaHp = false): void {
    const prevMax = this.state.player.maxHp;
    this.state.stats = this.computeStats(
      this.state.pilotId,
      this.state.metaLevels,
      this.state.passives,
      this.state.player.overdriveTimer,
    );
    this.state.player.maxHp = this.state.stats.maxHp;
    if (healDeltaHp && this.state.player.maxHp > prevMax) {
      this.state.player.hp += this.state.player.maxHp - prevMax;
    }
    this.state.player.hp = Math.min(this.state.player.hp, this.state.player.maxHp);
  }

  private allocId(): number {
    return this.state.nextEntityId++;
  }

  private pushEvent(event: SimEvent): void {
    if (this.state.isDemo) return;
    if (this.state.events.length < 64) {
      this.state.events.push(event);
    }
  }

  public drainEvents(): SimEvent[] {
    if (this.state.events.length === 0) return [];
    const copy = this.state.events.slice();
    this.state.events.length = 0;
    return copy;
  }

  public setPaused(paused: boolean): void {
    if (paused && this.state.mode === 'playing') {
      this.state.mode = 'paused';
    } else if (!paused && this.state.mode === 'paused') {
      this.state.mode = 'playing';
    }
  }

  public toggleAutoAim(): boolean {
    this.state.autoAim = !this.state.autoAim;
    return this.state.autoAim;
  }

  public setAutoAim(enabled: boolean): void {
    this.state.autoAim = enabled;
  }

  public continueEndless(): void {
    if (this.state.mode !== 'victory') return;
    this.state.endlessMode = true;
    this.state.mode = 'playing';
    this.state.nextBossTime = this.state.elapsed + BOSS_INTERVAL;
    this.showBanner('ENDLESS OVERDRIVE', 'Hostiles escalate beyond Tier 3', '#f59e0b', 2.8);
  }

  public showBanner(text: string, subtext: string | undefined, color: string, duration = 2.6): void {
    this.state.banner = { text, subtext, color, timer: duration, maxTimer: duration };
    this.pushEvent({ type: 'banner', text, subtext, color });
  }

  public getSummary(): RunSummary {
    const s = this.state;
    return {
      time: s.elapsed,
      level: s.player.level,
      kills: s.kills,
      elitesKilled: s.elitesKilled,
      bossesKilled: s.bossesKilled,
      damageDealt: Math.round(s.damageDealt),
      shardsEarned: Math.round(s.shardsEarned),
      score: Math.round(s.score),
      victory: s.victoryTriggered,
      endless: s.endlessMode,
      pilotId: s.pilotId,
      biomeId: s.biomeId,
      weapons: s.weapons.map((w) => ({
        id: w.id,
        level: w.level,
        evolved: w.evolved,
        damageDealt: Math.round(w.damageDealt),
      })),
    };
  }

  /** Fixed-timestep accumulator step for requestAnimationFrame loops. */
  public step(rawDt: number, input: InputState): void {
    const dt = clamp(rawDt, 0, MAX_ACCUMULATED_DT);
    this.state.accumulator += dt;
    while (this.state.accumulator >= FIXED_DT) {
      this.state.accumulator -= FIXED_DT;
      this.stepFixed(input);
    }
  }

  /** Deterministic single 1/60s simulation tick. */
  public stepFixed(input: InputState): void {
    const s = this.state;
    if (s.mode !== 'playing' && s.mode !== 'title') return;

    const effectiveInput = s.mode === 'title' ? this.computeDemoInput() : input;
    s.pointerX = effectiveInput.aimX;
    s.pointerY = effectiveInput.aimY;

    // Decay banner & screen shake even during hitstop
    if (s.banner) {
      s.banner.timer -= FIXED_DT;
      if (s.banner.timer <= 0) s.banner = null;
    }
    s.shake = Math.max(0, s.shake - FIXED_DT * 28);

    // Hitstop micro-freeze for crunchy boss/crit impacts
    if (s.hitstopTimer > 0) {
      s.hitstopTimer = Math.max(0, s.hitstopTimer - FIXED_DT);
      this.updateParticles(FIXED_DT * 0.35);
      this.updateDamageNumbers(FIXED_DT * 0.5);
      return;
    }

    s.elapsed += FIXED_DT;
    s.waveIndex = Math.floor(s.elapsed / 20);

    // Overdrive timer refresh
    if (s.player.overdriveTimer > 0) {
      s.player.overdriveTimer = Math.max(0, s.player.overdriveTimer - FIXED_DT);
      if (s.player.overdriveTimer === 0) {
        this.refreshStats(false);
      }
    }

    // Streak timer decay
    if (s.xpStreakTimer > 0) {
      s.xpStreakTimer -= FIXED_DT;
      if (s.xpStreakTimer <= 0) s.xpStreak = 0;
    }

    // Build spatial hash of current enemies for O(1) broadphase queries
    this.rebuildEnemyHash();

    // Update player
    this.updatePlayer(effectiveInput, FIXED_DT);

    // Update wave director & bosses
    this.updateWaveDirector(FIXED_DT);

    // Update weapons & ultimates
    this.updateUltEffects(FIXED_DT);
    this.updateWeapons(FIXED_DT);

    // Update enemies
    this.updateEnemies(FIXED_DT);

    // Update projectiles & hazards
    this.updateProjectiles(FIXED_DT);
    this.updateHazards(FIXED_DT);

    // Update pickups
    this.updatePickups(FIXED_DT);

    // Update transient FX
    this.updateBeamsAndArcs(FIXED_DT);
    this.updateDamageNumbers(FIXED_DT);
    this.updateParticles(FIXED_DT);

    // Prune orbit hit cooldown map periodically
    this.orbitCooldownPruneTimer += FIXED_DT;
    if (this.orbitCooldownPruneTimer >= 0.05) {
      const dec = this.orbitCooldownPruneTimer;
      this.orbitCooldownPruneTimer = 0;
      for (const [id, cd] of this.orbitCooldowns) {
        if (cd <= dec) this.orbitCooldowns.delete(id);
        else this.orbitCooldowns.set(id, cd - dec);
      }
    }

    // Smooth camera follow with velocity look-ahead
    const lookX = clamp(s.player.vx * 0.22, -70, 70);
    const lookY = clamp(s.player.vy * 0.22, -55, 55);
    const camLerp = 1 - Math.exp(-FIXED_DT * 8.5);
    s.cameraX += (s.player.x + lookX - s.cameraX) * camLerp;
    s.cameraY += (s.player.y + lookY - s.cameraY) * camLerp;

    // Check survival victory (5:00)
    if (!s.isDemo && !s.endlessMode && !s.victoryTriggered && s.elapsed >= SURVIVAL_GOAL) {
      s.victoryTriggered = true;
      s.shardsEarned += Math.round(60 * s.stats.shardMult);
      s.score += 2500;
      s.mode = 'victory';
      this.pushEvent({ type: 'victory' });
      return;
    }

    // Handle demo HP safety net so title battle never stops
    if (s.isDemo) {
      if (s.player.hp < s.player.maxHp * DEMO_MIN_HP_RATIO) {
        s.player.hp = s.player.maxHp * 0.85;
      }
      return;
    }

    // Handle Game Over
    if (s.player.hp <= 0) {
      s.player.hp = 0;
      s.mode = 'gameover';
      this.pushEvent({ type: 'gameover' });
      return;
    }

    // Handle queued level-up / chest modal
    if (s.pendingChestChoice) {
      s.pendingChestChoice = false;
      this.openUpgradeModal(true);
    } else if (s.pendingLevelUps > 0) {
      s.pendingLevelUps -= 1;
      this.openUpgradeModal(false);
    }
  }

  private rebuildEnemyHash(): void {
    this.enemyHash.clear();
    const enemies = this.state.enemies;
    for (let i = 0; i < enemies.length; i++) {
      this.enemyHash.insert(enemies[i] as EnemyEntity);
    }
  }

  public getEnemyCount(): number {
    return this.state.enemies.length;
  }

  public queryEnemiesNear(x: number, y: number, radius: number): EnemyEntity[] {
    this.rebuildEnemyHash();
    return this.enemyHash.queryRadius(x, y, radius, this.queryScratch).slice();
  }

  public triggerDash(moveX: number, moveY: number): boolean {
    const p = this.state.player;
    if (p.dashCooldownTimer > 0 || p.dashTimer > 0) return false;

    let dx = moveX;
    let dy = moveY;
    const len = Math.hypot(dx, dy);
    if (len > 0.05) {
      dx /= len;
      dy /= len;
    } else {
      dx = Math.cos(p.angle);
      dy = Math.sin(p.angle);
    }

    p.dashDirX = dx;
    p.dashDirY = dy;
    p.dashTimer = 0.19;
    p.dashCooldownTimer = this.state.stats.dashCooldown;
    p.invulnTimer = Math.max(p.invulnTimer, 0.27);
    this.pushEvent({ type: 'dash' });

    const pilot = PILOT_MAP[this.state.pilotId];
    this.spawnRingParticle(p.x, p.y, 18, pilot.accent, 0.26);
    for (let i = 0; i < 8; i++) {
      const spread = (this.rng.next() - 0.5) * 0.9;
      const a = Math.atan2(-dy, -dx) + spread;
      const sp = this.rng.range(90, 220);
      this.spawnParticle(p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, this.rng.range(3, 6), pilot.accentAlt, 0.3);
    }
    return true;
  }

  public triggerUltimate(): boolean {
    const s = this.state;
    const p = s.player;
    if (p.ultCooldownTimer > 0 || (s.mode !== 'playing' && s.mode !== 'title')) return false;

    const pilot = PILOT_MAP[s.pilotId];
    p.ultCooldownTimer = pilot.ultCooldown;
    p.ultType = pilot.id;
    s.shake = Math.max(s.shake, 9);
    s.hitstopTimer = Math.max(s.hitstopTimer, 0.035);
    this.pushEvent({ type: 'ult', pilot: pilot.id });
    if (!s.isDemo) {
      this.showBanner(pilot.ultName.toUpperCase(), undefined, pilot.accent, 1.5);
    }

    const dmgScale = s.stats.damageMult;

    switch (pilot.id) {
      case 'valkyrie': {
        // 18 homing plasma missiles fanning out
        for (let i = 0; i < 18; i++) {
          const ang = (i / 18) * TWO_PI + this.rng.range(-0.1, 0.1);
          const sp = this.rng.range(280, 420);
          const target = this.pickRandomEnemy();
          this.spawnProjectile({
            fromPlayer: true,
            kind: 'missile',
            x: p.x + Math.cos(ang) * 20,
            y: p.y + Math.sin(ang) * 20,
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp,
            radius: 7,
            damage: 58 * dmgScale,
            pierce: 1,
            life: 2.8,
            color: pilot.accent,
            targetId: target ? target.id : -1,
            isEvolved: true,
          });
        }
        break;
      }
      case 'aegis': {
        // 3s invulnerable dome destroying bullets and pushing enemies back
        p.aegisShieldActive = true;
        p.ultActiveTimer = 3.0;
        p.invulnTimer = Math.max(p.invulnTimer, 3.05);
        this.spawnHazard({
          kind: 'aegis_dome',
          fromPlayer: true,
          x: p.x,
          y: p.y,
          radius: 40,
          targetRadius: 210 * s.stats.areaMult,
          duration: 3.0,
          damage: 34 * dmgScale,
          color: pilot.accent,
          angle: 0,
          isEvolved: true,
        });
        break;
      }
      case 'volt': {
        // 3 rapid lightning storm surges + overdrive haste
        s.ultStormTicks = 3;
        s.ultStormTimer = 0;
        p.overdriveTimer = 3.2;
        this.refreshStats(false);
        break;
      }
      case 'solaris': {
        // Twin sweeping golden beams for 2.8s
        p.ultActiveTimer = 2.8;
        p.ultAngle = p.angle;
        break;
      }
      case 'cryo': {
        // Freeze every enemy on screen & shatter weak non-bosses
        this.spawnRingParticle(p.x, p.y, 460, '#67e8f9', 0.55);
        for (let i = s.enemies.length - 1; i >= 0; i--) {
          const e = s.enemies[i] as EnemyEntity;
          if (distSq(p.x, p.y, e.x, e.y) > 760 * 760) continue;
          e.stunTimer = Math.max(e.stunTimer, 3.5);
          e.slowTimer = Math.max(e.slowTimer, 5.5);
          e.slowFactor = Math.min(e.slowFactor, 0.35);
          const dmg = !e.isBoss && e.hp <= e.maxHp * 0.32 ? e.maxHp + 10 : 52 * dmgScale;
          this.damageEnemy(e, dmg, true, false, false);
        }
        break;
      }
      case 'nova': {
        // 8 colossal orbital mortars around the pilot
        const count = 8;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * TWO_PI + this.rng.range(-0.15, 0.15);
          const dist = this.rng.range(115, 290) * s.stats.areaMult;
          const tx = clamp(p.x + Math.cos(ang) * dist, -ARENA_RADIUS + 40, ARENA_RADIUS - 40);
          const ty = clamp(p.y + Math.sin(ang) * dist, -ARENA_RADIUS + 40, ARENA_RADIUS - 40);
          this.spawnHazard({
            kind: 'mortar_telegraph',
            fromPlayer: true,
            x: tx,
            y: ty,
            radius: 118 * s.stats.areaMult,
            targetRadius: 118 * s.stats.areaMult,
            duration: 0.45 + i * 0.08,
            damage: 115 * dmgScale,
            color: pilot.accent,
            angle: 0,
            isEvolved: true,
          });
        }
        break;
      }
    }
    return true;
  }

  private updatePlayer(input: InputState, dt: number): void {
    const s = this.state;
    const p = s.player;
    const pilot = PILOT_MAP[s.pilotId];

    // Passive HP regen
    if (s.stats.regen > 0 && p.hp > 0 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + s.stats.regen * dt);
    }

    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt * 5);
    p.dashCooldownTimer = Math.max(0, p.dashCooldownTimer - dt);
    p.ultCooldownTimer = Math.max(0, p.ultCooldownTimer - dt);

    // Handle dash / ult triggers
    if (input.dashPressed) {
      this.triggerDash(input.moveX, input.moveY);
    }
    if (input.ultPressed) {
      this.triggerUltimate();
    }

    // Movement
    let mx = clamp(input.moveX, -1, 1);
    let my = clamp(input.moveY, -1, 1);
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      const dashSpeed = s.stats.moveSpeed * 3.15;
      p.vx = p.dashDirX * dashSpeed;
      p.vy = p.dashDirY * dashSpeed;
      p.thrustIntensity = 1.5;
      // Leave crisp afterimages
      if (p.afterimages.length < 10) {
        p.afterimages.push({
          x: p.x,
          y: p.y,
          angle: p.angle,
          alpha: 0.55,
          color: pilot.accent,
        });
      }
    } else {
      const targetVx = mx * s.stats.moveSpeed;
      const targetVy = my * s.stats.moveSpeed;
      const accel = 1 - Math.exp(-dt * 15);
      p.vx += (targetVx - p.vx) * accel;
      p.vy += (targetVy - p.vy) * accel;
      p.thrustIntensity = clamp(Math.hypot(p.vx, p.vy) / s.stats.moveSpeed, 0, 1.15);
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Soft circular arena containment
    const maxDist = ARENA_RADIUS - p.radius - 10;
    const dist = Math.hypot(p.x, p.y);
    if (dist > maxDist && dist > 0.001) {
      const nx = p.x / dist;
      const ny = p.y / dist;
      p.x = nx * maxDist;
      p.y = ny * maxDist;
    }

    // Aim facing
    const aimAngle = this.resolveAimAngle(input);
    const diff = normalizeAngleDiff(aimAngle, p.angle);
    p.angle += diff * Math.min(1, dt * 16);

    // Update orbital angles
    const orbitSpeed = this.hasWeapon('tempest_ring') ? 4.3 : 3.0;
    p.orbitAngle += dt * orbitSpeed * Math.min(1.5, 0.9 + s.stats.projSpeedMult * 0.25);
    p.droneAngle += dt * 1.45;

    // Fade afterimages
    for (let i = p.afterimages.length - 1; i >= 0; i--) {
      const img = p.afterimages[i] as { alpha: number };
      img.alpha -= dt * 2.8;
      if (img.alpha <= 0) p.afterimages.splice(i, 1);
    }
  }

  private resolveAimAngle(input: InputState): number {
    const p = this.state.player;
    if (!this.state.autoAim && !this.state.isDemo) {
      const dx = input.aimX - p.x;
      const dy = input.aimY - p.y;
      if (dx * dx + dy * dy > 25) return Math.atan2(dy, dx);
    }
    const target = this.enemyHash.queryNearest(p.x, p.y, 760);
    if (target) return Math.atan2(target.y - p.y, target.x - p.x);
    if (Math.hypot(p.vx, p.vy) > 15) return Math.atan2(p.vy, p.vx);
    return p.angle;
  }

  private updateUltEffects(dt: number): void {
    const s = this.state;
    const p = s.player;

    if (p.ultActiveTimer > 0) {
      p.ultActiveTimer = Math.max(0, p.ultActiveTimer - dt);
      if (p.ultType === 'solaris') {
        p.ultAngle += dt * 3.1;
        const beamLen = 540 * s.stats.areaMult;
        for (let b = 0; b < 2; b++) {
          const ang = p.ultAngle + b * Math.PI;
          const x2 = p.x + Math.cos(ang) * beamLen;
          const y2 = p.y + Math.sin(ang) * beamLen;
          s.beams.push({
            x1: p.x,
            y1: p.y,
            x2,
            y2,
            width: 18,
            color: b === 0 ? '#fbbf24' : '#fb7185',
            timer: 0.04,
            maxTimer: 0.04,
          });
          for (let i = s.enemies.length - 1; i >= 0; i--) {
            const e = s.enemies[i] as EnemyEntity;
            if (pointToSegmentDistSq(e.x, e.y, p.x, p.y, x2, y2) <= (e.radius + 18) ** 2) {
              this.damageEnemy(e, 145 * s.stats.damageMult * dt, false, true, false);
            }
          }
        }
      }
      if (p.ultActiveTimer === 0) {
        p.aegisShieldActive = false;
        p.ultType = null;
      }
    }

    if (s.ultStormTicks > 0) {
      s.ultStormTimer -= dt;
      if (s.ultStormTimer <= 0) {
        s.ultStormTicks -= 1;
        s.ultStormTimer = 0.25;
        this.fireLightningChain(
          p.x,
          p.y,
          12,
          560,
          75 * s.stats.damageMult,
          '#c4b5fd',
          0.55,
          undefined,
        );
        this.pushEvent({ type: 'zap' });
      }
    }
  }

  private updateWeapons(dt: number): void {
    const s = this.state;
    const p = s.player;

    for (let i = 0; i < s.weapons.length; i++) {
      const w = s.weapons[i] as OwnedWeapon;

      if (w.id === 'orbit_blades' || w.id === 'tempest_ring') {
        this.updateOrbitWeapon(w);
        continue;
      }

      if (w.id === 'cryo_drones') {
        this.updateCryoDrones(w, dt);
        continue;
      }

      w.cooldownTimer -= dt;
      if (w.cooldownTimer > 0) continue;

      const rate = s.stats.fireRateMult;
      switch (w.id) {
        case 'pulse_repeater':
        case 'hyperion_gatling': {
          const fired = this.firePulseWeapon(w);
          const baseCd = w.evolved ? 0.14 : Math.max(0.2, 0.36 - (w.level - 1) * 0.032);
          w.cooldownTimer = fired ? baseCd / rate : 0.06;
          break;
        }
        case 'arc_coil':
        case 'mjolnir_relay': {
          const fired = this.fireArcWeapon(w);
          const baseCd = w.evolved ? 0.86 : Math.max(0.95, 1.38 - (w.level - 1) * 0.09);
          w.cooldownTimer = fired ? baseCd / rate : 0.12;
          break;
        }
        case 'nova_mortar':
        case 'supernova_barrage': {
          const fired = this.fireMortarWeapon(w);
          const baseCd = w.evolved ? 1.55 : Math.max(1.5, 2.25 - (w.level - 1) * 0.16);
          w.cooldownTimer = fired ? baseCd / rate : 0.15;
          break;
        }
        case 'rail_lance': {
          const fired = this.fireRailLance(w);
          const baseCd = Math.max(1.3, 2.2 - (w.level - 1) * 0.18);
          w.cooldownTimer = fired ? baseCd / rate : 0.15;
          break;
        }
        case 'gravity_well': {
          this.fireGravityWell(w);
          const baseCd = Math.max(2.9, 4.4 - (w.level - 1) * 0.3);
          w.cooldownTimer = baseCd / rate;
          break;
        }
        case 'boomerang_chakram': {
          this.fireChakram(w);
          const baseCd = Math.max(1.05, 1.75 - (w.level - 1) * 0.13);
          w.cooldownTimer = baseCd / rate;
          break;
        }
      }
      void p;
    }
  }

  private getOrbitBladeParams(w: OwnedWeapon): {
    count: number;
    orbitRadius: number;
    bladeRadius: number;
    damage: number;
  } {
    const s = this.state;
    const isEvo = w.id === 'tempest_ring';
    const count = isEvo ? 6 : 1 + w.level; // Lv1: 2, Lv5: 6
    const orbitRadius = (isEvo ? 116 : 92 + (w.level - 1) * 6) * s.stats.areaMult;
    const bladeRadius = (isEvo ? 23 : 16 + w.level * 1.1) * Math.min(1.45, s.stats.areaMult);
    const damage = (isEvo ? 48 : 18 + (w.level - 1) * 6.5) * s.stats.damageMult;
    return { count, orbitRadius, bladeRadius, damage };
  }

  private updateOrbitWeapon(w: OwnedWeapon): void {
    const s = this.state;
    const p = s.player;
    const isEvo = w.id === 'tempest_ring';
    const { count, orbitRadius, bladeRadius, damage } = this.getOrbitBladeParams(w);

    for (let i = 0; i < count; i++) {
      const ang = p.orbitAngle + (i / count) * TWO_PI;
      const bx = p.x + Math.cos(ang) * orbitRadius;
      const by = p.y + Math.sin(ang) * orbitRadius;

      // Tempest Ring shreds enemy projectiles!
      if (isEvo) {
        for (let j = s.projectiles.length - 1; j >= 0; j--) {
          const pr = s.projectiles[j] as ProjectileEntity;
          if (pr.fromPlayer) continue;
          if (distSq(bx, by, pr.x, pr.y) <= (bladeRadius + pr.radius + 4) ** 2) {
            this.spawnParticle(pr.x, pr.y, 0, 0, 6, '#fbbf24', 0.18);
            s.projectiles.splice(j, 1);
          }
        }
      }

      const hits = this.enemyHash.queryRadius(bx, by, bladeRadius, this.queryScratch);
      for (let h = 0; h < hits.length; h++) {
        const e = hits[h] as EnemyEntity;
        if (this.orbitCooldowns.has(e.id)) continue;
        this.orbitCooldowns.set(e.id, isEvo ? 0.22 : ORBIT_HIT_COOLDOWN_SEC);
        const applied = this.damageEnemy(e, damage, false, true, true);
        w.damageDealt += applied;
      }
    }
  }

  private firePulseWeapon(w: OwnedWeapon): boolean {
    const s = this.state;
    const p = s.player;
    const isEvo = w.id === 'hyperion_gatling';
    const angle = this.resolveAimAngle({
      moveX: 0,
      moveY: 0,
      aimX: s.pointerX,
      aimY: s.pointerY,
      dashPressed: false,
      ultPressed: false,
    });

    const boltCount = isEvo ? 3 : w.level >= 5 ? 3 : w.level >= 3 ? 2 : 1;
    const spreadStep = isEvo ? 0.11 : 0.12;
    const speed = (isEvo ? 760 : 620) * s.stats.projSpeedMult;
    const dmg = (isEvo ? 30 : 16 + (w.level - 1) * 5.5) * s.stats.damageMult;
    const pierce = isEvo ? 3 : w.level >= 4 ? 1 : 0;

    for (let i = 0; i < boltCount; i++) {
      const offset = (i - (boltCount - 1) / 2) * spreadStep;
      const a = angle + offset;
      this.spawnProjectile({
        fromPlayer: true,
        kind: isEvo ? 'hyperion' : 'bolt',
        x: p.x + Math.cos(a) * 18,
        y: p.y + Math.sin(a) * 18,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: isEvo ? 7 : 5.5,
        damage: dmg,
        pierce,
        life: 1.25,
        color: isEvo ? '#7dd3fc' : '#38bdf8',
        isEvolved: isEvo,
        weaponId: w.id,
      });
    }
    this.pushEvent({ type: 'shoot', weapon: w.id });
    return true;
  }

  private fireArcWeapon(w: OwnedWeapon): boolean {
    const s = this.state;
    const p = s.player;
    const isEvo = w.id === 'mjolnir_relay';
    const forks = isEvo ? 2 : 1;
    const chains = isEvo ? 7 : 2 + w.level;
    const range = (isEvo ? 390 : 280 + w.level * 22) * Math.min(1.4, s.stats.areaMult);
    const dmg = (isEvo ? 58 : 22 + (w.level - 1) * 8.5) * s.stats.damageMult;
    const stun = isEvo ? 0.55 : 0.08;

    let any = false;
    const usedStartIds = new Set<number>();
    for (let f = 0; f < forks; f++) {
      const first = this.enemyHash.queryNearest(p.x, p.y, range, (e) => !usedStartIds.has(e.id));
      if (!first) break;
      usedStartIds.add(first.id);
      any = true;
      const dealt = this.fireLightningChain(
        p.x,
        p.y,
        chains,
        range * 0.78,
        dmg,
        isEvo ? '#c4b5fd' : '#a78bfa',
        stun,
        w.id,
        first,
      );
      w.damageDealt += dealt;
    }
    if (any) this.pushEvent({ type: 'zap' });
    return any;
  }

  private fireLightningChain(
    startX: number,
    startY: number,
    maxJumps: number,
    jumpRange: number,
    damage: number,
    color: string,
    stunSec: number,
    weaponId?: AnyWeaponId,
    forcedFirst?: EnemyEntity,
  ): number {
    const s = this.state;
    const hitSet = new Set<number>();
    const points: Vec2[] = [{ x: startX, y: startY }];
    let cx = startX;
    let cy = startY;
    let totalDealt = 0;

    for (let j = 0; j < maxJumps; j++) {
      let target: EnemyEntity | null = null;
      if (j === 0 && forcedFirst && forcedFirst.hp > 0) {
        target = forcedFirst;
      } else {
        target = this.enemyHash.queryNearest(cx, cy, jumpRange, (e) => !hitSet.has(e.id) && e.hp > 0);
      }
      if (!target) break;
      hitSet.add(target.id);
      points.push({ x: target.x, y: target.y });
      if (stunSec > 0) {
        target.stunTimer = Math.max(target.stunTimer, target.isBoss ? stunSec * 0.35 : stunSec);
      }
      const mult = Math.pow(0.92, j);
      totalDealt += this.damageEnemy(target, damage * mult, false, true, false);
      cx = target.x;
      cy = target.y;
    }

    if (points.length >= 2) {
      // Subdivide each segment with slight jagged jitter for crisp electric arcs
      const jagged: Vec2[] = [points[0] as Vec2];
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i] as Vec2;
        const b = points[i + 1] as Vec2;
        const mx = (a.x + b.x) * 0.5 + this.rng.range(-12, 12);
        const my = (a.y + b.y) * 0.5 + this.rng.range(-12, 12);
        jagged.push({ x: mx, y: my });
        jagged.push(b);
      }
      s.lightningArcs.push({
        points: jagged,
        color,
        width: stunSec >= 0.4 ? 4.2 : 2.8,
        timer: 0.22,
        maxTimer: 0.22,
      });
    }
    void weaponId;
    return totalDealt;
  }

  private fireMortarWeapon(w: OwnedWeapon): boolean {
    const s = this.state;
    const p = s.player;
    const isEvo = w.id === 'supernova_barrage';
    const shells = isEvo ? 3 : w.level >= 4 ? 2 : 1;
    const blastRadius = (isEvo ? 114 : 78 + (w.level - 1) * 11) * s.stats.areaMult;
    const dmg = (isEvo ? 92 : 44 + (w.level - 1) * 14) * s.stats.damageMult;

    for (let i = 0; i < shells; i++) {
      let tx: number;
      let ty: number;
      const target = this.pickDenseEnemy(p.x, p.y, 490);
      if (target) {
        const spread = shells > 1 ? 52 : 18;
        tx = target.x + this.rng.range(-spread, spread);
        ty = target.y + this.rng.range(-spread, spread);
      } else {
        const ang = this.rng.range(0, TWO_PI);
        const dist = this.rng.range(120, 260);
        tx = p.x + Math.cos(ang) * dist;
        ty = p.y + Math.sin(ang) * dist;
      }
      tx = clamp(tx, -ARENA_RADIUS + 40, ARENA_RADIUS - 40);
      ty = clamp(ty, -ARENA_RADIUS + 40, ARENA_RADIUS - 40);

      this.spawnHazard({
        kind: 'mortar_telegraph',
        fromPlayer: true,
        x: tx,
        y: ty,
        radius: blastRadius,
        targetRadius: blastRadius,
        duration: 0.56 + i * 0.08,
        damage: dmg,
        color: isEvo ? '#fdba74' : '#fb923c',
        angle: 0,
        isEvolved: isEvo,
        weaponId: w.id,
      });
    }
    this.pushEvent({ type: 'shoot', weapon: w.id });
    return true;
  }

  private fireRailLance(w: OwnedWeapon): boolean {
    const s = this.state;
    const p = s.player;
    const beams = w.level >= 4 ? 2 : 1;
    const dmg = (54 + (w.level - 1) * 21) * s.stats.damageMult;
    const width = 10 + w.level * 2;
    const beamLen = 780;

    // Pick strongest enemy within range (prefers boss/elite!)
    let strongest: EnemyEntity | null = null;
    let bestScore = -1;
    for (let i = 0; i < s.enemies.length; i++) {
      const e = s.enemies[i] as EnemyEntity;
      const dSq = distSq(p.x, p.y, e.x, e.y);
      if (dSq > beamLen * beamLen) continue;
      const weight = e.hp * (e.isBoss ? 3 : e.isElite ? 2 : 1);
      if (weight > bestScore) {
        bestScore = weight;
        strongest = e;
      }
    }
    if (!strongest) return false;

    const baseAng = Math.atan2(strongest.y - p.y, strongest.x - p.x);
    for (let b = 0; b < beams; b++) {
      const ang = baseAng + (beams === 2 ? (b === 0 ? -0.09 : 0.09) : 0);
      const x2 = p.x + Math.cos(ang) * beamLen;
      const y2 = p.y + Math.sin(ang) * beamLen;
      s.beams.push({
        x1: p.x + Math.cos(ang) * 14,
        y1: p.y + Math.sin(ang) * 14,
        x2,
        y2,
        width,
        color: '#fb7185',
        timer: 0.24,
        maxTimer: 0.24,
      });

      for (let i = s.enemies.length - 1; i >= 0; i--) {
        const e = s.enemies[i] as EnemyEntity;
        if (pointToSegmentDistSq(e.x, e.y, p.x, p.y, x2, y2) <= (e.radius + width * 0.6) ** 2) {
          w.damageDealt += this.damageEnemy(e, dmg, false, true, false);
        }
      }
    }
    s.shake = Math.max(s.shake, 3.2);
    this.pushEvent({ type: 'shoot', weapon: w.id });
    return true;
  }

  private updateCryoDrones(w: OwnedWeapon, dt: number): void {
    const s = this.state;
    const p = s.player;
    p.droneCooldown -= dt;
    if (p.droneCooldown > 0) return;

    const count = 1 + Math.ceil(w.level * 0.65); // Lv1:2, Lv2:3, Lv3:3, Lv4:4, Lv5:5
    const orbitR = 58 * Math.min(1.3, s.stats.areaMult);
    const dmg = (13 + (w.level - 1) * 5) * s.stats.damageMult;
    const slowAmt = clamp(1 - (0.28 + w.level * 0.05) * s.stats.slowMult, 0.3, 0.8);
    const speed = 520 * s.stats.projSpeedMult;

    let firedAny = false;
    for (let i = 0; i < count; i++) {
      const ang = p.droneAngle + (i / count) * TWO_PI;
      const dx = p.x + Math.cos(ang) * orbitR;
      const dy = p.y + Math.sin(ang) * orbitR;
      const target = this.enemyHash.queryNearest(dx, dy, 420);
      if (!target) continue;
      firedAny = true;
      const a = Math.atan2(target.y - dy, target.x - dx);
      this.spawnProjectile({
        fromPlayer: true,
        kind: 'ice',
        x: dx,
        y: dy,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: 5,
        damage: dmg,
        pierce: 0,
        life: 1.1,
        color: '#2dd4bf',
        slowAmount: slowAmt,
        weaponId: w.id,
      });
    }
    p.droneCooldown = firedAny
      ? Math.max(0.38, 0.72 - (w.level - 1) * 0.05) / s.stats.fireRateMult
      : 0.14;
    if (firedAny) this.pushEvent({ type: 'shoot', weapon: w.id });
  }

  private fireGravityWell(w: OwnedWeapon): void {
    const s = this.state;
    const p = s.player;
    const target = this.pickDenseEnemy(p.x, p.y, 430);
    const tx = target ? target.x : p.x + Math.cos(p.angle) * 180;
    const ty = target ? target.y : p.y + Math.sin(p.angle) * 180;
    const radius = (112 + (w.level - 1) * 18) * s.stats.areaMult;
    const dmg = (12 + (w.level - 1) * 5.2) * s.stats.damageMult;

    this.spawnHazard({
      kind: 'gravity_well',
      fromPlayer: true,
      x: clamp(tx, -ARENA_RADIUS + 40, ARENA_RADIUS - 40),
      y: clamp(ty, -ARENA_RADIUS + 40, ARENA_RADIUS - 40),
      radius,
      targetRadius: radius,
      duration: 2.6 + (w.level - 1) * 0.25,
      damage: dmg,
      color: '#c084fc',
      angle: 0,
      isEvolved: false,
      weaponId: w.id,
    });
    this.pushEvent({ type: 'shoot', weapon: w.id });
  }

  private fireChakram(w: OwnedWeapon): void {
    const s = this.state;
    const p = s.player;
    const count = w.level >= 5 ? 3 : w.level >= 3 ? 2 : 1;
    const baseAng = this.resolveAimAngle({
      moveX: 0,
      moveY: 0,
      aimX: s.pointerX,
      aimY: s.pointerY,
      dashPressed: false,
      ultPressed: false,
    });
    const speed = 510 * s.stats.projSpeedMult;
    const returnDist = (290 + w.level * 28) * Math.min(1.4, s.stats.areaMult);
    const dmg = (24 + (w.level - 1) * 8) * s.stats.damageMult;

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * 0.38;
      const a = baseAng + offset;
      this.spawnProjectile({
        fromPlayer: true,
        kind: 'chakram',
        x: p.x + Math.cos(a) * 18,
        y: p.y + Math.sin(a) * 18,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: 11,
        damage: dmg,
        pierce: 99,
        life: 3.0,
        color: '#4ade80',
        returnDist,
        weaponId: w.id,
      });
    }
    this.pushEvent({ type: 'shoot', weapon: w.id });
  }

  private pickDenseEnemy(ox: number, oy: number, range: number): EnemyEntity | null {
    const candidates = this.enemyHash.queryRadius(ox, oy, range, this.queryScratch);
    if (candidates.length === 0) return null;
    // Sample up to 6 candidates deterministically for cluster center
    const step = Math.max(1, Math.floor(candidates.length / 6));
    let best: EnemyEntity | null = candidates[0] as EnemyEntity;
    let bestNeighbors = -1;
    for (let i = 0; i < candidates.length; i += step) {
      const e = candidates[i] as EnemyEntity;
      let count = 0;
      for (let j = 0; j < candidates.length; j += step) {
        const o = candidates[j] as EnemyEntity;
        if (distSq(e.x, e.y, o.x, o.y) < 120 * 120) count++;
      }
      if (count > bestNeighbors) {
        bestNeighbors = count;
        best = e;
      }
    }
    return best;
  }

  private pickRandomEnemy(): EnemyEntity | null {
    const enemies = this.state.enemies;
    if (enemies.length === 0) return null;
    return enemies[this.rng.int(0, enemies.length - 1)] as EnemyEntity;
  }

  private updateWaveDirector(dt: number): void {
    const s = this.state;
    const p = s.player;

    // Boss wave spawns at 1:30, 3:00, 4:30, then every 90s in endless
    if (!s.isDemo && s.elapsed >= s.nextBossTime) {
      const bossDef = BOSSES[s.bossesSpawned % BOSSES.length]!;
      const tier = s.bossesSpawned;
      s.bossesSpawned += 1;
      s.nextBossTime += BOSS_INTERVAL;
      this.spawnBoss(bossDef.id, tier);
    }

    // Mini-boss elite every ~42s
    if (!s.isDemo && s.elapsed >= s.nextEliteTime) {
      s.nextEliteTime += 42 + Math.min(18, s.waveIndex * 1.2);
      const elitePool: EnemyId[] = ['hex_brute', 'shieldbearer', 'charger_ram', 'splitter_cube'];
      const kind = this.rng.pick(elitePool);
      const ang = this.rng.range(0, TWO_PI);
      const dist = 500;
      this.spawnEnemy(
        kind,
        clamp(p.x + Math.cos(ang) * dist, -ARENA_RADIUS + 60, ARENA_RADIUS - 60),
        clamp(p.y + Math.sin(ang) * dist, -ARENA_RADIUS + 60, ARENA_RADIUS - 60),
        true,
        false,
      );
      this.showBanner('ELITE DETECTED', 'Defeat it for a Supply Chest', '#f59e0b', 2.0);
    }

    s.spawnTimer -= dt;
    if (s.spawnTimer > 0) return;

    const maxAllowed = s.isDemo ? 38 : Math.min(MAX_ENEMIES, 28 + Math.floor(s.elapsed * 0.65));
    if (s.enemies.length >= maxAllowed) {
      s.spawnTimer = 0.5;
      return;
    }

    const intensity = 1 + s.elapsed / 95;
    const packSize = s.isDemo ? 3 : Math.min(12, Math.floor(2 + intensity * 1.65));
    const available = ENEMIES.filter((e) => s.isDemo || s.elapsed >= e.minTime);

    const clusterAng = this.rng.range(0, TWO_PI);
    const ringFormation = !s.isDemo && s.elapsed > 35 && this.rng.chance(0.22);

    for (let i = 0; i < packSize; i++) {
      if (s.enemies.length >= maxAllowed) break;
      const def = this.rng.pick(available);
      const ang = ringFormation
        ? (i / packSize) * TWO_PI + clusterAng
        : clusterAng + this.rng.range(-0.48, 0.48);
      const dist = this.rng.range(430, 560);
      const sx = clamp(p.x + Math.cos(ang) * dist, -ARENA_RADIUS + 40, ARENA_RADIUS - 40);
      const sy = clamp(p.y + Math.sin(ang) * dist, -ARENA_RADIUS + 40, ARENA_RADIUS - 40);
      this.spawnEnemy(def.id, sx, sy, false, false);
    }

    s.spawnTimer = s.isDemo
      ? 1.15
      : Math.max(0.45, 1.55 - s.elapsed * 0.0042);
  }

  public spawnEnemy(
    kind: EnemyId,
    x: number,
    y: number,
    isElite: boolean,
    isMini: boolean,
  ): EnemyEntity {
    const def = ENEMY_MAP[kind];
    const s = this.state;
    const scaleTime = 1 + s.elapsed * 0.0085 + Math.pow(s.elapsed / 180, 1.6) * 0.55;
    const hpMult = (isElite ? 4.8 : isMini ? 0.52 : 1) * scaleTime;
    const speedMult = isMini ? 1.25 : isElite ? 1.05 : 1 + Math.min(0.32, s.elapsed * 0.0008);
    const dmgMult = (isElite ? 1.5 : isMini ? 0.75 : 1) * (1 + s.elapsed * 0.0018);

    const enemy: EnemyEntity = {
      id: this.allocId(),
      kind,
      isBoss: false,
      isElite,
      isMini,
      bossIndex: -1,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      radius: isElite ? def.radius * 1.48 : isMini ? def.radius * 0.68 : def.radius,
      hp: Math.round(def.hp * hpMult),
      maxHp: Math.round(def.hp * hpMult),
      speed: def.speed * speedMult,
      damage: Math.round(def.damage * dmgMult),
      xp: isElite ? def.xp * 6 : isMini ? 1 : def.xp,
      score: isElite ? def.score * 6 : isMini ? Math.round(def.score * 0.5) : def.score,
      hitFlash: 0,
      slowTimer: 0,
      slowFactor: 1,
      stunTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      aiState: 0,
      aiTimer: 0,
      aiCooldown: this.rng.range(1.2, 2.8),
      aimAngle: 0,
      targetX: 0,
      targetY: 0,
      phase: 1,
      spokeAngle: 0,
      shieldDir: 0,
      hasShield: kind === 'shieldbearer',
      pulse: this.rng.range(0, TWO_PI),
    };
    s.enemies.push(enemy);
    return enemy;
  }

  public spawnBoss(bossId: BossId, tier: number): EnemyEntity {
    const def = BOSS_MAP[bossId];
    const s = this.state;
    const p = s.player;
    const ang = this.rng.range(0, TWO_PI);
    const x = clamp(p.x + Math.cos(ang) * 440, -ARENA_RADIUS + 100, ARENA_RADIUS - 100);
    const y = clamp(p.y + Math.sin(ang) * 440, -ARENA_RADIUS + 100, ARENA_RADIUS - 100);
    const hpScale = 1 + tier * 0.55;

    const boss: EnemyEntity = {
      id: this.allocId(),
      kind: bossId,
      isBoss: true,
      isElite: false,
      isMini: false,
      bossIndex: tier,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      radius: def.radius,
      hp: Math.round(def.baseHp * hpScale),
      maxHp: Math.round(def.baseHp * hpScale),
      speed: def.speed,
      damage: Math.round(def.damage * (1 + tier * 0.2)),
      xp: 65,
      score: Math.round(def.score * (1 + tier * 0.5)),
      hitFlash: 0,
      slowTimer: 0,
      slowFactor: 1,
      stunTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      aiState: 0,
      aiTimer: 0,
      aiCooldown: 2.2,
      aimAngle: 0,
      targetX: 0,
      targetY: 0,
      phase: 1,
      spokeAngle: 0,
      shieldDir: 0,
      hasShield: false,
      pulse: 0,
    };
    s.enemies.push(boss);
    s.shake = Math.max(s.shake, 11);
    this.pushEvent({ type: 'boss_spawn', name: def.name });
    this.showBanner(`BOSS INCOMING: ${def.name}`, def.title, def.accent, 3.0);
    return boss;
  }

  private updateEnemies(dt: number): void {
    const s = this.state;
    const p = s.player;

    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i] as EnemyEntity;
      e.pulse += dt * 4;
      e.hitFlash = Math.max(0, e.hitFlash - dt * 6);
      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) e.slowFactor = 1;
      }
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        this.damageEnemy(e, e.burnDps * dt, false, true, false);
        if (e.hp <= 0) continue;
      }

      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.vx *= 0.85;
        e.vy *= 0.85;
        continue;
      }

      const speedMult = e.slowFactor;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;

      if (e.isBoss) {
        this.updateBossAI(e, nx, ny, dist, dt, speedMult);
      } else {
        this.updateNormalEnemyAI(e, nx, ny, dist, dt, speedMult);
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;

      // Soft separation between nearby enemies using spatial hash
      if (!e.isBoss) {
        const neighbors = this.enemyHash.queryRadius(e.x, e.y, e.radius * 1.1, this.queryScratch);
        let sepX = 0;
        let sepY = 0;
        let checked = 0;
        for (let j = 0; j < neighbors.length && checked < 6; j++) {
          const o = neighbors[j] as EnemyEntity;
          if (o.id === e.id) continue;
          const sx = e.x - o.x;
          const sy = e.y - o.y;
          const dSq = sx * sx + sy * sy;
          const minD = e.radius + o.radius;
          if (dSq > 0.01 && dSq < minD * minD) {
            const d = Math.sqrt(dSq);
            const push = (minD - d) / minD;
            sepX += (sx / d) * push;
            sepY += (sy / d) * push;
            checked++;
          }
        }
        e.x += sepX * 65 * dt;
        e.y += sepY * 65 * dt;
      }

      // Soft arena clamp
      const ed = Math.hypot(e.x, e.y);
      const maxEd = ARENA_RADIUS + 200;
      if (ed > maxEd) {
        e.x = (e.x / ed) * maxEd;
        e.y = (e.y / ed) * maxEd;
      }

      // Contact damage to player
      const touchR = e.radius + p.radius - 3;
      if (distSq(e.x, e.y, p.x, p.y) <= touchR * touchR) {
        this.damagePlayer(e.damage);
      }
    }
  }

  private updateNormalEnemyAI(
    e: EnemyEntity,
    nx: number,
    ny: number,
    dist: number,
    dt: number,
    speedMult: number,
  ): void {
    const sp = e.speed * speedMult;

    switch (e.kind) {
      case 'dart_wasp': {
        e.aiCooldown -= dt;
        if (e.aiState === 0) {
          e.angle = Math.atan2(ny, nx);
          e.vx = nx * sp;
          e.vy = ny * sp;
          if (dist < 330 && e.aiCooldown <= 0) {
            e.aiState = 1; // telegraph
            e.aiTimer = 0.55;
            e.aimAngle = Math.atan2(ny, nx);
            e.vx = 0;
            e.vy = 0;
          }
        } else if (e.aiState === 1) {
          e.aiTimer -= dt;
          e.angle = e.aimAngle;
          if (e.aiTimer <= 0) {
            e.aiState = 2; // dash
            e.aiTimer = 0.34;
          }
        } else {
          e.aiTimer -= dt;
          e.vx = Math.cos(e.aimAngle) * sp * 3.8;
          e.vy = Math.sin(e.aimAngle) * sp * 3.8;
          if (e.aiTimer <= 0) {
            e.aiState = 0;
            e.aiCooldown = 2.6;
          }
        }
        break;
      }
      case 'spire_turret': {
        e.aiCooldown -= dt;
        e.angle = Math.atan2(ny, nx);
        if (e.aiState === 0) {
          if (dist > 340) {
            e.vx = nx * sp;
            e.vy = ny * sp;
          } else if (dist < 220) {
            e.vx = -nx * sp * 0.6;
            e.vy = -ny * sp * 0.6;
          } else {
            e.vx *= 0.85;
            e.vy *= 0.85;
          }
          if (dist < 480 && e.aiCooldown <= 0) {
            e.aiState = 1;
            e.aiTimer = 0.6;
            e.aimAngle = Math.atan2(ny, nx);
            e.vx = 0;
            e.vy = 0;
          }
        } else {
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            e.aiState = 0;
            e.aiCooldown = 2.8;
            this.spawnProjectile({
              fromPlayer: false,
              kind: 'enemy_orb',
              x: e.x + Math.cos(e.aimAngle) * (e.radius + 4),
              y: e.y + Math.sin(e.aimAngle) * (e.radius + 4),
              vx: Math.cos(e.aimAngle) * 235,
              vy: Math.sin(e.aimAngle) * 235,
              radius: 7,
              damage: Math.max(8, e.damage),
              pierce: 0,
              life: 3.2,
              color: '#f472b6',
            });
          }
        }
        break;
      }
      case 'charger_ram': {
        e.aiCooldown -= dt;
        if (e.aiState === 0) {
          e.angle = Math.atan2(ny, nx);
          e.vx = nx * sp;
          e.vy = ny * sp;
          if (dist < 380 && e.aiCooldown <= 0) {
            e.aiState = 1; // lane lock telegraph
            e.aiTimer = 0.8;
            e.aimAngle = Math.atan2(ny, nx);
            e.vx = 0;
            e.vy = 0;
          }
        } else if (e.aiState === 1) {
          e.aiTimer -= dt;
          e.angle = e.aimAngle;
          if (e.aiTimer <= 0) {
            e.aiState = 2; // blazing charge
            e.aiTimer = 0.52;
          }
        } else {
          e.aiTimer -= dt;
          e.vx = Math.cos(e.aimAngle) * 470 * speedMult;
          e.vy = Math.sin(e.aimAngle) * 470 * speedMult;
          if (e.aiTimer <= 0) {
            e.aiState = 0;
            e.aiCooldown = 3.2;
          }
        }
        break;
      }
      case 'shieldbearer': {
        const targetAng = Math.atan2(ny, nx);
        e.shieldDir += normalizeAngleDiff(targetAng, e.shieldDir) * Math.min(1, dt * 3.0);
        e.angle = e.shieldDir;
        e.vx = nx * sp;
        e.vy = ny * sp;
        break;
      }
      default: {
        // Gentle sinusoidal weave on skitters for organic swarm motion
        const weave = e.kind === 'skitter_drone' ? Math.sin(e.pulse) * 0.28 : 0;
        const moveAng = Math.atan2(ny, nx) + weave;
        e.angle = moveAng;
        e.vx = Math.cos(moveAng) * sp;
        e.vy = Math.sin(moveAng) * sp;
        break;
      }
    }
  }

  private updateBossAI(
    b: EnemyEntity,
    nx: number,
    ny: number,
    dist: number,
    dt: number,
    speedMult: number,
  ): void {
    const s = this.state;
    const p = s.player;
    const hpRatio = b.hp / b.maxHp;
    if (hpRatio < 0.55 && b.phase === 1) {
      b.phase = 2;
      s.shake = Math.max(s.shake, 8);
      this.spawnRingParticle(b.x, b.y, b.radius * 3.5, '#fbbf24', 0.45);
      this.showBanner(`${BOSS_MAP[b.kind as BossId].name}`, 'PHASE II — ENRAGED', '#ef4444', 1.8);
    }

    const sp = b.speed * speedMult * (b.phase === 2 ? 1.22 : 1);
    if (dist > 200) {
      b.vx = nx * sp;
      b.vy = ny * sp;
    } else {
      // Strafe menacingly around pilot
      b.vx = -ny * sp * 0.65;
      b.vy = nx * sp * 0.65;
    }
    b.angle += dt * (b.phase === 2 ? 1.5 : 0.9);
    b.aiCooldown -= dt;

    switch (b.kind) {
      case 'iron_warden': {
        // Rotating laser spokes!
        const spokes = b.phase === 2 ? 6 : 4;
        const spinRate = (b.phase === 2 ? 0.62 : 0.42) * dt;
        b.spokeAngle += spinRate;
        const spokeLen = 300;
        for (let k = 0; k < spokes; k++) {
          const ang = b.spokeAngle + (k / spokes) * TWO_PI;
          const x2 = b.x + Math.cos(ang) * spokeLen;
          const y2 = b.y + Math.sin(ang) * spokeLen;
          if (pointToSegmentDistSq(p.x, p.y, b.x, b.y, x2, y2) <= (p.radius + 7) ** 2) {
            this.damagePlayer(b.damage * 0.85);
          }
        }
        // Periodic minion summon + ring salvo
        if (b.aiCooldown <= 0) {
          b.aiCooldown = b.phase === 2 ? 3.2 : 4.2;
          for (let m = 0; m < 3; m++) {
            const a = this.rng.range(0, TWO_PI);
            this.spawnEnemy('skitter_drone', b.x + Math.cos(a) * 70, b.y + Math.sin(a) * 70, false, true);
          }
          if (b.phase === 2) {
            for (let r = 0; r < 12; r++) {
              const a = (r / 12) * TWO_PI + b.spokeAngle;
              this.spawnProjectile({
                fromPlayer: false,
                kind: 'enemy_orb',
                x: b.x,
                y: b.y,
                vx: Math.cos(a) * 195,
                vy: Math.sin(a) * 195,
                radius: 7,
                damage: b.damage * 0.7,
                pierce: 0,
                life: 4,
                color: '#ef4444',
              });
            }
          }
        }
        break;
      }
      case 'vortex_weaver': {
        // Gentle gravity pull on player
        if (dist < 460 && dist > 60 && p.dashTimer <= 0) {
          const pull = b.phase === 2 ? 68 : 42;
          p.x -= nx * pull * dt;
          p.y -= ny * pull * dt;
        }
        b.spokeAngle += dt * (b.phase === 2 ? 2.4 : 1.7);
        if (b.aiCooldown <= 0) {
          b.aiCooldown = b.phase === 2 ? 0.19 : 0.28;
          const arms = b.phase === 2 ? 4 : 3;
          for (let k = 0; k < arms; k++) {
            const a = b.spokeAngle + (k / arms) * TWO_PI;
            this.spawnProjectile({
              fromPlayer: false,
              kind: 'enemy_spiral',
              x: b.x + Math.cos(a) * 32,
              y: b.y + Math.sin(a) * 32,
              vx: Math.cos(a) * 185,
              vy: Math.sin(a) * 185,
              radius: 7,
              damage: b.damage * 0.65,
              pierce: 0,
              life: 4.5,
              color: k % 2 === 0 ? '#a855f7' : '#38bdf8',
            });
          }
        }
        break;
      }
      case 'solar_leviathan': {
        if (b.aiCooldown <= 0) {
          b.aiCooldown = b.phase === 2 ? 2.0 : 2.8;
          const aim = Math.atan2(ny, nx);
          const streams = b.phase === 2 ? 3 : 2;
          for (let st = 0; st < streams; st++) {
            const baseA = aim + (st - (streams - 1) / 2) * 0.45;
            for (let j = -2; j <= 2; j++) {
              const a = baseA + j * 0.11;
              this.spawnProjectile({
                fromPlayer: false,
                kind: 'enemy_dart',
                x: b.x + Math.cos(a) * 42,
                y: b.y + Math.sin(a) * 42,
                vx: Math.cos(a) * 255,
                vy: Math.sin(a) * 255,
                radius: 7,
                damage: b.damage * 0.72,
                pierce: 0,
                life: 3.6,
                color: '#fbbf24',
              });
            }
          }
          // Shockwave slam hazard beneath player
          this.spawnHazard({
            kind: 'boss_slam',
            fromPlayer: false,
            x: p.x + p.vx * 0.25,
            y: p.y + p.vy * 0.25,
            radius: b.phase === 2 ? 128 : 108,
            targetRadius: b.phase === 2 ? 128 : 108,
            duration: 0.95,
            damage: b.damage,
            color: '#fb7185',
            angle: 0,
            isEvolved: false,
          });
        }
        break;
      }
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    rawAmount: number,
    forceCrit: boolean,
    bypassShield: boolean,
    applyKnockback: boolean,
    hitDirX = 0,
    hitDirY = 0,
  ): number {
    if (e.hp <= 0) return 0;
    const s = this.state;

    let amount = rawAmount;
    if (!Number.isFinite(amount) || amount <= 0) return 0;

    // Shieldbearer frontal mitigation (unless flanked or bypassed by beams/lightning/AOE/orbit)
    if (e.hasShield && !bypassShield && (hitDirX !== 0 || hitDirY !== 0)) {
      const incomingAng = Math.atan2(-hitDirY, -hitDirX);
      if (Math.abs(normalizeAngleDiff(incomingAng, e.shieldDir)) < 1.1) {
        amount *= 0.3;
      }
    }

    const isCrit = forceCrit || this.rng.chance(s.stats.critChance);
    if (isCrit && rawAmount >= 6) {
      amount *= s.stats.critDamage;
    }

    const dealt = Math.min(e.hp, amount);
    e.hp -= amount;
    e.hitFlash = 1;
    s.damageDealt += dealt;

    if (applyKnockback && !e.isBoss && (hitDirX !== 0 || hitDirY !== 0)) {
      const kb = e.isElite ? 3 : 8;
      e.x += hitDirX * kb;
      e.y += hitDirY * kb;
    }

    // Floating damage numbers (skip tiny dot ticks to avoid spam)
    if (amount >= 4 && s.damageNumbers.length < MAX_DAMAGE_NUMBERS) {
      s.damageNumbers.push({
        x: e.x + this.rng.range(-10, 10),
        y: e.y - e.radius * 0.65,
        vy: isCrit ? -68 : -44,
        text: `${Math.round(amount)}`,
        color: isCrit ? '#fde047' : '#f8fafc',
        crit: isCrit,
        life: isCrit ? 0.62 : 0.44,
        maxLife: isCrit ? 0.62 : 0.44,
        scale: isCrit ? 1.28 : 0.94,
      });
    }

    if (amount >= 8 && !e.isBoss && this.rng.chance(0.4)) {
      this.pushEvent({ type: 'hit', crit: isCrit });
    }

    if (e.hp <= 0) {
      this.killEnemy(e);
    }
    return dealt;
  }

  private killEnemy(e: EnemyEntity): void {
    const s = this.state;
    const idx = s.enemies.indexOf(e);
    if (idx !== -1) s.enemies.splice(idx, 1);
    this.orbitCooldowns.delete(e.id);

    s.kills += 1;
    s.score += e.score;
    if (e.isElite) s.elitesKilled += 1;
    if (e.isBoss) s.bossesKilled += 1;

    const baseColor = e.isBoss
      ? BOSS_MAP[e.kind as BossId].color
      : ENEMY_MAP[e.kind as EnemyId].color;

    // Death particle burst
    const count = e.isBoss ? 34 : e.isElite ? 16 : 7;
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, TWO_PI);
      const sp = this.rng.range(50, e.isBoss ? 320 : 180);
      this.spawnParticle(
        e.x,
        e.y,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        this.rng.range(e.isBoss ? 5 : 3, e.isBoss ? 12 : 6),
        i % 2 === 0 ? baseColor : '#fef3c7',
        this.rng.range(0.28, e.isBoss ? 0.85 : 0.45),
      );
    }
    this.spawnRingParticle(e.x, e.y, e.isBoss ? 130 : e.radius * 1.9, baseColor, e.isBoss ? 0.55 : 0.25);

    // Special enemy on-death behaviors
    if (e.kind === 'splitter_cube' && !e.isMini && s.enemies.length < MAX_ENEMIES - 2) {
      for (let m = 0; m < 2; m++) {
        const a = this.rng.range(0, TWO_PI);
        this.spawnEnemy('splitter_cube', e.x + Math.cos(a) * 18, e.y + Math.sin(a) * 18, false, true);
      }
    }
    if (e.kind === 'bomber_mite' && !s.isDemo) {
      this.spawnHazard({
        kind: 'bomb_ring',
        fromPlayer: false,
        x: e.x,
        y: e.y,
        radius: 88,
        targetRadius: 88,
        duration: 0.72,
        damage: Math.max(12, Math.round(e.damage * 1.15)),
        color: '#fb923c',
        angle: 0,
        isEvolved: false,
      });
    }

    // Rewards
    if (e.isBoss) {
      const def = BOSS_MAP[e.kind as BossId];
      s.hitstopTimer = Math.max(s.hitstopTimer, 0.055);
      s.shake = Math.max(s.shake, 14);
      s.shardsEarned += Math.round((45 + e.bossIndex * 18) * s.stats.shardMult);
      this.pushEvent({ type: 'boss_kill', name: def.name });
      this.showBanner(`${def.name} DESTROYED`, 'Supply Chest Dropped!', '#4ade80', 2.8);
      this.spawnPickup('chest', e.x, e.y, 1);
      this.spawnXpCluster(e.x, e.y, e.xp);
      return;
    }

    if (e.isElite) {
      s.hitstopTimer = Math.max(s.hitstopTimer, 0.032);
      s.shake = Math.max(s.shake, 6);
      s.shardsEarned += Math.round(12 * s.stats.shardMult);
      this.spawnPickup('chest', e.x, e.y, 1);
      this.spawnXpCluster(e.x, e.y, e.xp);
      this.pushEvent({ type: 'explosion', large: true });
      return;
    }

    // Regular shard trickle & pickups
    if (this.rng.chance(0.18)) {
      s.shardsEarned += Math.max(1, Math.round(1 * s.stats.shardMult));
    }
    this.spawnXpCluster(e.x, e.y, e.xp);

    if (!s.isDemo && this.rng.chance(0.014)) {
      const roll = this.rng.next();
      const kind: PickupKind = roll < 0.5 ? 'medkit' : roll < 0.8 ? 'magnet' : 'bomb';
      this.spawnPickup(kind, e.x, e.y, 1);
    }
  }

  public damagePlayer(rawDamage: number): boolean {
    const s = this.state;
    const p = s.player;
    if (p.invulnTimer > 0 || p.aegisShieldActive) return false;

    const dmg = Math.max(1, Math.round(rawDamage - s.stats.armor));
    p.hp -= dmg;
    p.invulnTimer = CONTACT_COOLDOWN_SEC + 0.3;
    p.hitFlash = 1;
    s.shake = Math.max(s.shake, 7.5);
    this.pushEvent({ type: 'player_hit' });

    if (s.damageNumbers.length < MAX_DAMAGE_NUMBERS) {
      s.damageNumbers.push({
        x: p.x + this.rng.range(-8, 8),
        y: p.y - 24,
        vy: -55,
        text: `-${dmg}`,
        color: '#f87171',
        crit: true,
        life: 0.65,
        maxLife: 0.65,
        scale: 1.12,
      });
    }
    return true;
  }

  private spawnProjectile(opts: {
    fromPlayer: boolean;
    kind: ProjectileEntity['kind'];
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    damage: number;
    pierce: number;
    life: number;
    color: string;
    slowAmount?: number;
    targetId?: number;
    returnDist?: number;
    isCluster?: boolean;
    isEvolved?: boolean;
    weaponId?: AnyWeaponId;
  }): void {
    const s = this.state;
    const cap = opts.fromPlayer ? MAX_PLAYER_PROJECTILES : MAX_ENEMY_PROJECTILES;
    if (s.projectiles.length >= cap + (opts.fromPlayer ? MAX_ENEMY_PROJECTILES : MAX_PLAYER_PROJECTILES)) {
      return;
    }

    s.projectiles.push({
      id: this.allocId(),
      fromPlayer: opts.fromPlayer,
      kind: opts.kind,
      x: opts.x,
      y: opts.y,
      prevX: opts.x,
      prevY: opts.y,
      vx: opts.vx,
      vy: opts.vy,
      radius: opts.radius,
      damage: opts.damage,
      pierce: opts.pierce,
      life: opts.life,
      maxLife: opts.life,
      color: opts.color,
      angle: Math.atan2(opts.vy, opts.vx),
      returning: false,
      returnDist: opts.returnDist ?? 0,
      travelled: 0,
      hitIds: [],
      slowAmount: opts.slowAmount ?? 1,
      targetX: 0,
      targetY: 0,
      targetId: opts.targetId ?? -1,
      isCluster: Boolean(opts.isCluster),
      isEvolved: Boolean(opts.isEvolved),
      spin: 0,
      weaponId: opts.weaponId,
    });
  }

  private updateProjectiles(dt: number): void {
    const s = this.state;
    const p = s.player;

    for (let i = s.projectiles.length - 1; i >= 0; i--) {
      const pr = s.projectiles[i] as ProjectileEntity;
      pr.life -= dt;
      if (pr.life <= 0) {
        s.projectiles.splice(i, 1);
        continue;
      }

      pr.prevX = pr.x;
      pr.prevY = pr.y;

      // Homing missile guidance
      if (pr.kind === 'missile') {
        let tgt = pr.targetId >= 0 ? s.enemies.find((e) => e.id === pr.targetId) : undefined;
        if (!tgt || tgt.hp <= 0) {
          tgt = this.enemyHash.queryNearest(pr.x, pr.y, 520) ?? undefined;
          pr.targetId = tgt ? tgt.id : -1;
        }
        if (tgt) {
          const desired = Math.atan2(tgt.y - pr.y, tgt.x - pr.x);
          const cur = Math.atan2(pr.vy, pr.vx);
          const nextA = cur + normalizeAngleDiff(desired, cur) * Math.min(1, dt * 8.5);
          const sp = Math.min(620, Math.hypot(pr.vx, pr.vy) + dt * 260);
          pr.vx = Math.cos(nextA) * sp;
          pr.vy = Math.sin(nextA) * sp;
        }
      }

      // Boomerang Chakram return curve
      if (pr.kind === 'chakram') {
        pr.spin += dt * 15;
        if (!pr.returning) {
          pr.travelled += Math.hypot(pr.vx, pr.vy) * dt;
          if (pr.travelled >= pr.returnDist) {
            pr.returning = true;
            pr.hitIds.length = 0; // Allows hitting enemies again on the way back!
          }
        } else {
          const dx = p.x - pr.x;
          const dy = p.y - pr.y;
          const d = Math.hypot(dx, dy);
          if (d < 26) {
            s.projectiles.splice(i, 1);
            continue;
          }
          const sp = 560 * s.stats.projSpeedMult;
          pr.vx = (dx / d) * sp;
          pr.vy = (dy / d) * sp;
        }
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.angle = Math.atan2(pr.vy, pr.vx);

      if (pr.fromPlayer) {
        const hits = this.enemyHash.queryRadius(pr.x, pr.y, pr.radius, this.queryScratch);
        let removed = false;
        for (let h = 0; h < hits.length; h++) {
          const e = hits[h] as EnemyEntity;
          if (pr.hitIds.includes(e.id)) continue;
          pr.hitIds.push(e.id);
          const spd = Math.hypot(pr.vx, pr.vy) || 1;
          const dealt = this.damageEnemy(
            e,
            pr.damage,
            false,
            pr.kind === 'hyperion' || pr.kind === 'missile',
            pr.kind !== 'chakram',
            pr.vx / spd,
            pr.vy / spd,
          );
          if (pr.weaponId) {
            const owner = s.weapons.find((w) => w.id === pr.weaponId);
            if (owner) owner.damageDealt += dealt;
          }
          if (pr.slowAmount < 1) {
            e.slowTimer = Math.max(e.slowTimer, 2.2);
            e.slowFactor = Math.min(e.slowFactor, pr.slowAmount);
          }
          this.spawnParticle(pr.x, pr.y, -pr.vx * 0.12, -pr.vy * 0.12, 3.5, pr.color, 0.16);
          if (pr.kind === 'missile') {
            this.spawnRingParticle(pr.x, pr.y, 44, pr.color, 0.25);
          }
          if (pr.pierce <= 0) {
            s.projectiles.splice(i, 1);
            removed = true;
            break;
          }
          pr.pierce -= 1;
        }
        if (removed) continue;
      } else {
        // Enemy bullet hits player
        if (distSq(pr.x, pr.y, p.x, p.y) <= (pr.radius + p.radius - 2) ** 2) {
          this.damagePlayer(pr.damage);
          s.projectiles.splice(i, 1);
        }
      }
    }
  }

  private spawnHazard(opts: Omit<HazardZone, 'id' | 'timer' | 'tickTimer'>): void {
    this.state.hazards.push({
      ...opts,
      id: this.allocId(),
      timer: opts.duration,
      tickTimer: 0,
    });
  }

  private updateHazards(dt: number): void {
    const s = this.state;
    const p = s.player;

    for (let i = s.hazards.length - 1; i >= 0; i--) {
      const h = s.hazards[i] as HazardZone;
      h.timer -= dt;
      h.angle += dt * 3.8;

      if (h.kind === 'aegis_dome') {
        h.x = p.x;
        h.y = p.y;
        const progress = 1 - Math.max(0, h.timer) / h.duration;
        h.radius = Math.min(h.targetRadius, 55 + progress * 480);
        // Destroy enemy bullets inside dome
        for (let j = s.projectiles.length - 1; j >= 0; j--) {
          const pr = s.projectiles[j] as ProjectileEntity;
          if (!pr.fromPlayer && distSq(h.x, h.y, pr.x, pr.y) <= h.radius * h.radius) {
            this.spawnParticle(pr.x, pr.y, 0, 0, 5, '#fef3c7', 0.2);
            s.projectiles.splice(j, 1);
          }
        }
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 0.28;
          const hits = this.enemyHash.queryRadius(h.x, h.y, h.radius, this.queryScratch);
          for (const e of hits) {
            const dx = e.x - h.x;
            const dy = e.y - h.y;
            const d = Math.hypot(dx, dy) || 1;
            this.damageEnemy(e, h.damage, false, true, true, dx / d, dy / d);
          }
        }
      } else if (h.kind === 'gravity_well') {
        h.tickTimer -= dt;
        const hits = this.enemyHash.queryRadius(h.x, h.y, h.radius, this.queryScratch);
        for (const e of hits) {
          if (!e.isBoss) {
            const dx = h.x - e.x;
            const dy = h.y - e.y;
            const d = Math.hypot(dx, dy) || 1;
            e.x += (dx / d) * (e.isElite ? 42 : 95) * dt;
            e.y += (dy / d) * (e.isElite ? 42 : 95) * dt;
          }
          if (h.tickTimer <= 0) {
            const dealt = this.damageEnemy(e, h.damage, false, true, false);
            if (h.weaponId) {
              const w = s.weapons.find((ww) => ww.id === h.weaponId);
              if (w) w.damageDealt += dealt;
            }
          }
        }
        if (h.tickTimer <= 0) h.tickTimer = 0.24;
      } else if (h.kind === 'burn_zone') {
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 0.25;
          const hits = this.enemyHash.queryRadius(h.x, h.y, h.radius, this.queryScratch);
          for (const e of hits) {
            const dealt = this.damageEnemy(e, h.damage, false, true, false);
            e.burnTimer = 0.8;
            e.burnDps = h.damage * 2;
            if (h.weaponId) {
              const w = s.weapons.find((ww) => ww.id === h.weaponId);
              if (w) w.damageDealt += dealt;
            }
          }
        }
      } else if (h.timer <= 0) {
        // Trigger telegraph detonation!
        if (h.kind === 'mortar_telegraph') {
          this.spawnRingParticle(h.x, h.y, h.radius * 1.15, h.color, 0.35);
          for (let k = 0; k < 12; k++) {
            const a = this.rng.range(0, TWO_PI);
            const sp = this.rng.range(60, 210);
            this.spawnParticle(h.x, h.y, Math.cos(a) * sp, Math.sin(a) * sp, this.rng.range(4, 8), h.color, 0.36);
          }
          const hits = this.enemyHash.queryRadius(h.x, h.y, h.radius, this.queryScratch);
          for (const e of hits) {
            const dx = e.x - h.x;
            const dy = e.y - h.y;
            const d = Math.hypot(dx, dy) || 1;
            const dealt = this.damageEnemy(e, h.damage, false, true, true, dx / d, dy / d);
            if (h.weaponId) {
              const w = s.weapons.find((ww) => ww.id === h.weaponId);
              if (w) w.damageDealt += dealt;
            }
          }
          if (h.isEvolved) {
            this.spawnHazard({
              kind: 'burn_zone',
              fromPlayer: true,
              x: h.x,
              y: h.y,
              radius: h.radius * 0.82,
              targetRadius: h.radius * 0.82,
              duration: 3.2,
              damage: Math.max(8, h.damage * 0.22),
              color: '#f97316',
              angle: 0,
              isEvolved: true,
              weaponId: h.weaponId,
            });
          }
          s.shake = Math.max(s.shake, 4.2);
          this.pushEvent({ type: 'explosion', large: h.isEvolved });
        } else if (h.kind === 'bomb_ring') {
          this.spawnRingParticle(h.x, h.y, h.radius, '#fb923c', 0.32);
          if (distSq(p.x, p.y, h.x, h.y) <= h.radius * h.radius) {
            this.damagePlayer(h.damage);
          }
          // Chain damage nearby enemies too — juicy risk-reward!
          const hits = this.enemyHash.queryRadius(h.x, h.y, h.radius, this.queryScratch);
          for (const e of hits) {
            this.damageEnemy(e, 28, false, true, true);
          }
          this.pushEvent({ type: 'explosion', large: false });
        } else if (h.kind === 'boss_slam') {
          this.spawnRingParticle(h.x, h.y, h.radius * 1.1, '#fb7185', 0.4);
          s.shake = Math.max(s.shake, 7);
          if (distSq(p.x, p.y, h.x, h.y) <= h.radius * h.radius) {
            this.damagePlayer(h.damage);
          }
          this.pushEvent({ type: 'explosion', large: true });
        }
      }

      if (h.timer <= 0) {
        s.hazards.splice(i, 1);
      }
    }
  }

  private spawnXpCluster(x: number, y: number, value: number): void {
    const s = this.state;
    const kind: PickupKind = value >= 18 ? 'xp_gold' : value >= 5 ? 'xp_emerald' : 'xp_cyan';

    // Cluster nearby XP gems to keep entity count ultra-fast
    if (s.pickups.length >= MAX_XP_SHARDS) {
      for (let i = 0; i < s.pickups.length; i++) {
        const pk = s.pickups[i]!;
        if (pk.kind.startsWith('xp_') && distSq(pk.x, pk.y, x, y) < 160 * 160) {
          pk.value += value;
          pk.kind = pk.value >= 18 ? 'xp_gold' : pk.value >= 5 ? 'xp_emerald' : 'xp_cyan';
          return;
        }
      }
      return;
    }

    this.spawnPickup(kind, x + this.rng.range(-8, 8), y + this.rng.range(-8, 8), value);
  }

  public spawnPickup(kind: PickupKind, x: number, y: number, value: number): void {
    const s = this.state;
    if (!kind.startsWith('xp_')) {
      const nonXp = s.pickups.filter((pk) => !pk.kind.startsWith('xp_')).length;
      if (nonXp >= MAX_PICKUPS) return;
    }
    s.pickups.push({
      id: this.allocId(),
      kind,
      x,
      y,
      vx: this.rng.range(-30, 30),
      vy: this.rng.range(-30, 30),
      value,
      magnetized: false,
      age: 0,
    });
  }

  private updatePickups(dt: number): void {
    const s = this.state;
    const p = s.player;
    const pullR = s.stats.pickupRange;

    for (let i = s.pickups.length - 1; i >= 0; i--) {
      const pk = s.pickups[i]!;
      pk.age += dt;
      pk.vx *= 0.9;
      pk.vy *= 0.9;

      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const dSq = dx * dx + dy * dy;

      if (pk.kind.startsWith('xp_') && dSq <= pullR * pullR) {
        pk.magnetized = true;
      } else if (!pk.kind.startsWith('xp_') && dSq <= (pullR * 0.65) ** 2) {
        pk.magnetized = true;
      }

      if (pk.magnetized) {
        const d = Math.sqrt(dSq) || 1;
        const sp = Math.min(720, 310 + pk.age * 160);
        pk.x += (dx / d) * sp * dt;
        pk.y += (dy / d) * sp * dt;
      } else {
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;
      }

      if (dSq <= 26 * 26) {
        this.collectPickup(pk.kind, pk.value);
        s.pickups.splice(i, 1);
      }
    }
  }

  private collectPickup(kind: PickupKind, value: number): void {
    const s = this.state;
    const p = s.player;

    if (kind.startsWith('xp_')) {
      p.xp += value;
      s.score += value * 3;
      s.xpStreak = Math.min(24, s.xpStreak + 1);
      s.xpStreakTimer = 0.85;
      this.pushEvent({ type: 'xp', streak: s.xpStreak });

      while (p.xp >= p.xpToNext) {
        p.xp -= p.xpToNext;
        p.level += 1;
        p.xpToNext = xpNeededForLevel(p.level);
        if (s.isDemo) {
          this.autoUpgradeDemo();
        } else {
          s.pendingLevelUps += 1;
        }
      }
      return;
    }

    this.pushEvent({ type: 'pickup', kind });
    switch (kind) {
      case 'medkit': {
        const heal = Math.round(p.maxHp * 0.3);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        s.damageNumbers.push({
          x: p.x,
          y: p.y - 26,
          vy: -48,
          text: `+${heal} HP`,
          color: '#4ade80',
          crit: false,
          life: 0.85,
          maxLife: 0.85,
          scale: 1.1,
        });
        break;
      }
      case 'magnet': {
        for (const pk of s.pickups) {
          if (pk.kind.startsWith('xp_')) pk.magnetized = true;
        }
        this.showBanner('MAGNET SURGE', 'Pulling all XP gems', '#38bdf8', 1.6);
        break;
      }
      case 'bomb': {
        this.spawnRingParticle(p.x, p.y, 520, '#fbbf24', 0.5);
        s.shake = Math.max(s.shake, 11);
        for (let i = s.enemies.length - 1; i >= 0; i--) {
          const e = s.enemies[i] as EnemyEntity;
          if (e.isBoss) {
            this.damageEnemy(e, 260 * s.stats.damageMult, true, true, false);
          } else {
            this.damageEnemy(e, e.maxHp + 50, true, true, false);
          }
        }
        this.showBanner('NOVA BOMB', 'Sector cleared!', '#fbbf24', 1.6);
        this.pushEvent({ type: 'explosion', large: true });
        break;
      }
      case 'chest': {
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.15));
        s.shardsEarned += Math.round(15 * s.stats.shardMult);
        if (s.isDemo) {
          this.autoUpgradeDemo();
        } else {
          s.pendingChestChoice = true;
        }
        break;
      }
    }
  }

  private autoUpgradeDemo(): void {
    const choices = this.buildUpgradeChoices(true);
    if (choices.length > 0) {
      this.applyChoice(choices[0]!);
    }
  }

  private openUpgradeModal(fromChest: boolean): void {
    const s = this.state;
    const choices = this.buildUpgradeChoices(fromChest);
    if (choices.length === 0) return;
    s.choices = choices;
    s.mode = 'levelup';
    this.pushEvent({ type: 'levelup' });
  }

  public getEligibleEvolutions(): Array<{ weapon: WeaponId; passive: PassiveId; evolution: EvolutionId }> {
    const s = this.state;
    const out: Array<{ weapon: WeaponId; passive: PassiveId; evolution: EvolutionId }> = [];
    for (const pair of EVOLUTION_PAIRS) {
      const ownedW = s.weapons.find((w) => w.id === pair.weapon && !w.evolved);
      const ownedP = s.passives.find((p) => p.id === pair.passive && p.level >= 1);
      if (ownedW && ownedW.level >= MAX_ITEM_LEVEL && ownedP) {
        out.push(pair);
      }
    }
    return out;
  }

  public buildUpgradeChoices(prioritizeEvolution: boolean): UpgradeChoice[] {
    const s = this.state;
    const pool: UpgradeChoice[] = [];
    const evoChoices: UpgradeChoice[] = [];

    // 1. Evolution opportunities
    for (const pair of this.getEligibleEvolutions()) {
      const evoDef = WEAPON_MAP[pair.evolution];
      evoChoices.push({
        kind: 'evolution',
        id: pair.evolution,
        name: evoDef.name,
        description: evoDef.shortDesc,
        statDiff: getWeaponLevelDiff(pair.evolution, 1),
        color: evoDef.color,
        currentLevel: 5,
        nextLevel: 6,
        isNew: false,
        isEvolution: true,
        fromWeapon: pair.weapon,
        requiresPassive: pair.passive,
      });
    }

    // 2. Existing weapons < Lv 5
    for (const w of s.weapons) {
      if (w.evolved || w.level >= MAX_ITEM_LEVEL) continue;
      const def = WEAPON_MAP[w.id];
      pool.push({
        kind: 'weapon',
        id: w.id,
        name: def.name,
        description: def.shortDesc,
        statDiff: getWeaponLevelDiff(w.id, w.level + 1),
        color: def.color,
        currentLevel: w.level,
        nextLevel: w.level + 1,
        isNew: false,
        isEvolution: false,
        requiresPassive: def.requiresPassive,
      });
    }

    // 3. New weapons if slot open
    if (s.weapons.length < MAX_WEAPON_SLOTS) {
      for (const def of BASE_WEAPONS) {
        if (s.weapons.some((w) => w.baseId === def.id)) continue;
        pool.push({
          kind: 'weapon',
          id: def.id,
          name: def.name,
          description: def.shortDesc,
          statDiff: getWeaponLevelDiff(def.id, 1),
          color: def.color,
          currentLevel: 0,
          nextLevel: 1,
          isNew: true,
          isEvolution: false,
          requiresPassive: def.requiresPassive,
        });
      }
    }

    // 4. Existing passives < Lv 5
    for (const p of s.passives) {
      if (p.level >= MAX_ITEM_LEVEL) continue;
      const def = PASSIVE_MAP[p.id];
      pool.push({
        kind: 'passive',
        id: p.id,
        name: def.name,
        description: def.shortDesc,
        statDiff: getPassiveLevelDiff(p.id, p.level + 1),
        color: def.color,
        currentLevel: p.level,
        nextLevel: p.level + 1,
        isNew: false,
        isEvolution: false,
      });
    }

    // 5. New passives if slot open
    if (s.passives.length < MAX_PASSIVE_SLOTS) {
      for (const def of PASSIVES) {
        if (s.passives.some((p) => p.id === def.id)) continue;
        pool.push({
          kind: 'passive',
          id: def.id,
          name: def.name,
          description: def.shortDesc,
          statDiff: getPassiveLevelDiff(def.id, 1),
          color: def.color,
          currentLevel: 0,
          nextLevel: 1,
          isNew: true,
          isEvolution: false,
        });
      }
    }

    const result: UpgradeChoice[] = [];
    // Always surface evolution first (guaranteed on chests and high priority on level-ups!)
    if (evoChoices.length > 0 && (prioritizeEvolution || true)) {
      result.push(evoChoices[0]!);
    }

    const shuffled = this.rng.shuffle(pool);
    // Slight preference for upgrading already owned items when deck is busy
    for (const item of shuffled) {
      if (result.length >= 3) break;
      result.push(item);
    }

    // Fallback if everything is maxed out!
    while (result.length < 3) {
      result.push({
        kind: 'heal_shards',
        id: 'heal_shards',
        name: 'Overcharge Repair',
        description: 'Restore 40% Hull HP and collect +25 bonus Star Shards.',
        statDiff: '+40% HP • +25 Shards',
        color: '#4ade80',
        currentLevel: 0,
        nextLevel: 0,
        isNew: false,
        isEvolution: false,
      });
    }

    return result;
  }

  public chooseUpgrade(index: number): boolean {
    const s = this.state;
    if (s.mode !== 'levelup') return false;
    const choice = s.choices[index];
    if (!choice) return false;

    this.applyChoice(choice);
    s.choices = [];
    s.mode = 'playing';
    s.player.invulnTimer = Math.max(s.player.invulnTimer, 0.55);
    return true;
  }

  private applyChoice(choice: UpgradeChoice): void {
    const s = this.state;
    if (choice.kind === 'evolution' && choice.fromWeapon) {
      const existing = s.weapons.find((w) => w.id === choice.fromWeapon);
      if (existing) {
        existing.id = choice.id as EvolutionId;
        existing.evolved = true;
        existing.level = MAX_ITEM_LEVEL;
        existing.cooldownTimer = 0.05;
        this.pushEvent({ type: 'evolution', weaponName: choice.name });
        this.showBanner(`EVOLVED: ${choice.name.toUpperCase()}`, choice.statDiff, '#fbbf24', 2.9);
      }
      return;
    }

    if (choice.kind === 'weapon') {
      this.addOrUpgradeWeapon(choice.id as WeaponId, false);
      return;
    }

    if (choice.kind === 'passive') {
      const pid = choice.id as PassiveId;
      const existing = s.passives.find((p) => p.id === pid);
      if (existing) {
        existing.level = Math.min(MAX_ITEM_LEVEL, existing.level + 1);
      } else if (s.passives.length < MAX_PASSIVE_SLOTS) {
        s.passives.push({ id: pid, level: 1 });
      }
      this.refreshStats(pid === 'nano_plating');
      return;
    }

    // heal_shards fallback
    s.player.hp = Math.min(s.player.maxHp, s.player.hp + Math.round(s.player.maxHp * 0.4));
    s.shardsEarned += Math.round(25 * s.stats.shardMult);
  }

  public addOrUpgradeWeapon(id: WeaponId, silent: boolean): void {
    const s = this.state;
    const existing = s.weapons.find((w) => w.baseId === id);
    if (existing) {
      if (!existing.evolved) {
        existing.level = Math.min(MAX_ITEM_LEVEL, existing.level + 1);
      }
      return;
    }
    if (s.weapons.length >= MAX_WEAPON_SLOTS) return;
    s.weapons.push({
      id,
      baseId: id,
      level: 1,
      evolved: false,
      cooldownTimer: silent ? 0.1 : 0.15,
      damageDealt: 0,
    });
  }

  private hasWeapon(id: AnyWeaponId): boolean {
    return this.state.weapons.some((w) => w.id === id);
  }

  private updateBeamsAndArcs(dt: number): void {
    const s = this.state;
    for (let i = s.beams.length - 1; i >= 0; i--) {
      const b = s.beams[i]!;
      b.timer -= dt;
      if (b.timer <= 0) s.beams.splice(i, 1);
    }
    for (let i = s.lightningArcs.length - 1; i >= 0; i--) {
      const a = s.lightningArcs[i]!;
      a.timer -= dt;
      if (a.timer <= 0) s.lightningArcs.splice(i, 1);
    }
  }

  private updateDamageNumbers(dt: number): void {
    const nums = this.state.damageNumbers;
    for (let i = nums.length - 1; i >= 0; i--) {
      const n = nums[i]!;
      n.life -= dt;
      n.y += n.vy * dt;
      n.vy *= 0.92;
      if (n.life <= 0) nums.splice(i, 1);
    }
  }

  private updateParticles(dt: number): void {
    const parts = this.state.particles;
    for (let i = parts.length - 1; i >= 0; i--) {
      const pt = parts[i]!;
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      if (pt.life <= 0) parts.splice(i, 1);
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    life: number,
  ): void {
    if (this.state.particles.length >= MAX_PARTICLES) return;
    this.state.particles.push({ x, y, vx, vy, size, color, life, maxLife: life, ring: false });
  }

  private spawnRingParticle(x: number, y: number, radius: number, color: string, life: number): void {
    if (this.state.particles.length >= MAX_PARTICLES) return;
    this.state.particles.push({ x, y, vx: 0, vy: 0, size: radius, color, life, maxLife: life, ring: true });
  }

  /** Autonomous AI pilot input for the jaw-dropping live title-screen demo battle. */
  public computeDemoInput(): InputState {
    const s = this.state;
    const p = s.player;
    let steerX = -p.x * 0.0012;
    let steerY = -p.y * 0.0012;

    // Gentle orbital figure-eight drift
    steerX += Math.cos(s.elapsed * 0.55) * 0.55;
    steerY += Math.sin(s.elapsed * 0.85) * 0.55;

    // Repel from nearby enemies
    const threats = this.enemyHash.queryRadius(p.x, p.y, 240, this.queryScratch);
    let danger = 0;
    for (const e of threats) {
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const weight = Math.max(0, 1 - d / 240);
      steerX += (dx / d) * weight * 2.4;
      steerY += (dy / d) * weight * 2.4;
      if (d < 85) danger += 1;
    }

    // Pull gently toward nearby XP shards
    let nearestXp: { x: number; y: number } | null = null;
    let bestD = 260 * 260;
    for (const pk of s.pickups) {
      const dSq = distSq(p.x, p.y, pk.x, pk.y);
      if (dSq < bestD) {
        bestD = dSq;
        nearestXp = pk;
      }
    }
    if (nearestXp && danger === 0) {
      const d = Math.sqrt(bestD) || 1;
      steerX += ((nearestXp.x - p.x) / d) * 0.65;
      steerY += ((nearestXp.y - p.y) / d) * 0.65;
    }

    const len = Math.hypot(steerX, steerY) || 1;
    return {
      moveX: steerX / len,
      moveY: steerY / len,
      aimX: p.x + Math.cos(p.angle) * 200,
      aimY: p.y + Math.sin(p.angle) * 200,
      dashPressed: danger >= 2 && p.dashCooldownTimer <= 0,
      ultPressed: s.enemies.length >= 12 && p.ultCooldownTimer <= 0,
    };
  }
}
