// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

export const FIXED_DT = 1 / 60;
export const MAX_ACCUMULATED_DT = 0.05;
export const ARENA_RADIUS = 1650;
export const SURVIVAL_GOAL = 300; // 5:00 survival run
export const BOSS_INTERVAL = 90; // 1:30, 3:00, 4:30 (+ endless every 90s)
export const MAX_WEAPON_SLOTS = 6;
export const MAX_PASSIVE_SLOTS = 6;
export const MAX_ITEM_LEVEL = 5;
export const MAX_META_LEVEL = 6;

export const MAX_ENEMIES = 320;
export const MAX_PLAYER_PROJECTILES = 550;
export const MAX_ENEMY_PROJECTILES = 360;
export const MAX_XP_SHARDS = 320;
export const MAX_PICKUPS = 40;
export const MAX_DAMAGE_NUMBERS = 220;
export const MAX_PARTICLES = 420;

export type PilotId = 'valkyrie' | 'aegis' | 'volt' | 'solaris' | 'cryo' | 'nova';

export type WeaponId =
  | 'pulse_repeater'
  | 'orbit_blades'
  | 'arc_coil'
  | 'nova_mortar'
  | 'rail_lance'
  | 'cryo_drones'
  | 'gravity_well'
  | 'boomerang_chakram';

export type EvolutionId =
  | 'hyperion_gatling'
  | 'tempest_ring'
  | 'mjolnir_relay'
  | 'supernova_barrage';

export type AnyWeaponId = WeaponId | EvolutionId;

export type PassiveId =
  | 'coolant_core'
  | 'servo_stabilizer'
  | 'capacitor_bank'
  | 'blast_optics'
  | 'magnet_halo'
  | 'nano_plating';

export type BiomeId = 'cobalt_deck' | 'solaris_foundry' | 'glacier_relay';

export type EnemyId =
  | 'skitter_drone'
  | 'hex_brute'
  | 'dart_wasp'
  | 'spire_turret'
  | 'splitter_cube'
  | 'shieldbearer'
  | 'charger_ram'
  | 'bomber_mite';

export type BossId = 'iron_warden' | 'vortex_weaver' | 'solar_leviathan';

export type MetaId =
  | 'hull_armor'
  | 'plasma_output'
  | 'thruster_tune'
  | 'magnet_array'
  | 'lucky_core'
  | 'shard_harvester';

export type GameMode = 'title' | 'playing' | 'levelup' | 'paused' | 'victory' | 'gameover';

export type PickupKind = 'xp_cyan' | 'xp_emerald' | 'xp_gold' | 'medkit' | 'magnet' | 'bomb' | 'chest';

export type HazardKind =
  | 'mortar_telegraph'
  | 'burn_zone'
  | 'gravity_well'
  | 'bomb_ring'
  | 'shockwave'
  | 'boss_slam'
  | 'aegis_dome'
  | 'solar_beam';

export interface Vec2 {
  x: number;
  y: number;
}

export interface InputState {
  moveX: number;
  moveY: number;
  aimX: number; // world-space aim target X (used when autoAim is false)
  aimY: number; // world-space aim target Y
  dashPressed: boolean;
  ultPressed: boolean;
}

export interface PilotDef {
  id: PilotId;
  name: string;
  title: string;
  accent: string;
  accentAlt: string;
  hullColor: string;
  unlockCost: number;
  startWeapon: WeaponId;
  passiveLabel: string;
  ultName: string;
  ultDesc: string;
  ultCooldown: number;
  baseHp: number;
  baseSpeed: number;
  baseCrit: number;
  baseArmor: number;
  fireRateBonus: number;
  damageBonus: number;
  critDamageBonus: number;
  dashCdMult: number;
  areaBonus: number;
  projSpeedBonus: number;
  slowBonus: number;
}

export interface WeaponDef {
  id: AnyWeaponId;
  baseId: WeaponId;
  name: string;
  shortDesc: string;
  color: string;
  isEvolution: boolean;
  evolvedFrom?: WeaponId;
  requiresPassive?: PassiveId;
  evolvesTo?: EvolutionId;
}

export interface PassiveDef {
  id: PassiveId;
  name: string;
  shortDesc: string;
  color: string;
  statPerLevel: string;
}

export interface BiomeDef {
  id: BiomeId;
  name: string;
  subtitle: string;
  floorBase: string;
  floorPanel: string;
  floorGroove: string;
  floorBevel: string;
  accent: string;
  accentSoft: string;
  hazardColor: string;
  conduitColor: string;
  spaceTop: string;
  spaceBottom: string;
  nebulaA: string;
  nebulaB: string;
  particleColor: string;
}

export interface EnemyDef {
  id: EnemyId;
  name: string;
  radius: number;
  hp: number;
  speed: number;
  damage: number;
  xp: number;
  color: string;
  coreColor: string;
  score: number;
  minTime: number;
}

export interface BossDef {
  id: BossId;
  name: string;
  title: string;
  radius: number;
  baseHp: number;
  speed: number;
  damage: number;
  color: string;
  accent: string;
  score: number;
}

export interface MetaUpgradeDef {
  id: MetaId;
  name: string;
  shortDesc: string;
  baseCost: number;
  costMult: number;
  maxLevel: number;
  color: string;
  formatBonus: (level: number) => string;
}

export interface SaveData {
  version: number;
  shards: number;
  metaLevels: Record<MetaId, number>;
  unlockedPilots: PilotId[];
  selectedPilot: PilotId;
  selectedBiome: BiomeId;
  bestTime: number;
  bestKills: number;
  bestScore: number;
  muted: boolean;
  ambientOn: boolean;
  autoAim: boolean;
}

export interface ComputedStats {
  maxHp: number;
  regen: number;
  armor: number;
  moveSpeed: number;
  damageMult: number;
  fireRateMult: number;
  areaMult: number;
  projSpeedMult: number;
  critChance: number;
  critDamage: number;
  pickupRange: number;
  dashCooldown: number;
  shardMult: number;
  slowMult: number;
}

export interface OwnedWeapon {
  id: AnyWeaponId;
  baseId: WeaponId;
  level: number;
  evolved: boolean;
  cooldownTimer: number;
  damageDealt: number;
}

export interface OwnedPassive {
  id: PassiveId;
  level: number;
}

export interface Afterimage {
  x: number;
  y: number;
  angle: number;
  alpha: number;
  color: string;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  invulnTimer: number;
  hitFlash: number;
  dashTimer: number;
  dashCooldownTimer: number;
  dashDirX: number;
  dashDirY: number;
  ultCooldownTimer: number;
  ultActiveTimer: number;
  ultType: PilotId | null;
  ultAngle: number;
  aegisShieldActive: boolean;
  orbitAngle: number;
  droneAngle: number;
  droneCooldown: number;
  overdriveTimer: number;
  thrustIntensity: number;
  afterimages: Afterimage[];
}

export interface EnemyEntity {
  id: number;
  kind: EnemyId | BossId;
  isBoss: boolean;
  isElite: boolean;
  isMini: boolean;
  bossIndex: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xp: number;
  score: number;
  hitFlash: number;
  slowTimer: number;
  slowFactor: number;
  stunTimer: number;
  burnTimer: number;
  burnDps: number;
  // Archetype AI fields
  aiState: number; // 0 = chase, 1 = telegraph, 2 = active action, 3 = cooldown
  aiTimer: number;
  aiCooldown: number;
  aimAngle: number;
  targetX: number;
  targetY: number;
  phase: number;
  spokeAngle: number;
  shieldDir: number;
  hasShield: boolean;
  pulse: number;
}

export interface ProjectileEntity {
  id: number;
  fromPlayer: boolean;
  kind:
    | 'bolt'
    | 'hyperion'
    | 'mortar'
    | 'ice'
    | 'chakram'
    | 'missile'
    | 'enemy_orb'
    | 'enemy_spiral'
    | 'enemy_dart';
  x: number;
  y: number;
  vx: number;
  vy: number;
  prevX: number;
  prevY: number;
  radius: number;
  damage: number;
  pierce: number;
  life: number;
  maxLife: number;
  color: string;
  angle: number;
  returning: boolean;
  returnDist: number;
  travelled: number;
  hitIds: number[];
  slowAmount: number;
  targetX: number;
  targetY: number;
  targetId: number;
  isCluster: boolean;
  isEvolved: boolean;
  spin: number;
  weaponId?: AnyWeaponId;
}

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  magnetized: boolean;
  age: number;
}

export interface HazardZone {
  id: number;
  kind: HazardKind;
  fromPlayer: boolean;
  x: number;
  y: number;
  radius: number;
  targetRadius: number;
  timer: number;
  duration: number;
  tickTimer: number;
  damage: number;
  color: string;
  angle: number;
  isEvolved: boolean;
  weaponId?: AnyWeaponId;
}

export interface BeamEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface LightningArc {
  points: Vec2[];
  color: string;
  width: number;
  timer: number;
  maxTimer: number;
}

export interface DamageNumber {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  crit: boolean;
  life: number;
  maxLife: number;
  scale: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  ring: boolean;
}

export interface UpgradeChoice {
  kind: 'weapon' | 'passive' | 'evolution' | 'heal_shards';
  id: AnyWeaponId | PassiveId | 'heal_shards';
  name: string;
  description: string;
  statDiff: string;
  color: string;
  currentLevel: number;
  nextLevel: number;
  isNew: boolean;
  isEvolution: boolean;
  fromWeapon?: WeaponId;
  requiresPassive?: PassiveId;
}

export interface BannerNotice {
  text: string;
  subtext?: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface RunSummary {
  time: number;
  level: number;
  kills: number;
  elitesKilled: number;
  bossesKilled: number;
  damageDealt: number;
  shardsEarned: number;
  score: number;
  victory: boolean;
  endless: boolean;
  pilotId: PilotId;
  biomeId: BiomeId;
  weapons: Array<{ id: AnyWeaponId; level: number; evolved: boolean; damageDealt: number }>;
}

export type SimEvent =
  | { type: 'shoot'; weapon: AnyWeaponId | 'ult' }
  | { type: 'hit'; crit: boolean }
  | { type: 'zap' }
  | { type: 'explosion'; large: boolean }
  | { type: 'xp'; streak: number }
  | { type: 'pickup'; kind: PickupKind }
  | { type: 'levelup' }
  | { type: 'evolution'; weaponName: string }
  | { type: 'dash' }
  | { type: 'ult'; pilot: PilotId }
  | { type: 'boss_spawn'; name: string }
  | { type: 'boss_kill'; name: string }
  | { type: 'player_hit' }
  | { type: 'victory' }
  | { type: 'gameover' }
  | { type: 'banner'; text: string; subtext?: string; color: string };

export interface SimConfig {
  seed: number;
  pilotId: PilotId;
  biomeId: BiomeId;
  metaLevels: Record<MetaId, number>;
  autoAim: boolean;
  isDemo?: boolean;
}

export interface GameState {
  mode: GameMode;
  isDemo: boolean;
  pilotId: PilotId;
  biomeId: BiomeId;
  autoAim: boolean;
  elapsed: number;
  waveIndex: number;
  endlessMode: boolean;
  victoryTriggered: boolean;
  bossesSpawned: number;
  nextBossTime: number;
  nextEliteTime: number;
  spawnTimer: number;
  score: number;
  kills: number;
  elitesKilled: number;
  bossesKilled: number;
  damageDealt: number;
  shardsEarned: number;
  xpStreak: number;
  xpStreakTimer: number;
  hitstopTimer: number;
  shake: number;
  cameraX: number;
  cameraY: number;
  pointerX: number;
  pointerY: number;
  pendingLevelUps: number;
  pendingChestChoice: boolean;
  choices: UpgradeChoice[];
  banner: BannerNotice | null;
  player: PlayerState;
  stats: ComputedStats;
  weapons: OwnedWeapon[];
  passives: OwnedPassive[];
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  pickups: PickupEntity[];
  hazards: HazardZone[];
  beams: BeamEffect[];
  lightningArcs: LightningArc[];
  damageNumbers: DamageNumber[];
  particles: Particle[];
  events: SimEvent[];
  metaLevels: Record<MetaId, number>;
  nextEntityId: number;
  accumulator: number;
  ultStormTicks: number;
  ultStormTimer: number;
}
