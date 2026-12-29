// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.
import { META_MAP, META_UPGRADES, PILOT_MAP, BIOME_MAP } from './catalog';
import type {
  BiomeId,
  MetaId,
  PilotId,
  SaveData,
} from './types';

export const SAVE_VERSION = 1;
export const DEFAULT_UNLOCKED_PILOTS: readonly PilotId[] = ['valkyrie', 'aegis', 'volt'];

export function createDefaultMetaLevels(): Record<MetaId, number> {
  return {
    hull_armor: 0,
    plasma_output: 0,
    thruster_tune: 0,
    magnet_array: 0,
    lucky_core: 0,
    shard_harvester: 0,
  };
}

export function createDefaultSaveData(): SaveData {
  return {
    version: SAVE_VERSION,
    shards: 0,
    metaLevels: createDefaultMetaLevels(),
    unlockedPilots: [...DEFAULT_UNLOCKED_PILOTS],
    selectedPilot: 'valkyrie',
    selectedBiome: 'cobalt_deck',
    bestTime: 0,
    bestKills: 0,
    bestScore: 0,
    muted: false,
    ambientOn: true,
    autoAim: true,
  };
}

/** Calculates Star Shard cost for the next level of a meta-upgrade (rounded to 5). */
export function getMetaUpgradeCost(id: MetaId, currentLevel: number): number {
  const def = META_MAP[id];
  if (currentLevel >= def.maxLevel) return Infinity;
  const raw = def.baseCost * Math.pow(def.costMult, currentLevel);
  return Math.max(5, Math.round(raw / 5) * 5);
}

/** Returns true if player can afford and hasn't maxed out the meta-upgrade. */
export function canBuyMetaUpgrade(save: SaveData, id: MetaId): boolean {
  const def = META_MAP[id];
  const lv = save.metaLevels[id] ?? 0;
  if (lv >= def.maxLevel) return false;
  return save.shards >= getMetaUpgradeCost(id, lv);
}

/** Pure purchase transition returning updated SaveData or null if invalid. */
export function purchaseMetaUpgrade(save: SaveData, id: MetaId): SaveData | null {
  if (!canBuyMetaUpgrade(save, id)) return null;
  const lv = save.metaLevels[id] ?? 0;
  const cost = getMetaUpgradeCost(id, lv);
  return {
    ...save,
    shards: save.shards - cost,
    metaLevels: {
      ...save.metaLevels,
      [id]: lv + 1,
    },
  };
}

/** Pure pilot unlock transition returning updated SaveData or null if invalid. */
export function unlockPilot(save: SaveData, pilotId: PilotId): SaveData | null {
  if (save.unlockedPilots.includes(pilotId)) return null;
  const def = PILOT_MAP[pilotId];
  if (save.shards < def.unlockCost) return null;
  return {
    ...save,
    shards: save.shards - def.unlockCost,
    unlockedPilots: [...save.unlockedPilots, pilotId],
    selectedPilot: pilotId,
  };
}

/** Validates and normalizes arbitrary deserialized JSON into safe SaveData. */
export function sanitizeSaveData(raw: unknown): SaveData {
  const fallback = createDefaultSaveData();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const metaLevels = createDefaultMetaLevels();
  if (obj.metaLevels && typeof obj.metaLevels === 'object') {
    const ml = obj.metaLevels as Record<string, unknown>;
    for (const def of META_UPGRADES) {
      const val = Number(ml[def.id]);
      if (Number.isFinite(val)) {
        metaLevels[def.id] = Math.max(0, Math.min(def.maxLevel, Math.floor(val)));
      }
    }
  }

  const unlockedSet = new Set<PilotId>(DEFAULT_UNLOCKED_PILOTS);
  if (Array.isArray(obj.unlockedPilots)) {
    for (const item of obj.unlockedPilots) {
      if (typeof item === 'string' && item in PILOT_MAP) {
        unlockedSet.add(item as PilotId);
      }
    }
  }
  const unlockedPilots = Array.from(unlockedSet);

  const selectedPilot =
    typeof obj.selectedPilot === 'string' &&
    obj.selectedPilot in PILOT_MAP &&
    unlockedSet.has(obj.selectedPilot as PilotId)
      ? (obj.selectedPilot as PilotId)
      : 'valkyrie';

  const selectedBiome =
    typeof obj.selectedBiome === 'string' && obj.selectedBiome in BIOME_MAP
      ? (obj.selectedBiome as BiomeId)
      : 'cobalt_deck';

  const nonNegInt = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  };
  const nonNegFloat = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  return {
    version: SAVE_VERSION,
    shards: nonNegInt(obj.shards),
    metaLevels,
    unlockedPilots,
    selectedPilot,
    selectedBiome,
    bestTime: nonNegFloat(obj.bestTime),
    bestKills: nonNegInt(obj.bestKills),
    bestScore: nonNegInt(obj.bestScore),
    muted: Boolean(obj.muted),
    ambientOn: obj.ambientOn === undefined ? true : Boolean(obj.ambientOn),
    autoAim: obj.autoAim === undefined ? true : Boolean(obj.autoAim),
  };
}
