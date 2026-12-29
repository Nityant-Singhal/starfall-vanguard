// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE_WEAPONS, BOSSES, EVOLUTION_PAIRS, META_UPGRADES, PASSIVES, PILOTS } from '../src/sim/catalog';
import { GameEngine, xpNeededForLevel } from '../src/sim/engine';
import {
  canBuyMetaUpgrade,
  createDefaultMetaLevels,
  createDefaultSaveData,
  getMetaUpgradeCost,
  purchaseMetaUpgrade,
  sanitizeSaveData,
  unlockPilot,
} from '../src/sim/meta';
import { SeededRng } from '../src/sim/rng';
import { SpatialHash } from '../src/sim/spatial';
import type { InputState, PilotId, SimConfig, WeaponId } from '../src/sim/types';
import { BOSS_INTERVAL, MAX_ITEM_LEVEL, SURVIVAL_GOAL } from '../src/sim/types';

function makeConfig(overrides?: Partial<SimConfig>): SimConfig {
  return {
    seed: 42069,
    pilotId: 'valkyrie',
    biomeId: 'cobalt_deck',
    metaLevels: createDefaultMetaLevels(),
    autoAim: true,
    isDemo: false,
    ...overrides,
  };
}

const IDLE_INPUT: InputState = {
  moveX: 0,
  moveY: 0,
  aimX: 200,
  aimY: 0,
  dashPressed: false,
  ultPressed: false,
};

function stepTicks(engine: GameEngine, ticks: number, input: InputState = IDLE_INPUT): void {
  for (let i = 0; i < ticks; i++) {
    engine.stepFixed(input);
  }
}

describe('Starfall Vanguard Headless Simulation', () => {
  it('keeps src/sim 100% pure and DOM-free', () => {
    const simDir = join(process.cwd(), 'src', 'sim');
    const files = readdirSync(simDir).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThanOrEqual(5);
    const forbidden = /\b(window|document|CanvasRenderingContext2D|localStorage|AudioContext)\b/;
    for (const file of files) {
      const text = readFileSync(join(simDir, file), 'utf8');
      expect(forbidden.test(text), `${file} must not reference DOM globals`).toBe(false);
    }
  });

  it('produces identical seeded RNG sequences', () => {
    const a = new SeededRng(123456);
    const b = new SeededRng(123456);
    for (let i = 0; i < 50; i++) {
      expect(a.next()).toBe(b.next());
    }
  });

  it('runs deterministic simulations with the same seed', () => {
    const e1 = new GameEngine(makeConfig({ seed: 999111 }));
    const e2 = new GameEngine(makeConfig({ seed: 999111 }));
    const input: InputState = { moveX: 0.7, moveY: -0.4, aimX: 120, aimY: -80, dashPressed: false, ultPressed: false };
    stepTicks(e1, 300, input);
    stepTicks(e2, 300, input);

    expect(e1.state.player.x).toBeCloseTo(e2.state.player.x, 6);
    expect(e1.state.player.y).toBeCloseTo(e2.state.player.y, 6);
    expect(e1.state.kills).toBe(e2.state.kills);
    expect(e1.state.damageDealt).toBeCloseTo(e2.state.damageDealt, 6);
    expect(e1.state.score).toBe(e2.state.score);
  });

  it('spatial hash returns accurate radius and nearest queries', () => {
    const hash = new SpatialHash<{ id: number; x: number; y: number; radius: number }>(128);
    hash.insert({ id: 1, x: 50, y: 50, radius: 10 });
    hash.insert({ id: 2, x: 180, y: 50, radius: 10 });
    hash.insert({ id: 3, x: -400, y: 300, radius: 12 });

    const near = hash.queryRadius(60, 50, 30);
    expect(near.map((x) => x.id)).toEqual([1]);

    const nearest = hash.queryNearest(140, 50, 300);
    expect(nearest?.id).toBe(2);

    hash.clear();
    expect(hash.queryRadius(60, 50, 500)).toHaveLength(0);
  });

  it('moves the player smoothly and clamps inside the arena boundary', () => {
    const engine = new GameEngine(makeConfig());
    stepTicks(engine, 600, { ...IDLE_INPUT, moveX: 1, moveY: 0 });
    expect(engine.state.player.x).toBeGreaterThan(1500);
    expect(engine.state.player.x).toBeLessThan(1650);
  });

  it('grants dash burst speed, invulnerability frames, and cooldown', () => {
    const engine = new GameEngine(makeConfig());
    engine.state.player.invulnTimer = 0;
    const x0 = engine.state.player.x;
    expect(engine.triggerDash(1, 0)).toBe(true);
    expect(engine.state.player.dashTimer).toBeGreaterThan(0);
    expect(engine.state.player.invulnTimer).toBeGreaterThan(0.2);
    expect(engine.triggerDash(1, 0)).toBe(false); // cooldown blocks double dash

    // Damage is negated during dash i-frames
    expect(engine.damagePlayer(50)).toBe(false);
    stepTicks(engine, 12);
    expect(engine.state.player.x).toBeGreaterThan(x0 + 90);
  });

  it('fires all 8 base weapons and damages spawned targets', () => {
    const allIds: WeaponId[] = BASE_WEAPONS.map((w) => w.id as WeaponId);
    expect(allIds).toHaveLength(8);

    for (const weaponId of allIds) {
      const engine = new GameEngine(makeConfig({ pilotId: 'valkyrie' }));
      engine.state.weapons = [
        { id: weaponId, baseId: weaponId, level: 3, evolved: false, cooldownTimer: 0, damageDealt: 0 },
      ];
      engine.state.enemies = [];
      // Place sturdy targets nearby
      engine.spawnEnemy('hex_brute', 95, 0, false, false);
      engine.spawnEnemy('hex_brute', -95, 0, false, false);
      engine.spawnEnemy('hex_brute', 0, 95, false, false);
      engine.spawnEnemy('hex_brute', 180, 40, false, false);

      stepTicks(engine, 240);
      expect(
        engine.state.damageDealt,
        `Weapon ${weaponId} should deal damage to nearby enemies`,
      ).toBeGreaterThan(0);
    }
  });

  it('triggers all 6 pilot ultimates cleanly with cooldown enforcement', () => {
    expect(PILOTS).toHaveLength(6);
    for (const pilot of PILOTS) {
      const engine = new GameEngine(makeConfig({ pilotId: pilot.id as PilotId }));
      for (let i = 0; i < 6; i++) {
        engine.spawnEnemy('hex_brute', 120 + i * 25, 0, false, false);
      }
      expect(engine.triggerUltimate()).toBe(true);
      expect(engine.state.player.ultCooldownTimer).toBeGreaterThan(0);
      expect(engine.triggerUltimate()).toBe(false);
      stepTicks(engine, 90);
      expect(Number.isFinite(engine.state.player.hp)).toBe(true);
      expect(Number.isFinite(engine.state.damageDealt)).toBe(true);
    }
  });

  it('kills enemies, increments score, and drops XP gems', () => {
    const engine = new GameEngine(makeConfig());
    engine.state.enemies = [];
    const target = engine.spawnEnemy('skitter_drone', 210, 0, false, false);
    target.hp = 1;
    engine.state.weapons[0]!.cooldownTimer = 0;
    stepTicks(engine, 40);

    expect(engine.state.kills).toBeGreaterThanOrEqual(1);
    expect(engine.state.score).toBeGreaterThan(0);
    expect(engine.state.pickups.length + engine.state.player.xp).toBeGreaterThanOrEqual(1);
    expect(engine.state.pickups.some((p) => p.kind.startsWith('xp_'))).toBe(true);
  });

  it('splits Splitter Cube into 2 mini cubes without infinite recursion', () => {
    const engine = new GameEngine(makeConfig());
    engine.state.enemies = [];
    const cube = engine.spawnEnemy('splitter_cube', 60, 0, false, false);
    cube.hp = 1;
    engine.state.weapons = [
      { id: 'rail_lance', baseId: 'rail_lance', level: 1, evolved: false, cooldownTimer: 0, damageDealt: 0 },
    ];
    engine.stepFixed(IDLE_INPUT);
    const minis = engine.state.enemies.filter((e) => e.kind === 'splitter_cube' && e.isMini);
    expect(minis).toHaveLength(2);
    // Kill a mini cube — should NOT spawn more minis
    const firstMini = minis[0]!;
    firstMini.hp = 1;
    engine.state.weapons[0]!.cooldownTimer = 0;
    engine.stepFixed(IDLE_INPUT);
    expect(engine.state.enemies.filter((e) => e.kind === 'splitter_cube' && e.isMini).length).toBeLessThanOrEqual(1);
  });

  it('reduces frontal projectile damage against Shieldbearer', () => {
    const engine = new GameEngine(makeConfig());
    engine.state.enemies = [];
    const sb = engine.spawnEnemy('shieldbearer', 120, 0, false, false);
    sb.shieldDir = Math.PI; // facing left toward player at (0,0)
    sb.hp = 500;
    sb.maxHp = 500;
    engine.state.stats.critChance = 0;
    engine.state.weapons = [
      { id: 'pulse_repeater', baseId: 'pulse_repeater', level: 1, evolved: false, cooldownTimer: 0, damageDealt: 0 },
    ];
    stepTicks(engine, 18);
    const frontalLoss = 500 - sb.hp;

    const engine2 = new GameEngine(makeConfig());
    engine2.state.enemies = [];
    const sb2 = engine2.spawnEnemy('shieldbearer', 120, 0, false, false);
    sb2.shieldDir = 0; // facing away (right), exposed rear!
    sb2.hp = 500;
    sb2.maxHp = 500;
    engine2.state.stats.critChance = 0;
    engine2.state.weapons = [
      { id: 'pulse_repeater', baseId: 'pulse_repeater', level: 1, evolved: false, cooldownTimer: 0, damageDealt: 0 },
    ];
    stepTicks(engine2, 18);
    const rearLoss = 500 - sb2.hp;

    expect(rearLoss).toBeGreaterThan(frontalLoss * 2);
  });

  it('unlocks level-up draft and surfaces weapon evolution when requirements are met', () => {
    expect(EVOLUTION_PAIRS).toHaveLength(4);
    const engine = new GameEngine(makeConfig());
    engine.state.weapons = [
      { id: 'pulse_repeater', baseId: 'pulse_repeater', level: MAX_ITEM_LEVEL, evolved: false, cooldownTimer: 0, damageDealt: 0 },
    ];
    engine.state.passives = [{ id: 'coolant_core', level: 1 }];

    const eligible = engine.getEligibleEvolutions();
    expect(eligible.some((p) => p.evolution === 'hyperion_gatling')).toBe(true);

    const choices = engine.buildUpgradeChoices(true);
    expect(choices).toHaveLength(3);
    expect(choices[0]?.isEvolution).toBe(true);
    expect(choices[0]?.id).toBe('hyperion_gatling');

    engine.state.choices = choices;
    engine.state.mode = 'levelup';
    expect(engine.chooseUpgrade(0)).toBe(true);
    expect(engine.state.mode).toBe('playing');
    expect(engine.state.weapons[0]?.id).toBe('hyperion_gatling');
    expect(engine.state.weapons[0]?.evolved).toBe(true);
  });

  it('stacks passive module bonuses properly', () => {
    const engine = new GameEngine(makeConfig());
    const baseHp = engine.state.stats.maxHp;
    const baseDmg = engine.state.stats.damageMult;
    const baseFire = engine.state.stats.fireRateMult;

    engine.state.passives.push(
      { id: 'nano_plating', level: 2 },
      { id: 'capacitor_bank', level: 2 },
      { id: 'coolant_core', level: 2 },
    );
    const upgraded = engine.computeStats(
      engine.state.pilotId,
      engine.state.metaLevels,
      engine.state.passives,
      0,
    );
    expect(upgraded.maxHp).toBe(baseHp + 44);
    expect(upgraded.damageMult).toBeCloseTo(baseDmg + 0.28, 4);
    expect(upgraded.fireRateMult).toBeCloseTo(baseFire + 0.24, 4);
    expect(PASSIVES).toHaveLength(6);
  });

  it('spawns named bosses at 90s intervals and transitions to Phase II under 55% HP', () => {
    const engine = new GameEngine(makeConfig());
    engine.state.elapsed = BOSS_INTERVAL - 0.01;
    engine.stepFixed(IDLE_INPUT);

    const boss = engine.state.enemies.find((e) => e.isBoss);
    expect(boss).toBeDefined();
    expect(boss?.kind).toBe(BOSSES[0]!.id);
    expect(boss?.phase).toBe(1);

    boss!.hp = boss!.maxHp * 0.4;
    engine.stepFixed(IDLE_INPUT);
    expect(boss?.phase).toBe(2);
  });

  it('triggers Victory at 5:00 and supports Continue Endless', () => {
    const engine = new GameEngine(makeConfig());
    engine.state.elapsed = SURVIVAL_GOAL - 0.01;
    engine.stepFixed(IDLE_INPUT);
    expect(engine.state.mode).toBe('victory');
    expect(engine.state.victoryTriggered).toBe(true);
    const shardsAtWin = engine.state.shardsEarned;
    expect(shardsAtWin).toBeGreaterThanOrEqual(60);

    engine.continueEndless();
    expect(engine.state.mode).toBe('playing');
    expect(engine.state.endlessMode).toBe(true);
    expect(engine.state.nextBossTime).toBeGreaterThan(engine.state.elapsed);
  });

  it('transitions to Game Over when player HP reaches zero', () => {
    const engine = new GameEngine(makeConfig());
    engine.state.player.invulnTimer = 0;
    engine.state.player.hp = 10;
    engine.damagePlayer(999);
    engine.stepFixed(IDLE_INPUT);
    expect(engine.state.mode).toBe('gameover');
    expect(engine.state.player.hp).toBe(0);
  });

  it('handles XP curve monotonically and levels up when picking up XP', () => {
    let prev = 0;
    for (let lv = 1; lv <= 20; lv++) {
      const need = xpNeededForLevel(lv);
      expect(need).toBeGreaterThan(prev);
      prev = need;
    }

    const engine = new GameEngine(makeConfig());
    engine.spawnPickup('xp_gold', engine.state.player.x, engine.state.player.y, 40);
    stepTicks(engine, 4);
    expect(engine.state.player.level).toBeGreaterThanOrEqual(2);
    expect(engine.state.mode).toBe('levelup');
    expect(engine.state.choices).toHaveLength(3);
  });

  it('validates meta-upgrade costs, purchases, pilot unlocks, and save sanitization', () => {
    let save = createDefaultSaveData();
    expect(META_UPGRADES).toHaveLength(6);
    expect(save.unlockedPilots).toEqual(['valkyrie', 'aegis', 'volt']);
    expect(canBuyMetaUpgrade(save, 'hull_armor')).toBe(false);

    const lv0Cost = getMetaUpgradeCost('hull_armor', 0);
    const lv1Cost = getMetaUpgradeCost('hull_armor', 1);
    expect(lv1Cost).toBeGreaterThan(lv0Cost);

    save.shards = 500;
    const upgraded = purchaseMetaUpgrade(save, 'hull_armor');
    expect(upgraded).not.toBeNull();
    expect(upgraded!.metaLevels.hull_armor).toBe(1);
    expect(upgraded!.shards).toBe(500 - lv0Cost);

    const unlocked = unlockPilot(upgraded!, 'solaris');
    expect(unlocked).not.toBeNull();
    expect(unlocked!.unlockedPilots).toContain('solaris');
    expect(unlocked!.selectedPilot).toBe('solaris');

    const bad = sanitizeSaveData({
      shards: -999,
      selectedPilot: 'not_a_real_pilot',
      selectedBiome: 'mars_lava',
      metaLevels: { hull_armor: 999, plasma_output: -5 },
    });
    expect(bad.shards).toBe(0);
    expect(bad.selectedPilot).toBe('valkyrie');
    expect(bad.selectedBiome).toBe('cobalt_deck');
    expect(bad.metaLevels.hull_armor).toBe(6);
    expect(bad.metaLevels.plasma_output).toBe(0);
  });

  it('maintains Tempest Ring bullet shredding evolution behavior', () => {
    const engine = new GameEngine(makeConfig());
    engine.state.enemies = [];
    engine.state.weapons = [
      { id: 'tempest_ring', baseId: 'orbit_blades', level: 5, evolved: true, cooldownTimer: 0, damageDealt: 0 },
    ];
    engine.state.player.orbitAngle = 0;
    const orbitR = 116 * engine.state.stats.areaMult;
    engine.state.projectiles.push({
      id: 9999,
      fromPlayer: false,
      kind: 'enemy_orb',
      x: orbitR,
      y: 0,
      vx: 0,
      vy: 0,
      prevX: orbitR,
      prevY: 0,
      radius: 8,
      damage: 15,
      pierce: 0,
      life: 5,
      maxLife: 5,
      color: '#ef4444',
      angle: 0,
      returning: false,
      returnDist: 0,
      travelled: 0,
      hitIds: [],
      slowAmount: 1,
      targetX: 0,
      targetY: 0,
      targetId: -1,
      isCluster: false,
      isEvolved: false,
      spin: 0,
    });
    engine.stepFixed(IDLE_INPUT);
    expect(engine.state.projectiles.filter((p) => !p.fromPlayer)).toHaveLength(0);
  });

  it('survives 10,000 high-intensity stress ticks with zero NaN or Infinity values', () => {
    const engine = new GameEngine(
      makeConfig({
        seed: 777888,
        pilotId: 'valkyrie',
        isDemo: true, // Keeps running endlessly with auto-upgrades & ult spam!
      }),
    );
    // Load up weapons & passives
    engine.addOrUpgradeWeapon('nova_mortar', true);
    engine.addOrUpgradeWeapon('rail_lance', true);
    engine.addOrUpgradeWeapon('cryo_drones', true);
    engine.addOrUpgradeWeapon('gravity_well', true);
    engine.addOrUpgradeWeapon('boomerang_chakram', true);

    for (let t = 0; t < 10_000; t++) {
      engine.stepFixed(IDLE_INPUT);
      if (t % 2500 === 0) {
        const s = engine.state;
        expect(Number.isFinite(s.player.x)).toBe(true);
        expect(Number.isFinite(s.player.y)).toBe(true);
        expect(Number.isFinite(s.player.hp)).toBe(true);
        expect(Number.isFinite(s.score)).toBe(true);
        expect(Number.isFinite(s.damageDealt)).toBe(true);
        for (const e of s.enemies) {
          expect(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp)).toBe(true);
        }
      }
    }
    expect(engine.state.elapsed).toBeGreaterThan(160);
    expect(engine.state.kills).toBeGreaterThan(20);
  });
});
