/**
 * Synthetic test fixtures — no real sensor data.
 * These represent known-good, known-suspect, and unavailable HR samples
 * for unit tests. Never commit real personal sensor logs here.
 */
import type { HrSample, Session } from '../domain/types';

/** Builds a synthetic sample; elapsedMs doubles as the UTC timestamp. */
export function sample(
  elapsedMs: number,
  bpm: number | null,
  quality: HrSample['quality'],
  overrides: Partial<HrSample> = {},
): HrSample {
  return {
    elapsedMs,
    timestampMs: elapsedMs,
    bpm,
    quality,
    reasons: [],
    rrMs: null,
    contact: null,
    source: 'mock',
    ...overrides,
  };
}

/** 60-second session: warmup, steady, then signal loss */
export const FIXTURE_SAMPLES_BASIC: HrSample[] = [
  sample(0,     65,  'consistent'),
  sample(5000,  72,  'consistent'),
  sample(10000, 88,  'consistent'),
  sample(15000, 102, 'consistent'),
  sample(20000, 118, 'consistent'),
  sample(25000, 125, 'consistent'),
  sample(30000, null, 'unavailable'),
  sample(35000, null, 'unavailable'),
  sample(40000, 110, 'suspect'),
  sample(45000, 128, 'consistent'),
  sample(50000, 132, 'consistent'),
  sample(55000, 130, 'consistent'),
  sample(60000, 128, 'consistent'),
];

/** Empty session */
export const FIXTURE_SAMPLES_EMPTY: HrSample[] = [];

/** All suspect samples */
export const FIXTURE_SAMPLES_ALL_SUSPECT: HrSample[] = [
  sample(0,    200, 'suspect'),
  sample(1000, 210, 'suspect'),
  sample(2000, 190, 'suspect'),
];

/** Session fixture for integration-style tests */
export const FIXTURE_SESSION_BASIC: Session = {
  id: 'fixture-session-01',
  sport: 'running',
  source: 'mock',
  startedAt: 0,
  endedAt: 60000,
  durationMs: 60000,
  status: 'ended',
  maxHr: 195,
  wallClockDurationMs: 60000,
  samples: FIXTURE_SAMPLES_BASIC,
  interruptions: [],
  rejectedSourceCount: 0,
  rejectedOrderCount: 0,
};
