/**
 * Synthetic RR interval sequences (ms) for the experimental rr_irregular rule.
 * Hand-written patterns only; no real sensor recordings.
 */

/** Stable rhythm, small variation (±20 ms around 800 ms). */
export const RR_STABLE = [800, 812, 795, 820, 805, 790, 815, 800, 808, 796];

/** Alternating short/long pattern resembling the noisy acquisition noted in M04 evidence. */
export const RR_ALTERNATING_NOISY = [380, 1060, 395, 1040, 410, 1055, 390, 1050, 400, 1045];

/** Stable rhythm with one isolated jump. */
export const RR_SINGLE_JUMP = [800, 805, 798, 1100, 1095, 1102, 1098, 1100, 1096, 1101];

/** Jumps of exactly 20% (800 → 960 → 800 …): not above the threshold. */
export const RR_EXACTLY_20_PERCENT = [800, 960, 800, 960, 800, 960, 800, 960];

/** Stable rhythm interleaved with ~4000 ms artifact values. */
export const RR_STABLE_WITH_ARTIFACTS = [800, 4000, 810, 4000, 805, 4002, 800, 815, 4000, 808];
