// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.
import type {
  BiomeDef,
  BiomeId,
  BossDef,
  BossId,
  EnemyDef,
  EnemyId,
  EvolutionId,
  MetaId,
  MetaUpgradeDef,
  PassiveDef,
  PassiveId,
  PilotDef,
  PilotId,
  WeaponDef,
  WeaponId,
  AnyWeaponId,
} from './types';
import { MAX_META_LEVEL } from './types';

export const PILOTS: readonly PilotDef[] = [
  {
    id: 'valkyrie',
    name: 'Valkyrie Striker',
    title: 'Interceptor Ace',
    accent: '#38bdf8',
    accentAlt: '#e0f2fe',
    hullColor: '#1e3a5f',
    unlockCost: 0,
    startWeapon: 'pulse_repeater',
    passiveLabel: '+12% Fire Rate • +8% Speed',
    ultName: 'Starfall Barrage',
    ultDesc: 'Launches 18 homing plasma missiles across the arena.',
    ultCooldown: 24,
    baseHp: 115,
    baseSpeed: 242,
    baseCrit: 0.1,
    baseArmor: 1,
    fireRateBonus: 0.12,
    damageBonus: 0,
    critDamageBonus: 0,
    dashCdMult: 1,
    areaBonus: 0,
    projSpeedBonus: 0.08,
    slowBonus: 0,
  },
  {
    id: 'aegis',
    name: 'Aegis Warden',
    title: 'Bastion Cruiser',
    accent: '#f59e0b',
    accentAlt: '#fef3c7',
    hullColor: '#3f3524',
    unlockCost: 0,
    startWeapon: 'orbit_blades',
    passiveLabel: '+35 Max HP • +3 Armor',
    ultName: 'Aegis Nova',
    ultDesc: '3s invulnerable dome that vaporizes bullets and pushes foes back.',
    ultCooldown: 26,
    baseHp: 150,
    baseSpeed: 218,
    baseCrit: 0.06,
    baseArmor: 4,
    fireRateBonus: 0,
    damageBonus: 0.05,
    critDamageBonus: 0,
    dashCdMult: 1.05,
    areaBonus: 0.1,
    projSpeedBonus: 0,
    slowBonus: 0,
  },
  {
    id: 'volt',
    name: 'Volt Phantom',
    title: 'Arc Skirmisher',
    accent: '#a78bfa',
    accentAlt: '#ede9fe',
    hullColor: '#2c254d',
    unlockCost: 0,
    startWeapon: 'arc_coil',
    passiveLabel: '+10% Crit • -15% Dash CD',
    ultName: 'Storm Blink',
    ultDesc: 'Chains 3 massive lightning surges with stun & overdrive haste.',
    ultCooldown: 22,
    baseHp: 105,
    baseSpeed: 252,
    baseCrit: 0.18,
    baseArmor: 0,
    fireRateBonus: 0.06,
    damageBonus: 0,
    critDamageBonus: 0.15,
    dashCdMult: 0.85,
    areaBonus: 0,
    projSpeedBonus: 0,
    slowBonus: 0,
  },
  {
    id: 'solaris',
    name: 'Solaris Lancer',
    title: 'Sunfire Gunship',
    accent: '#fb7185',
    accentAlt: '#ffe4e6',
    hullColor: '#4c1d2e',
    unlockCost: 140,
    startWeapon: 'rail_lance',
    passiveLabel: '+18% Damage • +25% Crit DMG',
    ultName: 'Solar Sweep',
    ultDesc: 'Twin sweeping golden orbital beams incinerate everything around you.',
    ultCooldown: 27,
    baseHp: 120,
    baseSpeed: 228,
    baseCrit: 0.12,
    baseArmor: 2,
    fireRateBonus: 0,
    damageBonus: 0.18,
    critDamageBonus: 0.25,
    dashCdMult: 1,
    areaBonus: 0.05,
    projSpeedBonus: 0.12,
    slowBonus: 0,
  },
  {
    id: 'cryo',
    name: 'Frost Sentinel',
    title: 'Glacier Frigate',
    accent: '#2dd4bf',
    accentAlt: '#ccfbf1',
    hullColor: '#153a3e',
    unlockCost: 240,
    startWeapon: 'cryo_drones',
    passiveLabel: '+20% Area • +25% Slow',
    ultName: 'Absolute Zero',
    ultDesc: 'Deep-freezes every enemy on screen for 3.5s and shatters weak foes.',
    ultCooldown: 25,
    baseHp: 130,
    baseSpeed: 226,
    baseCrit: 0.08,
    baseArmor: 2,
    fireRateBonus: 0.05,
    damageBonus: 0.05,
    critDamageBonus: 0,
    dashCdMult: 0.95,
    areaBonus: 0.2,
    projSpeedBonus: 0,
    slowBonus: 0.25,
  },
  {
    id: 'nova',
    name: 'Nova Architect',
    title: 'Siege Sovereign',
    accent: '#fb923c',
    accentAlt: '#ffedd5',
    hullColor: '#462617',
    unlockCost: 360,
    startWeapon: 'nova_mortar',
    passiveLabel: '+25% Area • +15% Proj Speed',
    ultName: 'Supernova Drop',
    ultDesc: 'Calls down 8 colossal orbital mortars leaving scorching burn zones.',
    ultCooldown: 28,
    baseHp: 125,
    baseSpeed: 220,
    baseCrit: 0.1,
    baseArmor: 2,
    fireRateBonus: 0.04,
    damageBonus: 0.1,
    critDamageBonus: 0.1,
    dashCdMult: 1,
    areaBonus: 0.25,
    projSpeedBonus: 0.15,
    slowBonus: 0,
  },
];

export const PILOT_MAP: Record<PilotId, PilotDef> = Object.fromEntries(
  PILOTS.map((p) => [p.id, p]),
) as Record<PilotId, PilotDef>;

export const BASE_WEAPONS: readonly WeaponDef[] = [
  {
    id: 'pulse_repeater',
    baseId: 'pulse_repeater',
    name: 'Pulse Repeater',
    shortDesc: 'Rapid auto-aimed plasma bolts with reliable burst.',
    color: '#38bdf8',
    isEvolution: false,
    evolvesTo: 'hyperion_gatling',
    requiresPassive: 'coolant_core',
  },
  {
    id: 'orbit_blades',
    baseId: 'orbit_blades',
    name: 'Orbit Blades',
    shortDesc: 'Spinning energy glaives circling your hull.',
    color: '#f59e0b',
    isEvolution: false,
    evolvesTo: 'tempest_ring',
    requiresPassive: 'servo_stabilizer',
  },
  {
    id: 'arc_coil',
    baseId: 'arc_coil',
    name: 'Arc Coil',
    shortDesc: 'Chain lightning leaping between nearby foes.',
    color: '#a78bfa',
    isEvolution: false,
    evolvesTo: 'mjolnir_relay',
    requiresPassive: 'capacitor_bank',
  },
  {
    id: 'nova_mortar',
    baseId: 'nova_mortar',
    name: 'Nova Mortar',
    shortDesc: 'Lobbed explosive shells with wide shockwaves.',
    color: '#fb923c',
    isEvolution: false,
    evolvesTo: 'supernova_barrage',
    requiresPassive: 'blast_optics',
  },
  {
    id: 'rail_lance',
    baseId: 'rail_lance',
    name: 'Rail Lance',
    shortDesc: 'Piercing sniper beam locked onto the strongest foe.',
    color: '#fb7185',
    isEvolution: false,
  },
  {
    id: 'cryo_drones',
    baseId: 'cryo_drones',
    name: 'Cryo Drones',
    shortDesc: 'Autonomous wingmen firing slowing frost needles.',
    color: '#2dd4bf',
    isEvolution: false,
  },
  {
    id: 'gravity_well',
    baseId: 'gravity_well',
    name: 'Gravity Well',
    shortDesc: 'Conjures a vortex pulling enemies in and crushing them.',
    color: '#c084fc',
    isEvolution: false,
  },
  {
    id: 'boomerang_chakram',
    baseId: 'boomerang_chakram',
    name: 'Chakram',
    shortDesc: 'Returns to you, slicing through targets both ways.',
    color: '#4ade80',
    isEvolution: false,
  },
];

export const EVOLUTION_WEAPONS: readonly WeaponDef[] = [
  {
    id: 'hyperion_gatling',
    baseId: 'pulse_repeater',
    name: 'Hyperion Gatling',
    shortDesc: 'EVOLVED: Tri-stream piercing hyper-plasma barrage.',
    color: '#7dd3fc',
    isEvolution: true,
    evolvedFrom: 'pulse_repeater',
    requiresPassive: 'coolant_core',
  },
  {
    id: 'tempest_ring',
    baseId: 'orbit_blades',
    name: 'Tempest Ring',
    shortDesc: 'EVOLVED: 6 flaming energy saws that shred enemy bullets!',
    color: '#fbbf24',
    isEvolution: true,
    evolvedFrom: 'orbit_blades',
    requiresPassive: 'servo_stabilizer',
  },
  {
    id: 'mjolnir_relay',
    baseId: 'arc_coil',
    name: 'Mjolnir Relay',
    shortDesc: 'EVOLVED: Twin storm forks with heavy stun arcs.',
    color: '#c4b5fd',
    isEvolution: true,
    evolvedFrom: 'arc_coil',
    requiresPassive: 'capacitor_bank',
  },
  {
    id: 'supernova_barrage',
    baseId: 'nova_mortar',
    name: 'Supernova Barrage',
    shortDesc: 'EVOLVED: Cluster shells leaving scorching burn zones.',
    color: '#fdba74',
    isEvolution: true,
    evolvedFrom: 'nova_mortar',
    requiresPassive: 'blast_optics',
  },
];

export const ALL_WEAPONS: readonly WeaponDef[] = [...BASE_WEAPONS, ...EVOLUTION_WEAPONS];

export const WEAPON_MAP: Record<AnyWeaponId, WeaponDef> = Object.fromEntries(
  ALL_WEAPONS.map((w) => [w.id, w]),
) as Record<AnyWeaponId, WeaponDef>;

export const EVOLUTION_PAIRS: readonly {
  weapon: WeaponId;
  passive: PassiveId;
  evolution: EvolutionId;
}[] = [
  { weapon: 'pulse_repeater', passive: 'coolant_core', evolution: 'hyperion_gatling' },
  { weapon: 'orbit_blades', passive: 'servo_stabilizer', evolution: 'tempest_ring' },
  { weapon: 'arc_coil', passive: 'capacitor_bank', evolution: 'mjolnir_relay' },
  { weapon: 'nova_mortar', passive: 'blast_optics', evolution: 'supernova_barrage' },
];

export const PASSIVES: readonly PassiveDef[] = [
  {
    id: 'coolant_core',
    name: 'Coolant Core',
    shortDesc: 'Increases attack speed across all weapons.',
    color: '#38bdf8',
    statPerLevel: '+12% Fire Rate',
  },
  {
    id: 'servo_stabilizer',
    name: 'Servo Stabilizer',
    shortDesc: 'Expands blast/orbit area and projectile velocity.',
    color: '#f59e0b',
    statPerLevel: '+12% Area • +10% Speed',
  },
  {
    id: 'capacitor_bank',
    name: 'Capacitor Bank',
    shortDesc: 'Overcharges output of every active weapon.',
    color: '#a78bfa',
    statPerLevel: '+14% Damage',
  },
  {
    id: 'blast_optics',
    name: 'Blast Optics',
    shortDesc: 'Boosts critical strike chance and multiplier.',
    color: '#fb7185',
    statPerLevel: '+6% Crit • +18% Crit DMG',
  },
  {
    id: 'magnet_halo',
    name: 'Magnet Halo',
    shortDesc: 'Widens pickup pull radius and thruster speed.',
    color: '#4ade80',
    statPerLevel: '+28% Range • +6% Speed',
  },
  {
    id: 'nano_plating',
    name: 'Nano Plating',
    shortDesc: 'Reinforces hull integrity and restores HP/s.',
    color: '#2dd4bf',
    statPerLevel: '+22 HP • +0.7 HP/s',
  },
];

export const PASSIVE_MAP: Record<PassiveId, PassiveDef> = Object.fromEntries(
  PASSIVES.map((p) => [p.id, p]),
) as Record<PassiveId, PassiveDef>;

export const BIOMES: readonly BiomeDef[] = [
  {
    id: 'cobalt_deck',
    name: 'Cobalt Deck',
    subtitle: 'Orbital Hangar Platform',
    floorBase: '#1b2b45',
    floorPanel: '#223554',
    floorGroove: '#111c2f',
    floorBevel: '#334d76',
    accent: '#38bdf8',
    accentSoft: 'rgba(56, 189, 248, 0.2)',
    hazardColor: '#e5a336',
    conduitColor: '#38bdf8',
    spaceTop: '#0d192c',
    spaceBottom: '#162742',
    nebulaA: 'rgba(56, 189, 248, 0.14)',
    nebulaB: 'rgba(245, 158, 11, 0.1)',
    particleColor: 'rgba(186, 230, 253, 0.55)',
  },
  {
    id: 'solaris_foundry',
    name: 'Solaris Foundry',
    subtitle: 'Molten Sun-Forge Ring',
    floorBase: '#2d2022',
    floorPanel: '#392829',
    floorGroove: '#1c1214',
    floorBevel: '#563c37',
    accent: '#fb923c',
    accentSoft: 'rgba(251, 146, 60, 0.22)',
    hazardColor: '#f59e0b',
    conduitColor: '#f97316',
    spaceTop: '#1a0f14',
    spaceBottom: '#2b1817',
    nebulaA: 'rgba(249, 115, 22, 0.16)',
    nebulaB: 'rgba(244, 63, 94, 0.12)',
    particleColor: 'rgba(253, 186, 116, 0.65)',
  },
  {
    id: 'glacier_relay',
    name: 'Glacier Relay',
    subtitle: 'Arctic Research Station',
    floorBase: '#18303f',
    floorPanel: '#203f52',
    floorGroove: '#10212c',
    floorBevel: '#34637d',
    accent: '#67e8f9',
    accentSoft: 'rgba(103, 232, 249, 0.2)',
    hazardColor: '#e0f2fe',
    conduitColor: '#2dd4bf',
    spaceTop: '#0a1f2c',
    spaceBottom: '#153447',
    nebulaA: 'rgba(45, 212, 191, 0.16)',
    nebulaB: 'rgba(129, 140, 248, 0.12)',
    particleColor: 'rgba(224, 242, 254, 0.65)',
  },
];

export const BIOME_MAP: Record<BiomeId, BiomeDef> = Object.fromEntries(
  BIOMES.map((b) => [b.id, b]),
) as Record<BiomeId, BiomeDef>;

export const ENEMIES: readonly EnemyDef[] = [
  {
    id: 'skitter_drone',
    name: 'Skitter Drone',
    radius: 14,
    hp: 24,
    speed: 118,
    damage: 9,
    xp: 2,
    color: '#ef4444',
    coreColor: '#fca5a5',
    score: 20,
    minTime: 0,
  },
  {
    id: 'hex_brute',
    name: 'Hex Brute',
    radius: 23,
    hp: 78,
    speed: 68,
    damage: 16,
    xp: 5,
    color: '#f97316',
    coreColor: '#fed7aa',
    score: 48,
    minTime: 10,
  },
  {
    id: 'dart_wasp',
    name: 'Dart Wasp',
    radius: 15,
    hp: 32,
    speed: 104,
    damage: 13,
    xp: 3,
    color: '#eab308',
    coreColor: '#fef08a',
    score: 36,
    minTime: 18,
  },
  {
    id: 'spire_turret',
    name: 'Spire Turret',
    radius: 18,
    hp: 46,
    speed: 72,
    damage: 12,
    xp: 4,
    color: '#ec4899',
    coreColor: '#fbcfe8',
    score: 45,
    minTime: 28,
  },
  {
    id: 'splitter_cube',
    name: 'Splitter Cube',
    radius: 20,
    hp: 54,
    speed: 82,
    damage: 12,
    xp: 4,
    color: '#a855f7',
    coreColor: '#e9d5ff',
    score: 50,
    minTime: 40,
  },
  {
    id: 'shieldbearer',
    name: 'Shieldbearer',
    radius: 21,
    hp: 84,
    speed: 74,
    damage: 15,
    xp: 6,
    color: '#06b6d4',
    coreColor: '#cffafe',
    score: 64,
    minTime: 55,
  },
  {
    id: 'charger_ram',
    name: 'Charger Ram',
    radius: 20,
    hp: 68,
    speed: 90,
    damage: 20,
    xp: 5,
    color: '#f43f5e',
    coreColor: '#fecdd3',
    score: 60,
    minTime: 72,
  },
  {
    id: 'bomber_mite',
    name: 'Bomber Mite',
    radius: 16,
    hp: 30,
    speed: 128,
    damage: 14,
    xp: 4,
    color: '#fb923c',
    coreColor: '#fef3c7',
    score: 42,
    minTime: 35,
  },
];

export const ENEMY_MAP: Record<EnemyId, EnemyDef> = Object.fromEntries(
  ENEMIES.map((e) => [e.id, e]),
) as Record<EnemyId, EnemyDef>;

export const BOSSES: readonly BossDef[] = [
  {
    id: 'iron_warden',
    name: 'IRON WARDEN',
    title: 'Laser Bastion',
    radius: 48,
    baseHp: 1450,
    speed: 62,
    damage: 24,
    color: '#f59e0b',
    accent: '#ef4444',
    score: 1200,
  },
  {
    id: 'vortex_weaver',
    name: 'VORTEX WEAVER',
    title: 'Singularity Choir',
    radius: 50,
    baseHp: 2400,
    speed: 70,
    damage: 26,
    color: '#a855f7',
    accent: '#38bdf8',
    score: 2000,
  },
  {
    id: 'solar_leviathan',
    name: 'SOLAR LEVIATHAN',
    title: 'Helios Dreadnought',
    radius: 56,
    baseHp: 3800,
    speed: 66,
    damage: 30,
    color: '#fb7185',
    accent: '#fbbf24',
    score: 3200,
  },
];

export const BOSS_MAP: Record<BossId, BossDef> = Object.fromEntries(
  BOSSES.map((b) => [b.id, b]),
) as Record<BossId, BossDef>;

export const META_UPGRADES: readonly MetaUpgradeDef[] = [
  {
    id: 'hull_armor',
    name: 'Hull Armor',
    shortDesc: 'Increases starting max HP.',
    baseCost: 25,
    costMult: 1.55,
    maxLevel: MAX_META_LEVEL,
    color: '#2dd4bf',
    formatBonus: (lv) => `+${lv * 14} HP`,
  },
  {
    id: 'plasma_output',
    name: 'Plasma Output',
    shortDesc: 'Amplifies all weapon damage.',
    baseCost: 30,
    costMult: 1.6,
    maxLevel: MAX_META_LEVEL,
    color: '#fb7185',
    formatBonus: (lv) => `+${lv * 6}% DMG`,
  },
  {
    id: 'thruster_tune',
    name: 'Thruster Tune',
    shortDesc: 'Improves speed & dash cooldown.',
    baseCost: 25,
    costMult: 1.55,
    maxLevel: MAX_META_LEVEL,
    color: '#38bdf8',
    formatBonus: (lv) => `+${lv * 4}% SPD • -${lv * 4}% CD`,
  },
  {
    id: 'magnet_array',
    name: 'Magnet Array',
    shortDesc: 'Expands XP & shard pull range.',
    baseCost: 20,
    costMult: 1.5,
    maxLevel: MAX_META_LEVEL,
    color: '#4ade80',
    formatBonus: (lv) => `+${lv * 18}% RNG`,
  },
  {
    id: 'lucky_core',
    name: 'Lucky Core',
    shortDesc: 'Boosts crit chance & crit damage.',
    baseCost: 35,
    costMult: 1.6,
    maxLevel: MAX_META_LEVEL,
    color: '#f59e0b',
    formatBonus: (lv) => `+${lv * 3}% CRIT • +${lv * 10}% DMG`,
  },
  {
    id: 'shard_harvester',
    name: 'Shard Harvester',
    shortDesc: 'Earn extra Star Shards every run.',
    baseCost: 30,
    costMult: 1.65,
    maxLevel: MAX_META_LEVEL,
    color: '#a78bfa',
    formatBonus: (lv) => `+${lv * 15}% SHARDS`,
  },
];

export const META_MAP: Record<MetaId, MetaUpgradeDef> = Object.fromEntries(
  META_UPGRADES.map((m) => [m.id, m]),
) as Record<MetaId, MetaUpgradeDef>;

/** Returns crisp stat delta summary for weapon level upgrade cards. */
export function getWeaponLevelDiff(id: AnyWeaponId, nextLevel: number): string {
  const prev = Math.max(0, nextLevel - 1);
  if (id === 'hyperion_gatling') return '3x piercing hyper-bolts • +45% fire rate';
  if (id === 'tempest_ring') return '6 flaming saws • destroys enemy bullets';
  if (id === 'mjolnir_relay') return 'Twin 7-chain storms • stuns foes 0.55s';
  if (id === 'supernova_barrage') return '3 cluster shells • scorching burn zones';

  if (prev === 0) {
    switch (id) {
      case 'pulse_repeater':
        return 'DMG 16 • 1 bolt • rapid cadence';
      case 'orbit_blades':
        return 'DMG 18 • 2 orbiting blades';
      case 'arc_coil':
        return 'DMG 22 • chains to 3 foes';
      case 'nova_mortar':
        return 'DMG 44 • blast radius 78';
      case 'rail_lance':
        return 'DMG 54 • full-pierce sniper beam';
      case 'cryo_drones':
        return 'DMG 13 • 2 frost drones • 30% slow';
      case 'gravity_well':
        return 'DMG 12/tick • vortex radius 112';
      case 'boomerang_chakram':
        return 'DMG 24 • pierces both ways';
    }
  }

  switch (id) {
    case 'pulse_repeater':
      return nextLevel === 3 || nextLevel === 5
        ? `DMG +5 • +1 bolt • faster cadence`
        : `DMG +6 • +10% fire rate`;
    case 'orbit_blades':
      return `DMG +6 • +1 blade • faster spin`;
    case 'arc_coil':
      return `DMG +8 • +1 chain jump • +range`;
    case 'nova_mortar':
      return nextLevel === 4
        ? `DMG +14 • +1 shell • +18% blast`
        : `DMG +14 • +14% blast radius`;
    case 'rail_lance':
      return nextLevel === 4
        ? `DMG +20 • twin lance • faster charge`
        : `DMG +22 • wider beam • faster charge`;
    case 'cryo_drones':
      return `DMG +5 • ${nextLevel % 2 === 1 ? '+1 drone • ' : ''}+6% slow`;
    case 'gravity_well':
      return `DMG +5/tick • +18% radius • +pull`;
    case 'boomerang_chakram':
      return `DMG +8 • ${nextLevel === 3 || nextLevel === 5 ? '+1 chakram • ' : ''}+range`;
    default:
      return 'Upgraded output';
  }
}

export function getPassiveLevelDiff(id: PassiveId, nextLevel: number): string {
  const def = PASSIVE_MAP[id];
  return `Lv ${nextLevel}: ${def.statPerLevel}`;
}
