import { getZoneForBpm, computeZoneDistribution } from '../zones';
import type { HrSample } from '../types';

const MAX_HR = 200;

describe('getZoneForBpm', () => {
  test('returns null for null bpm', () => {
    expect(getZoneForBpm(null, MAX_HR)).toBeNull();
  });

  test('returns null for maxHR = 0', () => {
    expect(getZoneForBpm(100, 0)).toBeNull();
  });

  test('below zone: bpm < 50% of maxHR', () => {
    expect(getZoneForBpm(99, MAX_HR)).toBe('below');  // 49.5%
  });

  test('Z1 lower boundary: exactly 50% of maxHR', () => {
    expect(getZoneForBpm(100, MAX_HR)).toBe('Z1');    // 50.0%
  });

  test('Z1 upper boundary: 59.9% — still Z1', () => {
    expect(getZoneForBpm(119, MAX_HR)).toBe('Z1');    // 59.5%
  });

  test('Z2 lower boundary: exactly 60% of maxHR', () => {
    expect(getZoneForBpm(120, MAX_HR)).toBe('Z2');    // 60.0%
  });

  test('Z2 upper boundary: 69.9% — still Z2', () => {
    expect(getZoneForBpm(139, MAX_HR)).toBe('Z2');    // 69.5%
  });

  test('Z3 lower boundary: exactly 70%', () => {
    expect(getZoneForBpm(140, MAX_HR)).toBe('Z3');    // 70.0%
  });

  test('Z3 upper boundary: 79.9% — still Z3', () => {
    expect(getZoneForBpm(159, MAX_HR)).toBe('Z3');    // 79.5%
  });

  test('Z4 lower boundary: exactly 80%', () => {
    expect(getZoneForBpm(160, MAX_HR)).toBe('Z4');    // 80.0%
  });

  test('Z4 upper boundary: 89.9% — still Z4', () => {
    expect(getZoneForBpm(179, MAX_HR)).toBe('Z4');    // 89.5%
  });

  test('Z5 lower boundary: exactly 90%', () => {
    expect(getZoneForBpm(180, MAX_HR)).toBe('Z5');    // 90.0%
  });

  test('Z5: bpm above maxHR remains Z5 (no clamping)', () => {
    expect(getZoneForBpm(220, MAX_HR)).toBe('Z5');
  });
});

describe('computeZoneDistribution', () => {
  const makeGoodSample = (elapsedMs: number, bpm: number): HrSample => ({
    elapsedMs,
    timestampMs: Date.now(),
    bpm,
    quality: 'consistent',
    reasons: [],
    rrMs: null,
    contact: null,
    source: 'mock',
  });

  const makeSuspectSample = (elapsedMs: number, bpm: number): HrSample => ({
    elapsedMs,
    timestampMs: Date.now(),
    bpm,
    quality: 'suspect',
    reasons: [],
    rrMs: null,
    contact: null,
    source: 'mock',
  });

  test('empty samples returns zero distribution', () => {
    const result = computeZoneDistribution([], MAX_HR);
    expect(result.totalEligibleMs).toBe(0);
    expect(result.timeMs.Z1).toBe(0);
  });

  test('single sample returns zero (need at least 2 for intervals)', () => {
    const result = computeZoneDistribution([makeGoodSample(0, 120)], MAX_HR);
    expect(result.totalEligibleMs).toBe(0);
  });

  test('allocates interval to first sample zone', () => {
    const samples = [
      makeGoodSample(0, 120),    // Z2 (60% of 200)
      makeGoodSample(1000, 160), // Z3
    ];
    const result = computeZoneDistribution(samples, MAX_HR);
    expect(result.timeMs.Z2).toBe(1000);
    expect(result.totalEligibleMs).toBe(1000);
  });

  test('excludes suspect quality intervals', () => {
    const samples = [
      makeSuspectSample(0, 120),
      makeGoodSample(1000, 160),
    ];
    const result = computeZoneDistribution(samples, MAX_HR);
    expect(result.totalEligibleMs).toBe(0);
  });

  test('excludes null bpm intervals', () => {
    const samples: HrSample[] = [
      { elapsedMs: 0, timestampMs: 0, bpm: null, quality: 'unavailable', reasons: [], rrMs: null, contact: null, source: 'mock' },
      makeGoodSample(1000, 160),
    ];
    const result = computeZoneDistribution(samples, MAX_HR);
    expect(result.totalEligibleMs).toBe(0);
  });

  test('multiple zones accumulated correctly', () => {
    const samples = [
      makeGoodSample(0, 120),    // Z2: 1000ms
      makeGoodSample(1000, 160), // Z4: 1000ms
      makeGoodSample(2000, 180), // Z5: (last interval not counted)
    ];
    const result = computeZoneDistribution(samples, MAX_HR);
    expect(result.timeMs.Z2).toBe(1000);
    expect(result.timeMs.Z4).toBe(1000);
    expect(result.totalEligibleMs).toBe(2000);
  });
});
