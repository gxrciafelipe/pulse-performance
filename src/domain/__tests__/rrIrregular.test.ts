import {
  assessSampleQuality,
  DEFAULT_QUALITY_THRESHOLDS,
  hasIrregularRr,
  type QualityAssessment,
  type QualityHistoryEntry,
  type QualityThresholds,
} from '../signalQuality';
import {
  RR_ALTERNATING_NOISY,
  RR_EXACTLY_20_PERCENT,
  RR_SINGLE_JUMP,
  RR_STABLE,
  RR_STABLE_WITH_ARTIFACTS,
} from '../../testing/rrFixtures';

const T = DEFAULT_QUALITY_THRESHOLDS;
const HISTORY_SIZE = 10; // same as the BLE adapter

/** Feeds packets (one array of RR per packet) like the BLE adapter does. */
function feed(
  packets: number[][],
  bpm: number | null = 75,
  t: QualityThresholds = T,
): QualityAssessment[] {
  let history: QualityHistoryEntry[] = [];
  return packets.map((rrMs, i) => {
    const monotonicMs = i * 1000;
    const a = assessSampleQuality(
      {
        monotonicMs, parseOk: true, bpm, zeroBpm: false, rrMs,
        rrIrregular: false, contact: 'detected', connected: true,
      },
      history,
      t,
    );
    history = [
      ...history.slice(-(HISTORY_SIZE - 1)),
      { monotonicMs, bpm, rrMs, rrMismatch: a.rrMismatch },
    ];
    return a;
  });
}

const onePerPacket = (rr: number[]) => rr.map(v => [v]);
const flagged = (a: QualityAssessment) => a.reasons.includes('rr_irregular');

describe('rr_irregular defaults', () => {
  test('20% fraction, ≥3 jumps in 10 intervals, at least 6 intervals', () => {
    expect(T.rrIrregularFraction).toBe(0.2);
    expect(T.rrIrregularMinJumps).toBe(3);
    expect(T.rrIrregularWindowIntervals).toBe(10);
    expect(T.rrIrregularMinIntervals).toBe(6);
  });
});

describe('rr_irregular rule', () => {
  test('stable RR is never flagged', () => {
    expect(feed(onePerPacket(RR_STABLE)).some(flagged)).toBe(false);
  });

  test('alternating short/long RR is flagged as suspect once enough intervals exist', () => {
    const results = feed(onePerPacket(RR_ALTERNATING_NOISY));
    // Fewer than 6 intervals: not evaluated.
    results.slice(0, 5).forEach(a => expect(flagged(a)).toBe(false));
    results.slice(5).forEach(a => {
      expect(flagged(a)).toBe(true);
      expect(a.quality).toBe('suspect');
    });
  });

  test('a single isolated jump is not flagged', () => {
    expect(feed(onePerPacket(RR_SINGLE_JUMP)).some(flagged)).toBe(false);
  });

  test('jumps of exactly the threshold are not counted (strict comparison)', () => {
    expect(feed(onePerPacket(RR_EXACTLY_20_PERCENT)).some(flagged)).toBe(false);
  });

  test('~4000 ms artifact values are excluded from the window', () => {
    const results = feed(onePerPacket(RR_STABLE_WITH_ARTIFACTS));
    expect(results.some(flagged)).toBe(false);
  });

  test('packet without RR is not evaluated even after irregular history', () => {
    const results = feed([...onePerPacket(RR_ALTERNATING_NOISY), []]);
    expect(flagged(results[results.length - 1])).toBe(false);
  });

  test('irregular history alone does not flag a packet whose RR continues smoothly', () => {
    // History is noisy, but the current RR does not jump relative to the previous one.
    const history: QualityHistoryEntry[] = RR_ALTERNATING_NOISY.map((rr, i) => ({
      monotonicMs: i * 1000, bpm: 75, rrMs: [rr], rrMismatch: false,
    }));
    expect(hasIrregularRr([1040], history, T)).toBe(false); // previous is 1045
    expect(hasIrregularRr([400], history, T)).toBe(true);
  });

  test('multiple RR values in one packet are all evaluated', () => {
    const results = feed([[800, 810], [805, 800], [380, 1060, 390, 1050]]);
    expect(flagged(results[2])).toBe(true);
  });

  test('null fraction disables the rule', () => {
    const t: QualityThresholds = { ...T, rrIrregularFraction: null };
    expect(feed(onePerPacket(RR_ALTERNATING_NOISY), 75, t).some(flagged)).toBe(false);
  });

  test('threshold is configurable (25% still flags the alternating pattern, 200% does not)', () => {
    expect(feed(onePerPacket(RR_ALTERNATING_NOISY), 75, { ...T, rrIrregularFraction: 0.25 }).some(flagged)).toBe(true);
    expect(feed(onePerPacket(RR_ALTERNATING_NOISY), 75, { ...T, rrIrregularFraction: 2 }).some(flagged)).toBe(false);
  });

  test('combines with rr_bpm_mismatch: both reasons kept, value not discarded', () => {
    // Reported 40 bpm; the RR median is either ≈400 ms (150 bpm) or ≈1045 ms (≈57 bpm),
    // both beyond the mismatch limit, so the mismatch is sustained.
    const results = feed(onePerPacket(RR_ALTERNATING_NOISY), 40);
    const last = results[results.length - 1];
    expect(last.quality).toBe('suspect');
    expect(last.reasons).toEqual(expect.arrayContaining(['rr_irregular', 'rr_bpm_mismatch']));
  });

  test('BPM-only packets (no RR anywhere) are unaffected', () => {
    const results = feed([[], [], [], [], [], [], [], []]);
    expect(results.some(flagged)).toBe(false);
  });
});
