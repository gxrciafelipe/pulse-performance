import {
  computeAvgBpm,
  computeMaxBpm,
  computeConsistentCoverage,
  computeSessionStats,
  formatDuration,
} from '../sessionMath';
import type { HrSample, Session } from '../types';

const makeGood = (bpm: number, elapsedMs = 0): HrSample => ({
  elapsedMs,
  timestampMs: 0,
  bpm,
  quality: 'consistent',
  reasons: [],
  rrMs: null,
  contact: null,
  source: 'mock',
});

const makeSuspect = (bpm: number, elapsedMs = 0): HrSample => ({
  elapsedMs,
  timestampMs: 0,
  bpm,
  quality: 'suspect',
  reasons: [],
  rrMs: null,
  contact: null,
  source: 'mock',
});

const makeNull = (elapsedMs = 0): HrSample => ({
  elapsedMs,
  timestampMs: 0,
  bpm: null,
  quality: 'unavailable',
  reasons: [],
  rrMs: null,
  contact: null,
  source: 'mock',
});

describe('computeAvgBpm', () => {
  test('empty array returns null', () => {
    expect(computeAvgBpm([])).toBeNull();
  });

  test('only suspect samples returns null', () => {
    expect(computeAvgBpm([makeSuspect(100)])).toBeNull();
  });

  test('only null bpm returns null', () => {
    expect(computeAvgBpm([makeNull()])).toBeNull();
  });

  test('single good sample returns its value', () => {
    expect(computeAvgBpm([makeGood(80)])).toBe(80);
  });

  test('rounds to nearest integer', () => {
    expect(computeAvgBpm([makeGood(80), makeGood(81)])).toBe(81);
  });

  test('ignores suspect samples in average', () => {
    expect(computeAvgBpm([makeGood(100), makeSuspect(200)])).toBe(100);
  });
});

describe('computeMaxBpm', () => {
  test('empty array returns null', () => {
    expect(computeMaxBpm([])).toBeNull();
  });

  test('only suspect samples returns null', () => {
    expect(computeMaxBpm([makeSuspect(200)])).toBeNull();
  });

  test('returns max among good samples', () => {
    expect(computeMaxBpm([makeGood(80), makeGood(120), makeGood(100)])).toBe(120);
  });

  test('high HR is kept as-is (no clamping)', () => {
    expect(computeMaxBpm([makeGood(220)])).toBe(220);
  });

  test('ignores suspect samples for max', () => {
    expect(computeMaxBpm([makeGood(100), makeSuspect(200)])).toBe(100);
  });
});

describe('computeConsistentCoverage', () => {
  test('empty array returns 0', () => {
    expect(computeConsistentCoverage([])).toBe(0);
  });

  test('all good returns 1', () => {
    expect(computeConsistentCoverage([makeGood(80), makeGood(90)])).toBe(1);
  });

  test('half good returns 0.5', () => {
    expect(computeConsistentCoverage([makeGood(80), makeSuspect(90)])).toBe(0.5);
  });
});

describe('computeSessionStats', () => {
  const baseSession = (): Session => ({
    id: 'test-1',
    sport: 'running',
    source: 'mock',
    startedAt: 1000,
    endedAt: null,
    durationMs: null,
    status: 'running',
    samples: [],
  });

  test('empty session returns zeroed stats', () => {
    const stats = computeSessionStats(baseSession(), 200);
    expect(stats.avgBpm).toBeNull();
    expect(stats.maxBpm).toBeNull();
    expect(stats.durationMs).toBe(0);
    expect(stats.consistentCoverage).toBe(0);
  });

  test('uses endedAt - startedAt for duration', () => {
    const session: Session = { ...baseSession(), startedAt: 1000, endedAt: 61000 };
    const stats = computeSessionStats(session, 200);
    expect(stats.durationMs).toBe(60000);
  });

  test('uses last sample elapsedMs when session still running', () => {
    const session: Session = {
      ...baseSession(),
      samples: [
        makeGood(100, 0),
        makeGood(110, 30000),
      ],
    };
    const stats = computeSessionStats(session, 200);
    expect(stats.durationMs).toBe(30000);
  });
});

describe('formatDuration', () => {
  test('zero is 00:00', () => {
    expect(formatDuration(0)).toBe('00:00');
  });

  test('59 seconds', () => {
    expect(formatDuration(59000)).toBe('00:59');
  });

  test('1 minute', () => {
    expect(formatDuration(60000)).toBe('01:00');
  });

  test('1 hour 2 minutes 3 seconds', () => {
    expect(formatDuration(3723000)).toBe('1:02:03');
  });
});
