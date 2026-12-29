// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.
import { createDefaultSaveData, sanitizeSaveData } from './sim/meta';
import type { SaveData } from './sim/types';

const STORAGE_KEY = 'starfall_vanguard_save_v1';

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSaveData();
    return sanitizeSaveData(JSON.parse(raw));
  } catch {
    return createDefaultSaveData();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private mode failures
  }
}
