import {
  computeSessionStats,
  DEFAULT_FRESHNESS_MS,
  formatDuration,
  selectOrderedSamples,
} from '../sessionMath';
import type { CoverageBucket, HrSample, SessionStats } from '../types';
import {
  FIXTURE_SAMPLES_ALL_SUSPECT,
  FIXTURE_SAMPLES_BASIC,
  sample,
} from '../../testing/fixtures';

const MAX = 200;
const good = (t: number, bpm: number) => sample(t, bpm, 'consistent');
const suspect = (t: number, bpm: number) => sample(t, bpm, 'suspect', { reasons: ['abrupt_change'] });
const unavailable = (t: number) => sample(t, null, 'unavailable', { reasons: ['stale'] });
const unknown = (t: number) => sample(t, null, 'unknown', { reasons: ['not_connected'] });

function bucketSum(stats: SessionStats): number {
  return (Object.keys(stats.coverage.ms) as CoverageBucket[])
    .reduce((acc, k) => acc + stats.coverage.ms[k], 0);
}

describe('computeSessionStats — invariants', () => {
  test('freshness default is 3000 ms', () => {
    expect(DEFAULT_FRESHNESS_MS).toBe(3000);
  });

  test.each([
    ['basic fixture', FIXTURE_SAMPLES_BASIC, 60000],
    ['basic fixture, long tail', FIXTURE_SAMPLES_BASIC, 125000],
    ['all suspect', FIXTURE_SAMPLES_ALL_SUSPECT, 2500],
    ['empty', [] as HrSample[], 42000],
  ])('buckets sum to duration (%s)', (_name, samples, duration) => {
    const stats = computeSessionStats(samples, duration, MAX);
    expect(bucketSum(stats)).toBe(duration);
    expect(stats.durationMs).toBe(duration);
  });

  test('buckets sum to duration with fractional (performance.now) timestamps', () => {
    const samples = [good(12.345, 120), good(1012.7, 125), suspect(1999.999, 150), good(5500.1, 130)];
    const stats = computeSessionStats(samples, 7301.25, MAX);
    expect(bucketSum(stats)).toBeCloseTo(7301.25, 6);
  });

  test('zone total equals consistent time when max HR is valid', () => {
    const stats = computeSessionStats(FIXTURE_SAMPLES_BASIC, 60000, MAX);
    expect(stats.zones.totalEligibleMs).toBe(stats.coverage.ms.consistent);
  });
});

describe('computeSessionStats — empty and degenerate sessions', () => {
  test('no samples: null avg/max, zero zones, all time is no data, no NaN', () => {
    const stats = computeSessionStats([], 10000, MAX);
    expect(stats.avgBpm).toBeNull();
    expect(stats.maxBpm).toBeNull();
    expect(stats.maxPercentOfMaxHr).toBeNull();
    expect(stats.zones.totalEligibleMs).toBe(0);
    expect(stats.coverage.ms.noData).toBe(10000);
    expect(stats.coverage.fractions.noData).toBe(1);
    expect(stats.coverage.fractions.consistent).toBe(0);
  });

  test('zero duration: fractions are 0, not NaN', () => {
    const stats = computeSessionStats([], 0, MAX);
    Object.values(stats.coverage.fractions).forEach(f => expect(f).toBe(0));
  });

  test('negative or NaN duration is treated as 0', () => {
    expect(computeSessionStats([good(0, 100)], -5, MAX).durationMs).toBe(0);
    expect(computeSessionStats([good(0, 100)], NaN, MAX).durationMs).toBe(0);
  });

  test('single sample owns at most the freshness window', () => {
    const stats = computeSessionStats([good(0, 120)], 10000, MAX);
    expect(stats.zones.timeMs.Z2).toBe(3000);
    expect(stats.coverage.ms.noData).toBe(7000);
    expect(stats.avgBpm).toBe(120);
    expect(stats.maxBpm).toBe(120);
  });

  test('single sample in a session shorter than freshness owns the rest of the session', () => {
    const stats = computeSessionStats([good(500, 120)], 2000, MAX);
    expect(stats.coverage.ms.noData).toBe(500);
    expect(stats.zones.timeMs.Z2).toBe(1500);
  });

  test('all suspect: null avg/max, time counted as suspect', () => {
    const stats = computeSessionStats(FIXTURE_SAMPLES_ALL_SUSPECT, 3000, MAX);
    expect(stats.avgBpm).toBeNull();
    expect(stats.maxBpm).toBeNull();
    expect(stats.coverage.ms.suspect).toBe(3000);
    expect(stats.zones.totalEligibleMs).toBe(0);
  });

  test('invalid max HR: avg/max still computed, no zones, no percent', () => {
    const stats = computeSessionStats([good(0, 120), good(1000, 130)], 2000, 0);
    expect(stats.avgBpm).toBe(125);
    expect(stats.maxBpm).toBe(130);
    expect(stats.zones.totalEligibleMs).toBe(0);
    expect(stats.coverage.ms.consistent).toBe(2000);
    expect(stats.maxPercentOfMaxHr).toBeNull();
  });
});

describe('computeSessionStats — freshness and gaps', () => {
  test('a 10 s gap gives 3 s to the sample and 7 s to no data (no interpolation)', () => {
    const stats = computeSessionStats([good(0, 120), good(10000, 160)], 11000, MAX);
    expect(stats.zones.timeMs.Z2).toBe(3000);
    expect(stats.zones.timeMs.Z4).toBe(1000);
    expect(stats.coverage.ms.noData).toBe(7000);
  });

  test('leading gap before the first sample is no data', () => {
    const stats = computeSessionStats([good(2000, 120), good(3000, 120)], 4000, MAX);
    expect(stats.coverage.ms.noData).toBe(2000);
    expect(stats.coverage.ms.consistent).toBe(2000);
  });

  test('tail after the last sample is capped by freshness and by session end', () => {
    const stats = computeSessionStats([good(0, 120), good(1000, 120)], 60000, MAX);
    expect(stats.coverage.ms.consistent).toBe(1000 + 3000);
    expect(stats.coverage.ms.noData).toBe(56000);
  });

  test('custom freshness is honored', () => {
    const stats = computeSessionStats([good(0, 120)], 10000, MAX, 1000);
    expect(stats.coverage.ms.consistent).toBe(1000);
  });

  test('irregular intervals (0.4 / 1.3 / 2.9 s) are allocated exactly', () => {
    const samples = [good(0, 100), good(400, 120), good(1700, 140), good(4600, 160)];
    const stats = computeSessionStats(samples, 5000, MAX);
    expect(stats.zones.timeMs).toEqual({ below: 0, Z1: 400, Z2: 1300, Z3: 2900, Z4: 400, Z5: 0 });
    expect(stats.coverage.ms.noData).toBe(0);
  });

  test('suspect, unavailable and unknown time is kept out of zones', () => {
    const samples = [good(0, 120), suspect(1000, 210), unavailable(2000), unknown(3000), good(4000, 120)];
    const stats = computeSessionStats(samples, 5000, MAX);
    expect(stats.zones.totalEligibleMs).toBe(2000);
    expect(stats.coverage.ms).toEqual({
      consistent: 2000, suspect: 1000, unavailable: 1000, unknown: 1000, noData: 0,
    });
  });

  test.each([0, -5])('consistent sample with %i bpm is unavailable: no zone, avg or max', bpm => {
    const stats = computeSessionStats([good(0, bpm), good(1000, 120)], 2000, MAX);
    expect(stats.coverage.ms.unavailable).toBe(1000);
    expect(stats.coverage.ms.consistent).toBe(1000);
    expect(stats.zones.timeMs.below).toBe(0);
    expect(stats.avgBpm).toBe(120);
    expect(stats.maxBpm).toBe(120);
  });

  test('invalid freshness falls back to the default', () => {
    for (const f of [NaN, -1, 0]) {
      const stats = computeSessionStats([good(0, 120)], 10000, MAX, f);
      expect(stats.coverage.ms.consistent).toBe(DEFAULT_FRESHNESS_MS);
      expect(bucketSum(stats)).toBe(10000);
    }
  });

  test('consistent sample without BPM counts as unavailable, not zone time', () => {
    const stats = computeSessionStats([sample(0, null, 'consistent')], 1000, MAX);
    expect(stats.coverage.ms.unavailable).toBe(1000);
    expect(stats.zones.totalEligibleMs).toBe(0);
  });
});

describe('computeSessionStats — average and max', () => {
  test('time-weighted average differs from the sample mean on irregular intervals', () => {
    // 100 bpm for 3000 ms, then 160 bpm three times for 100 ms each.
    const samples = [good(0, 100), good(3000, 160), good(3100, 160), good(3200, 160)];
    const stats = computeSessionStats(samples, 3300, MAX);
    const sampleMean = (100 + 160 * 3) / 4; // 145
    expect(stats.avgBpm).toBeCloseTo((100 * 3000 + 160 * 300) / 3300, 10); // ≈105.45
    expect(stats.avgBpm).not.toBeCloseTo(sampleMean, 0);
  });

  test('with regular intervals, time-weighted average equals the sample mean', () => {
    const samples = [good(0, 80), good(1000, 90), good(2000, 100), good(3000, 110)];
    const stats = computeSessionStats(samples, 4000, MAX);
    expect(stats.avgBpm).toBe(95);
  });

  test('average is not rounded in stats', () => {
    const stats = computeSessionStats([good(0, 80), good(1000, 81)], 2000, MAX);
    expect(stats.avgBpm).toBe(80.5);
  });

  test('max ignores suspect samples, keeps high consistent values unclamped', () => {
    const stats = computeSessionStats([good(0, 210), suspect(1000, 250), good(2000, 150)], 3000, MAX);
    expect(stats.maxBpm).toBe(210);
    expect(stats.maxPercentOfMaxHr).toBe(105);
    expect(stats.zones.timeMs.Z5).toBe(1000);
  });

  test('a consistent sample exactly at session end counts for max but adds no time', () => {
    const stats = computeSessionStats([good(0, 100), good(1000, 170)], 1000, MAX);
    expect(stats.maxBpm).toBe(170);
    expect(stats.avgBpm).toBe(100);
  });
});

describe('selectOrderedSamples', () => {
  test('skips out-of-order, negative, non-finite and beyond-duration samples', () => {
    const samples = [good(0, 100), good(2000, 110), good(1000, 999), good(-5, 999), good(NaN, 999), good(3000, 120), good(9000, 999)];
    expect(selectOrderedSamples(samples, 5000).map(s => s.bpm)).toEqual([100, 110, 120]);
  });

  test('equal elapsedMs is kept; the first one owns a zero window', () => {
    const samples = [good(0, 100), good(1000, 200), good(1000, 120)];
    const stats = computeSessionStats(samples, 2000, MAX);
    expect(selectOrderedSamples(samples, 2000)).toHaveLength(3);
    expect(stats.maxBpm).toBe(200);
    expect(stats.zones.timeMs.Z5).toBe(0);
    expect(stats.zones.timeMs.Z2).toBe(1000);
  });
});

describe('formatDuration', () => {
  test.each([
    [0, '00:00'],
    [59000, '00:59'],
    [60000, '01:00'],
    [3723000, '1:02:03'],
    [-100, '00:00'],
  ])('%i ms → %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});
