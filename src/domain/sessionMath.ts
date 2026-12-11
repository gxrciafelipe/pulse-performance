/**
 * Session-level statistics.
 *
 * Rules per CLAUDE.md:
 * - Average: arithmetic mean of eligible (consistent-quality, non-null) BPM values.
 * - Max: highest BPM among eligible samples; a high value alone is not an error.
 * - Unknown-quality gaps excluded from zone time (not interpolated).
 * - Empty sessions and sessions with no eligible samples return null for avg/max.
 */

import type { HrSample, Session, SessionStats } from './types';
import { computeZoneDistribution } from './zones';

/** Returns arithmetic mean of eligible BPM values, or null if none. */
export function computeAvgBpm(samples: HrSample[]): number | null {
  const eligible = samples.filter(s => s.quality === 'consistent' && s.bpm !== null);
  if (eligible.length === 0) return null;
  const sum = eligible.reduce((acc, s) => acc + (s.bpm as number), 0);
  return Math.round(sum / eligible.length);
}

/** Returns max BPM among eligible samples, or null if none. */
export function computeMaxBpm(samples: HrSample[]): number | null {
  const eligible = samples.filter(s => s.quality === 'consistent' && s.bpm !== null);
  if (eligible.length === 0) return null;
  return Math.max(...eligible.map(s => s.bpm as number));
}

/** Fraction of samples with consistent quality (0–1). */
export function computeConsistentCoverage(samples: HrSample[]): number {
  if (samples.length === 0) return 0;
  const consistent = samples.filter(s => s.quality === 'consistent').length;
  return consistent / samples.length;
}

/**
 * Computes full stats for a session.
 * durationMs is the actual elapsed time (endedAt - startedAt), or last sample's
 * elapsedMs if session is still running.
 */
export function computeSessionStats(session: Session, maxHR: number): SessionStats {
  const { samples, startedAt, endedAt } = session;

  const durationMs =
    endedAt !== null
      ? endedAt - startedAt
      : samples.length > 0
        ? samples[samples.length - 1].elapsedMs
        : 0;

  return {
    avgBpm: computeAvgBpm(samples),
    maxBpm: computeMaxBpm(samples),
    durationMs,
    zones: computeZoneDistribution(samples, maxHR),
    consistentCoverage: computeConsistentCoverage(samples),
  };
}

/** Formats elapsed milliseconds as MM:SS or HH:MM:SS. */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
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
