// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.
import type { AnyWeaponId, MetaId, PassiveId, PilotId } from '../sim/types';

/** Crisp bespoke inline SVG icons for every pilot, weapon, passive, meta-upgrade, and HUD badge. */
export function getPilotIconSvg(id: PilotId, color: string): string {
  const shapes: Record<PilotId, string> = {
    valkyrie: `<path d="M16 3 L21 12 L29 24 L20 23 L18 28 L14 28 L12 23 L3 24 L11 12 Z" fill="${color}" stroke="#f8fafc" stroke-width="1.6" stroke-linejoin="round"/>`,
    aegis: `<path d="M16 3 L24 10 L28 21 L22 28 L10 28 L4 21 L8 10 Z" fill="${color}" stroke="#f8fafc" stroke-width="1.6" stroke-linejoin="round"/>`,
    volt: `<path d="M16 2 L20 13 L29 9 L24 27 L18 22 L16 29 L14 22 L8 27 L3 9 L12 13 Z" fill="${color}" stroke="#f8fafc" stroke-width="1.5" stroke-linejoin="round"/>`,
    solaris: `<path d="M11 3 L16 11 L21 3 L24 14 L29 25 L16 28 L3 25 L8 14 Z" fill="${color}" stroke="#f8fafc" stroke-width="1.6" stroke-linejoin="round"/>`,
    cryo: `<path d="M16 3 L28 10 L28 22 L16 29 L4 22 L4 10 Z" fill="${color}" stroke="#f8fafc" stroke-width="1.6" stroke-linejoin="round"/>`,
    nova: `<path d="M16 3 L22 11 L30 18 L24 27 L16 23 L8 27 L2 18 L10 11 Z" fill="${color}" stroke="#f8fafc" stroke-width="1.6" stroke-linejoin="round"/>`,
  };
  return `<svg viewBox="0 0 32 32" width="100%" height="100%" aria-hidden="true">${shapes[id]}<ellipse cx="16" cy="14" rx="2.6" ry="4.5" fill="#0f172a"/></svg>`;
}

export function getItemIconSvg(id: AnyWeaponId | PassiveId | MetaId | 'heal_shards', color: string): string {
  switch (id) {
    case 'pulse_repeater':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M6 22 L20 8 M12 24 L26 10" stroke="${color}" stroke-width="3.5" stroke-linecap="round"/><circle cx="22" cy="6" r="2.6" fill="#fff"/></svg>`;
    case 'hyperion_gatling':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M4 18 L26 6 M6 23 L28 11 M8 28 L29 17" stroke="${color}" stroke-width="3.2" stroke-linecap="round"/><path d="M18 6 L28 6 L24 16" fill="none" stroke="#fef08a" stroke-width="2"/></svg>`;
    case 'orbit_blades':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><circle cx="16" cy="16" r="10" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="5 4"/><path d="M16 3 L20 9 L16 12 L12 9 Z M16 29 L20 23 L16 20 L12 23 Z" fill="${color}"/></svg>`;
    case 'tempest_ring':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><circle cx="16" cy="16" r="9" fill="none" stroke="#fef3c7" stroke-width="2.5"/><path d="M16 2 L19 8 L26 6 L24 13 L30 16 L24 19 L26 26 L19 24 L16 30 L13 24 L6 26 L8 19 L2 16 L8 13 L6 6 L13 8 Z" fill="${color}" opacity="0.88"/><circle cx="16" cy="16" r="4.5" fill="#ef4444"/></svg>`;
    case 'arc_coil':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M18 3 L8 17 H15 L13 29 L24 14 H17 Z" fill="${color}" stroke="#ede9fe" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
    case 'mjolnir_relay':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M19 2 L6 16 H14 L10 30 L26 13 H17 Z" fill="${color}" stroke="#fef08a" stroke-width="1.5" stroke-linejoin="round"/><path d="M4 9 L9 12 M27 21 L22 18" stroke="#e0f2fe" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'nova_mortar':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><circle cx="16" cy="18" r="8" fill="${color}" stroke="#fef3c7" stroke-width="1.5"/><path d="M16 4 L18 10 M7 9 L11 13 M25 9 L21 13" stroke="#fde047" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    case 'supernova_barrage':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><circle cx="16" cy="16" r="11" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="4 3"/><circle cx="16" cy="16" r="6" fill="#fbbf24"/><circle cx="10" cy="10" r="2.5" fill="#fb7185"/><circle cx="22" cy="11" r="2.5" fill="#fb7185"/><circle cx="20" cy="23" r="2.5" fill="#fb7185"/></svg>`;
    case 'rail_lance':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><line x1="4" y1="28" x2="28" y2="4" stroke="${color}" stroke-width="6" stroke-linecap="round" opacity="0.5"/><line x1="4" y1="28" x2="28" y2="4" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'cryo_drones':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M16 4 L26 16 L16 28 L6 16 Z" fill="none" stroke="${color}" stroke-width="2.5"/><path d="M16 9 L21 16 L16 23 L11 16 Z" fill="${color}"/></svg>`;
    case 'gravity_well':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><circle cx="16" cy="16" r="4.5" fill="#1e1b4b" stroke="${color}" stroke-width="2"/><path d="M16 5 A11 11 0 0 1 27 16 M16 27 A11 11 0 0 1 5 16" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round"/></svg>`;
    case 'boomerang_chakram':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><circle cx="16" cy="16" r="10" fill="none" stroke="${color}" stroke-width="4"/><circle cx="16" cy="16" r="5" fill="none" stroke="#dcfce7" stroke-width="1.8"/></svg>`;
    case 'coolant_core':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M16 4 V28 M4 16 H28 M8 8 L24 24 M24 8 L8 24" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/><circle cx="16" cy="16" r="4" fill="#e0f2fe"/></svg>`;
    case 'servo_stabilizer':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><circle cx="16" cy="16" r="11" fill="none" stroke="${color}" stroke-width="2.4"/><circle cx="16" cy="16" r="4" fill="${color}"/><path d="M16 2 V7 M16 25 V30 M2 16 H7 M25 16 H30" stroke="${color}" stroke-width="2.4"/></svg>`;
    case 'capacitor_bank':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><rect x="8" y="6" width="16" height="22" rx="3" fill="none" stroke="${color}" stroke-width="2.4"/><rect x="12" y="11" width="8" height="12" rx="1.5" fill="${color}"/><path d="M12 3 H20" stroke="${color}" stroke-width="3" stroke-linecap="round"/></svg>`;
    case 'blast_optics':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><circle cx="16" cy="16" r="10" fill="none" stroke="${color}" stroke-width="2.4"/><circle cx="16" cy="16" r="3" fill="#fde047"/><path d="M16 3 V9 M16 23 V29 M3 16 H9 M23 16 H29" stroke="#fef3c7" stroke-width="2"/></svg>`;
    case 'magnet_halo':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M8 10 V17 A8 8 0 0 0 24 17 V10" fill="none" stroke="${color}" stroke-width="4.5" stroke-linecap="round"/><rect x="5" y="6" width="6" height="5" fill="#e2e8f0"/><rect x="21" y="6" width="6" height="5" fill="#e2e8f0"/></svg>`;
    case 'nano_plating':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M16 3 L27 8 V16 C27 22 22 27 16 29 C10 27 5 22 5 16 V8 Z" fill="none" stroke="${color}" stroke-width="2.5"/><path d="M16 11 V21 M11 16 H21" stroke="${color}" stroke-width="3" stroke-linecap="round"/></svg>`;
    case 'hull_armor':
      return getItemIconSvg('nano_plating', color);
    case 'plasma_output':
      return getItemIconSvg('capacitor_bank', color);
    case 'thruster_tune':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M16 4 L25 18 H19 L21 28 L16 23 L11 28 L13 18 H7 Z" fill="${color}"/></svg>`;
    case 'magnet_array':
      return getItemIconSvg('magnet_halo', color);
    case 'lucky_core':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M16 3 L20 12 L29 13 L22 19 L24 28 L16 23 L8 28 L10 19 L3 13 L12 12 Z" fill="${color}"/></svg>`;
    case 'shard_harvester':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M16 3 L25 16 L16 29 L7 16 Z" fill="${color}" stroke="#f5f3ff" stroke-width="1.6"/></svg>`;
    case 'heal_shards':
      return `<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M16 6 V26 M6 16 H26" stroke="${color}" stroke-width="5" stroke-linecap="round"/></svg>`;
  }
}

export const HUD_ICONS = {
  shard: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 2 L20 12 L12 22 L4 12 Z" fill="#a78bfa" stroke="#ede9fe" stroke-width="1.5"/></svg>`,
  skull: `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 3 C7 3 4 6.5 4 11 C4 14 5.5 16 7 17 V20 H17 V17 C18.5 16 20 14 20 11 C20 6.5 17 3 12 3 Z" fill="#f87171"/><circle cx="9.2" cy="11" r="1.7" fill="#0f172a"/><circle cx="14.8" cy="11" r="1.7" fill="#0f172a"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>`,
  play: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 4 L20 12 L6 20 Z" fill="currentColor"/></svg>`,
  soundOn: `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M4 9 H8 L13 5 V19 L8 15 H4 Z" fill="currentColor"/><path d="M16 9 A4 4 0 0 1 16 15 M18.5 6.5 A7.5 7.5 0 0 1 18.5 17.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M4 9 H8 L13 5 V19 L8 15 H4 Z" fill="currentColor"/><path d="M16 9 L21 15 M21 9 L16 15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  music: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 18 V6 L20 4 V16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="17.5" cy="16" r="2.5" fill="currentColor"/></svg>`,
  aim: `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2 V6 M12 18 V22 M2 12 H6 M18 12 H22" stroke="currentColor" stroke-width="2"/></svg>`,
  hangar: `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M3 10 L12 4 L21 10 V20 H15 V14 H9 V20 H3 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11 V8 A4 4 0 0 1 16 8 V11" fill="none" stroke="currentColor" stroke-width="2"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 4 H17 V9 A5 5 0 0 1 7 9 Z M12 14 V18 M8 20 H16" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/></svg>`,
};
