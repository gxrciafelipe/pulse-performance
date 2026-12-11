/**
 * Session-level statistics. Pure module: no React, no timers.
 *
 * Methodology (see docs/decisions/session-math.md):
 * - Each accepted sample i "owns" the window
 *     [t_i, min(t_{i+1}, t_i + freshnessMs, durationMs))
 *   No value is carried beyond the freshness timeout and nothing is interpolated.
 * - Window time goes to exactly one bucket by sample quality:
 *     consistent (with BPM) → zone time and average;
 *     consistent without a positive BPM, or unavailable → unavailable
 *       (0 or negative BPM is never treated as a real value);
 *     suspect → suspect; unknown → unknown.
 *   Time not owned by any sample (before the first sample, beyond freshness,
 *   after the last sample) is 'noData'. The buckets sum to durationMs.
 * - Average: time-weighted mean of consistent BPM over their windows.
 * - Max: highest consistent BPM within the session; never clamped. Suspect
 *   samples are kept on record but excluded from max and average.
 * - Empty or fully suspect sessions yield null average/max (shown as a dash).
 */

import type {
  CoverageBucket,
  HrSample,
  SessionStats,
  TimeCoverage,
  ZoneDistribution,
  ZoneLabel,
} from './types';
import { getZoneForBpm, isValidMaxHr, percentOfMaxHr } from './zones';

/**
 * Freshness timeout: how long a sample represents the signal. Matches the BLE
 * adapter stale timeout. Experimental; observed HRB1 cadence is ~0.6–1.3 s.
 */
export const DEFAULT_FRESHNESS_MS = 3000;

const COVERAGE_BUCKETS: readonly CoverageBucket[] = [
  'consistent',
  'suspect',
  'unavailable',
  'unknown',
  'noData',
];

function emptyZoneTime(): Record<ZoneLabel, number> {
  return { below: 0, Z1: 0, Z2: 0, Z3: 0, Z4: 0, Z5: 0 };
}

function emptyBuckets(): Record<CoverageBucket, number> {
  return { consistent: 0, suspect: 0, unavailable: 0, unknown: 0, noData: 0 };
}

/**
 * Samples usable for statistics: elapsedMs finite, within [0, durationMs] and
 * non-decreasing. Out-of-order samples are skipped. A sample sharing its
 * elapsedMs with the next one owns a zero-length window (counts for max only).
 */
export function selectOrderedSamples(samples: readonly HrSample[], durationMs: number): HrSample[] {
  const result: HrSample[] = [];
  let last = -Infinity;
  for (const s of samples) {
    const t = s.elapsedMs;
    if (!Number.isFinite(t) || t < 0 || t > durationMs || t < last) continue;
    result.push(s);
    last = t;
  }
  return result;
}

/**
 * Computes stats for a session.
 * @param samples session samples (session-relative elapsedMs)
 * @param durationMs session duration (for a running session: current elapsed)
 * @param maxHr max HR snapshot of the session
 */
export function computeSessionStats(
  samples: readonly HrSample[],
  durationMs: number,
  maxHr: number,
  freshnessMs: number = DEFAULT_FRESHNESS_MS,
): SessionStats {
  const duration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0;
  const freshness = Number.isFinite(freshnessMs) && freshnessMs > 0 ? freshnessMs : DEFAULT_FRESHNESS_MS;
  const ordered = selectOrderedSamples(samples, duration);

  const bucketMs = emptyBuckets();
  const zoneMs = emptyZoneTime();
  let weightedBpmSum = 0;
  let weightedMs = 0;
  let maxBpm: number | null = null;
  let cursor = 0;

  for (let i = 0; i < ordered.length; i++) {
    const s = ordered[i];
    const start = s.elapsedMs;
    const nextT = i + 1 < ordered.length ? ordered[i + 1].elapsedMs : duration;
    const end = Math.min(nextT, start + freshness, duration);
    const dt = Math.max(0, end - start);

    bucketMs.noData += start - cursor;
    cursor = start + dt;

    const usableBpm =
      s.quality === 'consistent' && s.bpm !== null && Number.isFinite(s.bpm) && s.bpm > 0;
    if (usableBpm) {
      const bpm = s.bpm as number;
      maxBpm = maxBpm === null ? bpm : Math.max(maxBpm, bpm);
      bucketMs.consistent += dt;
      weightedBpmSum += bpm * dt;
      weightedMs += dt;
      const zone = getZoneForBpm(bpm, maxHr);
      if (zone !== null) zoneMs[zone] += dt;
    } else if (s.quality === 'consistent' || s.quality === 'unavailable') {
      bucketMs.unavailable += dt;
    } else {
      bucketMs[s.quality] += dt;
    }
  }
  bucketMs.noData += duration - cursor;

  const zones: ZoneDistribution = {
    timeMs: zoneMs,
    totalEligibleMs: (Object.values(zoneMs) as number[]).reduce((a, b) => a + b, 0),
  };

  const fractions = emptyBuckets();
  for (const b of COVERAGE_BUCKETS) {
    fractions[b] = duration > 0 ? bucketMs[b] / duration : 0;
  }
  const coverage: TimeCoverage = { durationMs: duration, ms: bucketMs, fractions };

  return {
    durationMs: duration,
    avgBpm: weightedMs > 0 ? weightedBpmSum / weightedMs : null,
    maxBpm,
    maxPercentOfMaxHr: isValidMaxHr(maxHr) ? percentOfMaxHr(maxBpm, maxHr) : null,
    zones,
    coverage,
  };
}

/** Formats elapsed milliseconds as MM:SS or H:MM:SS. */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;

  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  if (h > 0) {
    return `${h}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}
