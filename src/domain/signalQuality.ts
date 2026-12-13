/**
 * Provisional signal-quality heuristics.
 *
 * EXPERIMENTAL: thresholds are configurable starting guesses, not clinical
 * limits, and they do not guarantee artifact detection. They exist to flag
 * readings that deserve doubt, never to delete them:
 *   - A sample is never discarded; it is labeled.
 *   - Zero BPM is never a real value (unavailable).
 *   - A high BPM alone is NOT marked as false (no upper limit by default).
 *   - Sensor "contact detected" is not proof of skin contact.
 *
 * Pure module: no React, no BLE, no timers.
 */

import type {
  HrContactStatus,
  QualityReason,
  SignalQuality,
} from './types';

export interface QualityThresholds {
  /** RR value treated as the "4000 ms" artifact seen near signal loss */
  rrArtifactMs: number;
  /** ± tolerance around rrArtifactMs */
  rrArtifactToleranceMs: number;
  /** Consecutive artifact RR values needed to mark suspect */
  rrArtifactMinConsecutive: number;
  /** Packets (including current) whose RR values feed the RR-derived HR */
  rrWindowPackets: number;
  /** Absolute BPM difference for RR-vs-reported mismatch */
  mismatchAbsBpm: number;
  /** Relative difference (fraction of reported BPM) for mismatch */
  mismatchRelative: number;
  /** Consecutive mismatching samples before marking suspect */
  mismatchMinSamples: number;
  /** BPM change considered abrupt; null disables the rule */
  abruptChangeBpm: number | null;
  /** Window in which an abrupt change is evaluated */
  abruptChangeWindowMs: number;
  /** Optional owner-configured upper limit; null (default) = no limit */
  upperLimitBpm: number | null;
  /**
   * rr_irregular: relative jump between consecutive RR intervals counted as a
   * jump (strictly greater). null disables the rule. Experimental heuristic.
   */
  rrIrregularFraction: number | null;
  /** rr_irregular: most recent RR intervals examined (history + current packet) */
  rrIrregularWindowIntervals: number;
  /** rr_irregular: minimum RR intervals in the window before evaluating */
  rrIrregularMinIntervals: number;
  /** rr_irregular: jumps in the window needed to mark suspect */
  rrIrregularMinJumps: number;
}

export const DEFAULT_QUALITY_THRESHOLDS: Readonly<QualityThresholds> = Object.freeze({
  rrArtifactMs: 4000,
  rrArtifactToleranceMs: 10,
  rrArtifactMinConsecutive: 2,
  rrWindowPackets: 5,
  mismatchAbsBpm: 15,
  mismatchRelative: 0.15,
  mismatchMinSamples: 5,
  abruptChangeBpm: 30,
  abruptChangeWindowMs: 2000,
  upperLimitBpm: null,
  rrIrregularFraction: 0.2,
  rrIrregularWindowIntervals: 10,
  rrIrregularMinIntervals: 6,
  rrIrregularMinJumps: 3,
});

/** A decoded reading to assess. Transport-agnostic. */
export interface QualityInput {
  /** Monotonic receive time in ms */
  monotonicMs: number;
  /** Whether the packet decoded at all */
  parseOk: boolean;
  /** Usable BPM; null when absent or zero */
  bpm: number | null;
  /** Sensor sent exactly 0 BPM */
  zeroBpm: boolean;
  /** Measured RR intervals in ms from this packet */
  rrMs: number[];
  /** RR field present but irregular (flag without data, odd byte, zero RR) */
  rrIrregular: boolean;
  contact: HrContactStatus;
  /** Source connection is established */
  connected: boolean;
}

/** What the assessor needs to remember about previous readings. */
export interface QualityHistoryEntry {
  monotonicMs: number;
  bpm: number | null;
  rrMs: number[];
  rrMismatch: boolean;
}

export interface QualityAssessment {
  quality: SignalQuality;
  reasons: QualityReason[];
  /** Whether this reading individually mismatched its RR-derived HR (for history) */
  rrMismatch: boolean;
}

function isArtifactRr(rr: number, t: QualityThresholds): boolean {
  return Math.abs(rr - t.rrArtifactMs) <= t.rrArtifactToleranceMs;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * True when a run of ≥ minConsecutive artifact RR values includes at least one
 * value from the current packet. Single isolated 4000 ms values are not flagged.
 */
export function hasRepeatedArtifactRr(
  currentRr: number[],
  history: QualityHistoryEntry[],
  t: QualityThresholds,
): boolean {
  if (!currentRr.some(rr => isArtifactRr(rr, t))) return false;

  const previous = history.flatMap(h => h.rrMs);
  const sequence = [...previous, ...currentRr];
  const firstCurrentIndex = previous.length;

  let run = 0;
  for (let i = 0; i < sequence.length; i++) {
    run = isArtifactRr(sequence[i], t) ? run + 1 : 0;
    if (run >= t.rrArtifactMinConsecutive && i >= firstCurrentIndex) return true;
  }
  return false;
}

/**
 * Whether the reported BPM disagrees with HR derived from recent measured RR.
 * Only evaluated when the current packet carries RR; artifact RR values are excluded.
 */
export function computeRrMismatch(
  bpm: number | null,
  currentRr: number[],
  history: QualityHistoryEntry[],
  t: QualityThresholds,
): boolean {
  if (bpm === null || currentRr.length === 0) return false;

  const previousPackets = t.rrWindowPackets - 1;
  const window = [
    ...(previousPackets > 0 ? history.slice(-previousPackets) : []).flatMap(h => h.rrMs),
    ...currentRr,
  ].filter(rr => rr > 0 && !isArtifactRr(rr, t));
  if (window.length === 0) return false;

  const rrDerivedBpm = 60000 / median(window);
  const limit = Math.max(t.mismatchAbsBpm, t.mismatchRelative * bpm);
  return Math.abs(rrDerivedBpm - bpm) > limit;
}

/**
 * rr_irregular: true when, among the most recent valid RR intervals (artifact
 * ~4000 ms and non-positive values excluded), at least `rrIrregularMinJumps`
 * consecutive pairs differ by more than `rrIrregularFraction` of the earlier
 * interval, and at least one such jump involves an RR from the current packet.
 * A single isolated jump is not flagged. Only evaluated when the current
 * packet carries valid RR. Flags acquisition noise for doubt; it is not a
 * physiological or medical interpretation.
 */
export function hasIrregularRr(
  currentRr: number[],
  history: QualityHistoryEntry[],
  t: QualityThresholds,
): boolean {
  const fraction = t.rrIrregularFraction;
  if (fraction === null) return false;
  const valid = (rr: number) => rr > 0 && Number.isFinite(rr) && !isArtifactRr(rr, t);
  const current = currentRr.filter(valid);
  if (current.length === 0) return false;

  const previous = history.flatMap(h => h.rrMs).filter(valid);
  const window = [...previous, ...current].slice(-t.rrIrregularWindowIntervals);
  if (window.length < t.rrIrregularMinIntervals) return false;
  const firstCurrentIndex = Math.max(0, window.length - current.length);

  let jumps = 0;
  let currentInvolved = false;
  for (let i = 1; i < window.length; i++) {
    if (Math.abs(window[i] - window[i - 1]) / window[i - 1] > fraction) {
      jumps++;
      if (i >= firstCurrentIndex) currentInvolved = true;
    }
  }
  return jumps >= t.rrIrregularMinJumps && currentInvolved;
}

export function assessSampleQuality(
  input: QualityInput,
  history: QualityHistoryEntry[],
  thresholds: QualityThresholds = DEFAULT_QUALITY_THRESHOLDS,
): QualityAssessment {
  const t = thresholds;

  if (!input.connected) {
    return { quality: 'unknown', reasons: ['not_connected'], rrMismatch: false };
  }
  if (!input.parseOk) {
    return { quality: 'unavailable', reasons: ['malformed'], rrMismatch: false };
  }

  const rrReasons: QualityReason[] = input.rrIrregular ? ['rr_anomaly'] : [];

  if (input.bpm === null) {
    return {
      quality: 'unavailable',
      reasons: [input.zeroBpm ? 'zero_bpm' : 'null_bpm', ...rrReasons],
      rrMismatch: false,
    };
  }
  const suspectReasons: QualityReason[] = [];

  // A BPM value with "contact not detected" is kept and labeled, not discarded.
  if (input.contact === 'not_detected') {
    suspectReasons.push('no_contact');
  }

  if (hasRepeatedArtifactRr(input.rrMs, history, t)) {
    suspectReasons.push('rr_repeated_4000');
  }

  if (hasIrregularRr(input.rrMs, history, t)) {
    suspectReasons.push('rr_irregular');
  }

  const rrMismatch = computeRrMismatch(input.bpm, input.rrMs, history, t);
  if (rrMismatch) {
    const needed = t.mismatchMinSamples - 1;
    const recent = needed > 0 ? history.slice(-needed) : [];
    if (recent.length >= needed && recent.every(h => h.rrMismatch)) {
      suspectReasons.push('rr_bpm_mismatch');
    }
  }

  if (t.abruptChangeBpm !== null) {
    const previous = [...history].reverse().find(h => h.bpm !== null);
    if (
      previous &&
      input.monotonicMs - previous.monotonicMs <= t.abruptChangeWindowMs &&
      Math.abs(input.bpm - (previous.bpm as number)) > t.abruptChangeBpm
    ) {
      suspectReasons.push('abrupt_change');
    }
  }

  if (t.upperLimitBpm !== null && input.bpm > t.upperLimitBpm) {
    suspectReasons.push('above_configured_limit');
  }

  if (suspectReasons.length > 0) {
    return { quality: 'suspect', reasons: [...suspectReasons, ...rrReasons], rrMismatch };
  }

  const reasons: QualityReason[] = [...rrReasons];
  if (input.rrMs.length === 0 && input.contact === 'unsupported') {
    reasons.push('no_cross_check');
  }
  return { quality: 'consistent', reasons, rrMismatch };
}
