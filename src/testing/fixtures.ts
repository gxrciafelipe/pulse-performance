/**
 * Synthetic test fixtures — no real sensor data.
 * These represent known-good, known-suspect, and unavailable HR samples
 * for unit tests. Never commit real personal sensor logs here.
 */
import type { HrSample, Session } from '../domain/types';

function sample(
  elapsedMs: number,
  bpm: number | null,
  quality: HrSample['quality'],
): HrSample {
  return { elapsedMs, timestampMs: elapsedMs, bpm, quality, source: 'mock' };
}

/** 60-second session: warmup, steady, then signal loss */
export const FIXTURE_SAMPLES_BASIC: HrSample[] = [
  sample(0,     65,  'good'),
  sample(5000,  72,  'good'),
  sample(10000, 88,  'good'),
  sample(15000, 102, 'good'),
  sample(20000, 118, 'good'),
  sample(25000, 125, 'good'),
  sample(30000, null, 'unavailable'),
  sample(35000, null, 'unavailable'),
  sample(40000, 110, 'suspect'),
  sample(45000, 128, 'good'),
  sample(50000, 132, 'good'),
  sample(55000, 130, 'good'),
  sample(60000, 128, 'good'),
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
  samples: FIXTURE_SAMPLES_BASIC,
};
