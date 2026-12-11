/**
 * Injectable clock.
 *
 * - nowUtcMs: wall-clock UTC ms since epoch, used for stored timestamps.
 * - monotonicMs: monotonic ms (arbitrary origin), used for elapsed durations,
 *   so wall-clock adjustments do not distort live timing.
 *
 * Falls back to Date.now() when performance.now() is unavailable; in that
 * case `isMonotonic` is false and elapsed times may jump if the wall clock changes.
 */
export interface Clock {
  nowUtcMs(): number;
  monotonicMs(): number;
  readonly isMonotonic: boolean;
}

const hasPerformanceNow =
  typeof performance !== 'undefined' && typeof performance.now === 'function';

export const systemClock: Clock = {
  nowUtcMs: () => Date.now(),
  monotonicMs: hasPerformanceNow ? () => performance.now() : () => Date.now(),
  isMonotonic: hasPerformanceNow,
};
