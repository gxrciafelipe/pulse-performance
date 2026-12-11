import {
  assessSampleQuality,
  computeQualityCoverage,
  computeRrMismatch,
  DEFAULT_QUALITY_THRESHOLDS,
  hasRepeatedArtifactRr,
  type QualityHistoryEntry,
  type QualityInput,
  type QualityThresholds,
} from '../signalQuality';
import { FIXTURE_SAMPLES_BASIC, FIXTURE_SAMPLES_EMPTY } from '../../testing/fixtures';

const T = DEFAULT_QUALITY_THRESHOLDS;

function input(overrides: Partial<QualityInput> = {}): QualityInput {
  return {
    monotonicMs: 10_000,
    parseOk: true,
    bpm: 75,
    zeroBpm: false,
    rrMs: [800],
    rrIrregular: false,
    contact: 'detected',
    connected: true,
    ...overrides,
  };
}

function entry(overrides: Partial<QualityHistoryEntry> = {}): QualityHistoryEntry {
  return { monotonicMs: 9_000, bpm: 75, rrMs: [800], rrMismatch: false, ...overrides };
}

describe('assessSampleQuality — unavailable / unknown', () => {
  test('not connected → unknown', () => {
    expect(assessSampleQuality(input({ connected: false }), [])).toMatchObject({
      quality: 'unknown', reasons: ['not_connected'],
    });
  });

  test('malformed packet → unavailable', () => {
    expect(assessSampleQuality(input({ parseOk: false, bpm: null }), [])).toMatchObject({
      quality: 'unavailable', reasons: ['malformed'],
    });
  });

  test('zero BPM → unavailable, never a real value', () => {
    const r = assessSampleQuality(input({ bpm: null, zeroBpm: true, rrMs: [] }), []);
    expect(r.quality).toBe('unavailable');
    expect(r.reasons).toContain('zero_bpm');
  });

});

describe('assessSampleQuality — contact', () => {
  test('contact supported but not detected → suspect, value kept and labeled', () => {
    const r = assessSampleQuality(input({ contact: 'not_detected' }), []);
    expect(r.quality).toBe('suspect');
    expect(r.reasons).toContain('no_contact');
  });
});

describe('assessSampleQuality — window thresholds of 1', () => {
  test('mismatchMinSamples = 1 flags a single mismatch regardless of history', () => {
    const t: QualityThresholds = { ...T, mismatchMinSamples: 1, abruptChangeBpm: null };
    const r = assessSampleQuality(input({ bpm: 120, rrMs: [800] }), [entry(), entry()], t);
    expect(r.reasons).toContain('rr_bpm_mismatch');
  });

  test('rrWindowPackets = 1 uses only the current packet RR', () => {
    const t: QualityThresholds = { ...T, rrWindowPackets: 1 };
    // history RR 400 ms (150 bpm) would cause a mismatch if included
    expect(computeRrMismatch(75, [800], [entry({ rrMs: [400, 400, 400] })], t)).toBe(false);
  });
});

describe('assessSampleQuality — consistent', () => {
  test('normal reading with matching RR → consistent with no reasons', () => {
    expect(assessSampleQuality(input(), [entry()])).toEqual({
      quality: 'consistent', reasons: [], rrMismatch: false,
    });
  });

  test('high BPM alone is NOT marked suspect (210 BPM with coherent RR)', () => {
    const rr = 60000 / 210;
    const history = [entry({ bpm: 208, rrMs: [rr], monotonicMs: 9_000 })];
    const r = assessSampleQuality(input({ bpm: 210, rrMs: [rr] }), history);
    expect(r.quality).toBe('consistent');
  });

  test('high BPM without RR and no upper limit configured → consistent', () => {
    const r = assessSampleQuality(input({ bpm: 230, rrMs: [], contact: 'unsupported' }), []);
    expect(r.quality).toBe('consistent');
    expect(r.reasons).toEqual(['no_cross_check']);
  });

  test('no RR and no contact support → consistent with no_cross_check', () => {
    const r = assessSampleQuality(input({ rrMs: [], contact: 'unsupported' }), []);
    expect(r).toMatchObject({ quality: 'consistent', reasons: ['no_cross_check'] });
  });

  test('no RR but contact detected → consistent without no_cross_check', () => {
    const r = assessSampleQuality(input({ rrMs: [] }), []);
    expect(r).toMatchObject({ quality: 'consistent', reasons: [] });
  });

  test('irregular RR field is recorded as a reason but not suspect by itself', () => {
    const r = assessSampleQuality(input({ rrMs: [], rrIrregular: true }), []);
    expect(r).toMatchObject({ quality: 'consistent', reasons: ['rr_anomaly'] });
  });
});

describe('assessSampleQuality — repeated 4000 ms RR', () => {
  test('single 4000 ms RR is not suspect', () => {
    const r = assessSampleQuality(input({ rrMs: [4000] }), [entry()]);
    expect(r.reasons).not.toContain('rr_repeated_4000');
  });

  test('two 4000 ms RR in one packet → suspect', () => {
    const r = assessSampleQuality(input({ rrMs: [4000, 4000] }), [entry()]);
    expect(r.quality).toBe('suspect');
    expect(r.reasons).toContain('rr_repeated_4000');
  });

  test('4000 ms repeated across consecutive packets → suspect', () => {
    const r = assessSampleQuality(input({ rrMs: [4000] }), [entry({ rrMs: [4000] })]);
    expect(r.reasons).toContain('rr_repeated_4000');
  });

  test('tolerance boundary: 4010 counts, 4011 does not', () => {
    expect(hasRepeatedArtifactRr([4010], [entry({ rrMs: [3990] })], T)).toBe(true);
    expect(hasRepeatedArtifactRr([4011], [entry({ rrMs: [4000] })], T)).toBe(false);
  });

  test('old run that does not include the current packet is not flagged', () => {
    expect(hasRepeatedArtifactRr([4000], [entry({ rrMs: [4000, 4000, 800] })], T)).toBe(false);
  });
});

describe('assessSampleQuality — RR vs reported BPM mismatch', () => {
  // RR 800 ms → 75 BPM derived; reported 120 → mismatch (|45| > max(15, 18))
  const mismatching = input({ bpm: 120, rrMs: [800] });

  test('computeRrMismatch detects disagreement beyond the limit', () => {
    expect(computeRrMismatch(120, [800], [], T)).toBe(true);
    expect(computeRrMismatch(75, [800], [], T)).toBe(false);
  });

  test('limit boundary: abs 15 at low BPM, exactly at limit is not a mismatch', () => {
    // RR 1000 → 60 derived. bpm 75 → diff 15, limit max(15, 11.25) = 15 → not > 15
    expect(computeRrMismatch(75, [1000], [], T)).toBe(false);
    expect(computeRrMismatch(76, [1000], [], T)).toBe(true);
  });

  test('relative limit dominates at high BPM', () => {
    // RR 300 → 200 derived. bpm 175 → diff 25, limit max(15, 26.25) → no mismatch
    expect(computeRrMismatch(175, [300], [], T)).toBe(false);
  });

  test('no RR in current packet → no mismatch evaluation', () => {
    expect(computeRrMismatch(120, [], [entry()], T)).toBe(false);
  });

  test('artifact 4000 ms RR are excluded from the RR-derived HR', () => {
    expect(computeRrMismatch(75, [4000, 800], [], T)).toBe(false);
  });

  test('transient mismatch (< 5 consecutive) is not suspect', () => {
    const history = [entry(), entry({ rrMismatch: true }), entry({ rrMismatch: true })];
    const r = assessSampleQuality(mismatching, history);
    expect(r.rrMismatch).toBe(true);
    expect(r.reasons).not.toContain('rr_bpm_mismatch');
  });

  test('sustained mismatch (5 consecutive) → suspect', () => {
    const history = Array.from({ length: 4 }, (_, i) =>
      entry({ monotonicMs: 5_000 + i * 1000, bpm: 120, rrMs: [800], rrMismatch: true }),
    );
    const r = assessSampleQuality(mismatching, history);
    expect(r.quality).toBe('suspect');
    expect(r.reasons).toContain('rr_bpm_mismatch');
  });
});

describe('assessSampleQuality — abrupt change', () => {
  test('jump > 30 BPM within 2 s → suspect', () => {
    const r = assessSampleQuality(
      input({ bpm: 120, rrMs: [] }),
      [entry({ bpm: 80, rrMs: [], monotonicMs: 9_000 })],
    );
    expect(r.reasons).toContain('abrupt_change');
  });

  test('jump of exactly 30 BPM is not abrupt', () => {
    const r = assessSampleQuality(
      input({ bpm: 110, rrMs: [] }),
      [entry({ bpm: 80, rrMs: [], monotonicMs: 9_000 })],
    );
    expect(r.reasons).not.toContain('abrupt_change');
  });

  test('large change after more than 2 s is not abrupt', () => {
    const r = assessSampleQuality(
      input({ bpm: 120, rrMs: [] }),
      [entry({ bpm: 80, rrMs: [], monotonicMs: 7_000 })],
    );
    expect(r.reasons).not.toContain('abrupt_change');
  });

  test('rule can be disabled', () => {
    const t: QualityThresholds = { ...T, abruptChangeBpm: null };
    const r = assessSampleQuality(
      input({ bpm: 120, rrMs: [] }),
      [entry({ bpm: 80, rrMs: [], monotonicMs: 9_000 })],
      t,
    );
    expect(r.reasons).not.toContain('abrupt_change');
  });
});

describe('assessSampleQuality — optional upper limit', () => {
  test('disabled by default', () => {
    expect(T.upperLimitBpm).toBeNull();
  });

  test('when configured, values above it are suspect (not removed)', () => {
    const t: QualityThresholds = { ...T, upperLimitBpm: 200 };
    const r = assessSampleQuality(input({ bpm: 201, rrMs: [] }), [], t);
    expect(r.quality).toBe('suspect');
    expect(r.reasons).toContain('above_configured_limit');
  });
});

describe('computeQualityCoverage', () => {
  test('empty samples → zero totals and fractions', () => {
    const c = computeQualityCoverage(FIXTURE_SAMPLES_EMPTY);
    expect(c.total).toBe(0);
    expect(c.fractions).toEqual({ consistent: 0, suspect: 0, unavailable: 0, unknown: 0 });
  });

  test('counts by quality', () => {
    const c = computeQualityCoverage(FIXTURE_SAMPLES_BASIC);
    expect(c.total).toBe(13);
    expect(c.counts).toEqual({ consistent: 10, suspect: 1, unavailable: 2, unknown: 0 });
    expect(c.fractions.consistent).toBeCloseTo(10 / 13);
  });
});
