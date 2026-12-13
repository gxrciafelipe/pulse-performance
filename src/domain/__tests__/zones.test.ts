import {
  getZoneForBpm,
  percentOfMaxHr,
  zoneBpmRange,
  ZONE_DEFINITIONS,
} from '../zones';
import type { ZoneLabel } from '../types';

describe('getZoneForBpm — exact boundaries at max HR 200', () => {
  const cases: [number, ZoneLabel][] = [
    [99, 'below'],  // 49.5%
    [100, 'Z1'],    // 50% exactly
    [119, 'Z1'],    // 59.5%
    [120, 'Z2'],    // 60%
    [139, 'Z2'],
    [140, 'Z3'],    // 70%
    [159, 'Z3'],
    [160, 'Z4'],    // 80%
    [179, 'Z4'],
    [180, 'Z5'],    // 90%
    [200, 'Z5'],    // 100%
    [230, 'Z5'],    // 115%: above max, never clamped
  ];
  test.each(cases)('%i bpm → %s', (bpm, zone) => {
    expect(getZoneForBpm(bpm, 200)).toBe(zone);
  });
});

describe('getZoneForBpm — boundaries that are inexact in floating point', () => {
  // 117/195 = 0.6 exactly in reals; 0.6 * 195 = 116.99999999999999 in float.
  test('117 bpm at max 195 is exactly 60% → Z2', () => {
    expect(getZoneForBpm(117, 195)).toBe('Z2');
    expect(getZoneForBpm(116, 195)).toBe('Z1');
  });

  test('max 195: 97 below, 98 Z1 (50% = 97.5)', () => {
    expect(getZoneForBpm(97, 195)).toBe('below');
    expect(getZoneForBpm(98, 195)).toBe('Z1');
  });

  test('every integer bpm at several max HR values matches integer arithmetic', () => {
    for (const maxHr of [150, 177, 190, 195, 203]) {
      for (let bpm = 1; bpm <= 260; bpm++) {
        const pct100 = bpm * 100;
        const expected: ZoneLabel =
          pct100 >= 90 * maxHr ? 'Z5'
          : pct100 >= 80 * maxHr ? 'Z4'
          : pct100 >= 70 * maxHr ? 'Z3'
          : pct100 >= 60 * maxHr ? 'Z2'
          : pct100 >= 50 * maxHr ? 'Z1'
          : 'below';
        expect(getZoneForBpm(bpm, maxHr)).toBe(expected);
      }
    }
  });
});

describe('getZoneForBpm — invalid input', () => {
  test('null bpm → null', () => {
    expect(getZoneForBpm(null, 200)).toBeNull();
  });
  test('max HR 0, negative or NaN → null', () => {
    expect(getZoneForBpm(100, 0)).toBeNull();
    expect(getZoneForBpm(100, -5)).toBeNull();
    expect(getZoneForBpm(100, NaN)).toBeNull();
  });
  test('zero, negative or non-finite bpm → null (0 BPM is never a real value)', () => {
    expect(getZoneForBpm(0, 200)).toBeNull();
    expect(getZoneForBpm(-1, 200)).toBeNull();
    expect(getZoneForBpm(Infinity, 200)).toBeNull();
  });
});

describe('percentOfMaxHr', () => {
  test('above max is reported as observed, unclamped', () => {
    expect(percentOfMaxHr(230, 200)).toBe(115);
  });
  test('null when unknown', () => {
    expect(percentOfMaxHr(null, 200)).toBeNull();
    expect(percentOfMaxHr(150, 0)).toBeNull();
  });
});

describe('zoneBpmRange', () => {
  test('ranges at max 195 agree with getZoneForBpm', () => {
    for (const def of ZONE_DEFINITIONS) {
      const range = zoneBpmRange(def, 195);
      expect(range).not.toBeNull();
      const { minBpm, maxBpm } = range!;
      expect(getZoneForBpm(minBpm, 195)).toBe(def.label);
      if (maxBpm !== null) {
        expect(getZoneForBpm(maxBpm, 195)).toBe(def.label);
        expect(getZoneForBpm(maxBpm + 1, 195)).not.toBe(def.label);
      }
      if (minBpm > 0) expect(getZoneForBpm(minBpm - 1, 195)).not.toBe(def.label);
    }
  });

  test('Z2 at max 195 is 117–136', () => {
    const z2 = ZONE_DEFINITIONS.find(d => d.label === 'Z2')!;
    expect(zoneBpmRange(z2, 195)).toEqual({ minBpm: 117, maxBpm: 136 });
  });

  test('Z5 has no upper bound', () => {
    const z5 = ZONE_DEFINITIONS.find(d => d.label === 'Z5')!;
    expect(zoneBpmRange(z5, 200)).toEqual({ minBpm: 180, maxBpm: null });
  });

  test('invalid max HR → null', () => {
    expect(zoneBpmRange(ZONE_DEFINITIONS[0], 0)).toBeNull();
  });
});
