/**
 * Heart rate zone definitions and calculations.
 *
 * Zones are defined as percentage of maxHR per CLAUDE.md:
 *   below: < 50%
 *   Z1: 50 – <60%
 *   Z2: 60 – <70%
 *   Z3: 70 – <80%
 *   Z4: 80 – <90%
 *   Z5: >= 90%
 *
 * These are configurable experimental heuristics, not clinical limits.
 */

import type { HrSample, ZoneDistribution, ZoneLabel } from './types';

export interface ZoneDefinition {
  label: ZoneLabel;
  /** Lower bound as fraction of maxHR (inclusive) */
  minFraction: number;
  /** Upper bound as fraction of maxHR (exclusive, Infinity for Z5) */
  maxFraction: number;
  color: string;
  name: string;
}

export const ZONE_DEFINITIONS: ZoneDefinition[] = [
  { label: 'below', minFraction: 0,    maxFraction: 0.50, color: '#94A3B8', name: 'Below Z1' },
  { label: 'Z1',    minFraction: 0.50, maxFraction: 0.60, color: '#42E8B4', name: 'Zone 1' },
  { label: 'Z2',    minFraction: 0.60, maxFraction: 0.70, color: '#38BDF8', name: 'Zone 2' },
  { label: 'Z3',    minFraction: 0.70, maxFraction: 0.80, color: '#FBBF24', name: 'Zone 3' },
  { label: 'Z4',    minFraction: 0.80, maxFraction: 0.90, color: '#F97316', name: 'Zone 4' },
  { label: 'Z5',    minFraction: 0.90, maxFraction: Infinity, color: '#FF5468', name: 'Zone 5' },
];

/**
 * Returns the zone label for a given BPM and maxHR.
 * Returns null if bpm is null or maxHR <= 0.
 */
export function getZoneForBpm(bpm: number | null, maxHR: number): ZoneLabel | null {
  if (bpm === null || maxHR <= 0) return null;
  const fraction = bpm / maxHR;
  for (const zone of ZONE_DEFINITIONS) {
    if (fraction >= zone.minFraction && fraction < zone.maxFraction) {
      return zone.label;
    }
  }
  // bpm > maxHR: still Z5 (never clamp actual HR per CLAUDE.md)
  return 'Z5';
}

const EMPTY_ZONE_TIME: Record<ZoneLabel, number> = {
  below: 0, Z1: 0, Z2: 0, Z3: 0, Z4: 0, Z5: 0,
};

/**
 * Computes time-weighted zone distribution from an ordered array of HR samples.
 *
 * Uses interval-based allocation: the interval between sample[i] and sample[i+1]
 * is attributed to sample[i]'s zone.
 * Only 'consistent' quality samples contribute to zone time (suspect/unavailable excluded).
 * Unknown-quality gaps are not allocated to any zone.
 */
export function computeZoneDistribution(
  samples: HrSample[],
  maxHR: number,
): ZoneDistribution {
  const timeMs: Record<ZoneLabel, number> = { ...EMPTY_ZONE_TIME };
  let totalEligibleMs = 0;

  if (samples.length < 2 || maxHR <= 0) {
    return { timeMs, totalEligibleMs };
  }

  for (let i = 0; i < samples.length - 1; i++) {
    const current = samples[i];
    const next = samples[i + 1];
    const intervalMs = next.elapsedMs - current.elapsedMs;

    if (intervalMs <= 0) continue;
    if (current.quality !== 'consistent') continue;
    if (current.bpm === null) continue;

    const zone = getZoneForBpm(current.bpm, maxHR);
    if (zone === null) continue;

    timeMs[zone] += intervalMs;
    totalEligibleMs += intervalMs;
  }

  return { timeMs, totalEligibleMs };
}
