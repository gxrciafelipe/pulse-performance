import {
  parseHeartRateMeasurement,
  rawRrToMs,
  type HrMeasurementOk,
} from '../heartRateMeasurement';
import { HR_PACKETS, hex } from '../../../testing/hrPackets';

function parseOk(packet: string): HrMeasurementOk {
  const result = parseHeartRateMeasurement(hex(packet));
  if (!result.ok) throw new Error(`Expected ok parse for ${packet}, got ${result.error}`);
  return result;
}

describe('rawRrToMs', () => {
  test('converts 1/1024 s units to ms exactly', () => {
    expect(rawRrToMs(820)).toBe(800.78125);
    expect(rawRrToMs(1024)).toBe(1000);
    expect(rawRrToMs(4096)).toBe(4000);
  });
});

describe('parseHeartRateMeasurement — documented examples', () => {
  test('16-4B-34-03 → 75 BPM, contact detected, RR 800.78125 ms', () => {
    const r = parseOk(HR_PACKETS.docExample75WithRr);
    expect(r.flags).toBe(0x16);
    expect(r.bpmFormat).toBe('uint8');
    expect(r.bpm).toBe(75);
    expect(r.contact).toBe('detected');
    expect(r.rrPresentFlag).toBe(true);
    expect(r.rrRaw).toEqual([820]);
    expect(r.rrMs).toEqual([800.78125]);
    expect(r.energyExpendedKj).toBeNull();
    expect(r.anomalies).toEqual([]);
  });

  test('16-00 → unavailable (0 BPM is never a real value), RR flag without data', () => {
    const r = parseOk(HR_PACKETS.docInvalidZero);
    expect(r.rawBpm).toBe(0);
    expect(r.bpm).toBeNull();
    expect(r.rrMs).toEqual([]);
    expect(r.anomalies).toEqual(expect.arrayContaining(['zero_bpm', 'rr_flag_without_data']));
  });

  test('16-4B-F9-02-E7-02 → two RR values in order', () => {
    const r = parseOk(HR_PACKETS.docTwoRr);
    expect(r.bpm).toBe(75);
    expect(r.rrRaw).toEqual([761, 743]);
    expect(r.rrMs).toEqual([743.1640625, 725.5859375]);
  });
});

describe('parseHeartRateMeasurement — formats and optional fields', () => {
  test('uint8 minimal packet without contact support or RR', () => {
    const r = parseOk(HR_PACKETS.uint8Minimal);
    expect(r.bpm).toBe(60);
    expect(r.contact).toBe('unsupported');
    expect(r.rrPresentFlag).toBe(false);
    expect(r.rrMs).toEqual([]);
    expect(r.anomalies).toEqual([]);
  });

  test('uint16 little-endian value is not clamped', () => {
    const r = parseOk(HR_PACKETS.uint16High);
    expect(r.bpmFormat).toBe('uint16');
    expect(r.bpm).toBe(300);
  });

  test('uint16 value with high byte uses little-endian order', () => {
    const r = parseOk('01 00 01');
    expect(r.bpm).toBe(256);
  });

  test('energy expended field', () => {
    const r = parseOk(HR_PACKETS.withEnergy);
    expect(r.bpm).toBe(75);
    expect(r.energyExpendedKj).toBe(16);
    expect(r.anomalies).toEqual([]);
  });

  test('all fields: uint16 HR, energy and RR', () => {
    const r = parseOk(HR_PACKETS.allFields);
    expect(r.bpm).toBe(75);
    expect(r.energyExpendedKj).toBe(1000);
    expect(r.rrMs).toEqual([1000]);
    expect(r.contact).toBe('unsupported');
  });

  test('contact supported but not detected', () => {
    expect(parseOk(HR_PACKETS.contactNotDetected).contact).toBe('not_detected');
  });

  test('contact bit without support bit is unsupported', () => {
    expect(parseOk(HR_PACKETS.contactBitWithoutSupport).contact).toBe('unsupported');
  });

  test('repeated 4000 ms RR values are parsed, not filtered', () => {
    expect(parseOk(HR_PACKETS.rr4000Twice).rrMs).toEqual([4000, 4000]);
  });

  test('many RR values are all parsed', () => {
    const r = parseOk('10 50 00 04 00 04 00 04 00 04');
    expect(r.rrMs).toEqual([1000, 1000, 1000, 1000]);
  });
});

describe('parseHeartRateMeasurement — anomalies', () => {
  test('odd trailing RR byte is ignored and flagged', () => {
    const r = parseOk(HR_PACKETS.rrTrailingByte);
    expect(r.rrMs).toEqual([]);
    expect(r.anomalies).toContain('rr_trailing_byte');
  });

  test('complete RR pairs are kept when a trailing byte follows', () => {
    const r = parseOk('10 4B 34 03 01');
    expect(r.rrMs).toEqual([800.78125]);
    expect(r.anomalies).toContain('rr_trailing_byte');
  });

  test('zero RR is kept as raw but excluded from ms', () => {
    const r = parseOk(HR_PACKETS.rrZero);
    expect(r.rrRaw).toEqual([0]);
    expect(r.rrMs).toEqual([]);
    expect(r.anomalies).toContain('rr_zero');
  });

  test('reserved flag bits are flagged but do not prevent decoding', () => {
    const r = parseOk(HR_PACKETS.reservedBits);
    expect(r.bpm).toBe(75);
    expect(r.anomalies).toContain('reserved_flags_set');
  });

  test('trailing bytes without RR flag are flagged and not read as RR', () => {
    const r = parseOk(HR_PACKETS.unexpectedTrailing);
    expect(r.rrMs).toEqual([]);
    expect(r.anomalies).toContain('unexpected_trailing_bytes');
  });

  test('uint16 zero BPM is also unavailable', () => {
    const r = parseOk('01 00 00');
    expect(r.bpm).toBeNull();
    expect(r.anomalies).toContain('zero_bpm');
  });
});

describe('parseHeartRateMeasurement — malformed packets', () => {
  test('empty packet', () => {
    expect(parseHeartRateMeasurement(hex(HR_PACKETS.empty))).toEqual({
      ok: false, error: 'empty', flags: null, byteLength: 0,
    });
  });

  test('flags only', () => {
    expect(parseHeartRateMeasurement(hex(HR_PACKETS.flagsOnly))).toEqual({
      ok: false, error: 'truncated_bpm', flags: 0, byteLength: 1,
    });
  });

  test('uint16 flag with one HR byte', () => {
    expect(parseHeartRateMeasurement(hex(HR_PACKETS.truncatedUint16))).toEqual({
      ok: false, error: 'truncated_bpm', flags: 1, byteLength: 2,
    });
  });

  test('energy flag with one energy byte', () => {
    expect(parseHeartRateMeasurement(hex(HR_PACKETS.truncatedEnergy))).toEqual({
      ok: false, error: 'truncated_energy', flags: 8, byteLength: 3,
    });
  });
});
