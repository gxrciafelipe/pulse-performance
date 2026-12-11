/**
 * Heart rate zone definitions.
 *
 * Zones are integer percentages of the session max HR, per steps.md:
 *   below: < 50%
 *   Z1: 50 – <60%
 *   Z2: 60 – <70%
 *   Z3: 70 – <80%
 *   Z4: 80 – <90%
 *   Z5: >= 90% (no upper bound; BPM above max HR is never clamped)
 *
 * Boundaries are compared with integer arithmetic (bpm * 100 vs pct * maxHr)
 * so exact boundaries such as 117 bpm at max 195 (= 60%) are not subject to
 * floating-point rounding.
 *
 * Configurable experimental conventions, not clinical limits.
 */

import type { ZoneLabel } from './types';

export interface ZoneDefinition {
  label: ZoneLabel;
  /** Lower bound, percent of max HR (inclusive) */
  minPct: number;
  /** Upper bound, percent of max HR (exclusive); null = unbounded */
  maxPct: number | null;
  color: string;
  name: string;
}

export const ZONE_DEFINITIONS: readonly ZoneDefinition[] = [
  { label: 'below', minPct: 0,  maxPct: 50,   color: '#94A3B8', name: 'Below Z1' },
  { label: 'Z1',    minPct: 50, maxPct: 60,   color: '#42E8B4', name: 'Zone 1' },
  { label: 'Z2',    minPct: 60, maxPct: 70,   color: '#38BDF8', name: 'Zone 2' },
  { label: 'Z3',    minPct: 70, maxPct: 80,   color: '#FBBF24', name: 'Zone 3' },
  { label: 'Z4',    minPct: 80, maxPct: 90,   color: '#F97316', name: 'Zone 4' },
  { label: 'Z5',    minPct: 90, maxPct: null, color: '#FF5468', name: 'Zone 5' },
];

export function isValidMaxHr(maxHr: number): boolean {
  return Number.isFinite(maxHr) && maxHr > 0;
}

/**
 * Returns the zone label for a BPM and max HR.
 * Returns null if bpm is null, non-positive or non-finite (0 BPM is never a real
 * value), or max HR is invalid.
 */
export function getZoneForBpm(bpm: number | null, maxHr: number): ZoneLabel | null {
  if (bpm === null || !Number.isFinite(bpm) || bpm <= 0 || !isValidMaxHr(maxHr)) return null;
  const scaled = bpm * 100;
  for (const zone of ZONE_DEFINITIONS) {
    const aboveMin = scaled >= zone.minPct * maxHr;
    const belowMax = zone.maxPct === null || scaled < zone.maxPct * maxHr;
    if (aboveMin && belowMax) return zone.label;
  }
  return null;
}

/** BPM as percent of max HR, unclamped. Null when unknown. */
export function percentOfMaxHr(bpm: number | null, maxHr: number): number | null {
  if (bpm === null || !Number.isFinite(bpm) || !isValidMaxHr(maxHr)) return null;
  return (bpm * 100) / maxHr;
}

/**
 * Integer BPM range of a zone for display ("98–116"). maxBpm is null for Z5.
 * Derived from the same inequalities as getZoneForBpm, for integer BPM values.
 */
export function zoneBpmRange(
  zone: ZoneDefinition,
  maxHr: number,
): { minBpm: number; maxBpm: number | null } | null {
  if (!isValidMaxHr(maxHr)) return null;
  // 0 BPM is never a real value, so the lowest displayable BPM is 1.
  const minBpm = Math.max(1, Math.ceil((zone.minPct * maxHr) / 100));
  const maxBpm = zone.maxPct === null ? null : Math.ceil((zone.maxPct * maxHr) / 100) - 1;
  return { minBpm, maxBpm };
}
