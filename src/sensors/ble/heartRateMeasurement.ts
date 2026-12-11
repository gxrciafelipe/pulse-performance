/**
 * Bluetooth SIG Heart Rate Measurement (characteristic 0x2A37) parser.
 *
 * Pure function: bytes in, typed result out. No BLE library imports.
 *
 * Layout (Heart Rate Service 1.0):
 *   byte 0      flags
 *     bit 0     HR value format: 0 = uint8, 1 = uint16 little-endian
 *     bit 1     sensor contact detected (meaningful only when bit 2 = 1)
 *     bit 2     sensor contact supported
 *     bit 3     energy expended present (uint16 LE, kJ)
 *     bit 4     RR intervals present (uint16 LE each, unit 1/1024 s)
 *     bits 5–7  reserved
 *   then HR value, optional energy, then zero or more RR values.
 *
 * Rules (see CLAUDE.md / CLAUDE.local.md):
 *   - Truncated mandatory fields → parse error (no value is invented).
 *   - 0 BPM → bpm null with anomaly 'zero_bpm' (never treated as a real value).
 *   - RR flag set without RR bytes → empty RR with anomaly (not an error).
 *   - RR ms = raw * 1000 / 1024. RR is never derived from BPM.
 *   - High BPM is not clamped or rejected here.
 */

import type { HrContactStatus } from '../../domain/types';

export type HrParseAnomaly =
  | 'zero_bpm'
  | 'rr_flag_without_data'
  | 'rr_trailing_byte'
  | 'rr_zero'
  | 'unexpected_trailing_bytes'
  | 'reserved_flags_set';

export type HrParseError = 'empty' | 'truncated_bpm' | 'truncated_energy';

export interface HrMeasurementOk {
  ok: true;
  flags: number;
  bpmFormat: 'uint8' | 'uint16';
  /** BPM exactly as transmitted, including 0 */
  rawBpm: number;
  /** BPM usable as a value; null when the sensor sent 0 */
  bpm: number | null;
  contact: HrContactStatus;
  energyExpendedKj: number | null;
  /** RR raw values in 1/1024 s, in packet order, including zeros */
  rrRaw: number[];
  /** RR in ms for non-zero raw values, in packet order */
  rrMs: number[];
  /** Whether flags bit 4 (RR present) was set */
  rrPresentFlag: boolean;
  anomalies: HrParseAnomaly[];
}

export interface HrMeasurementError {
  ok: false;
  error: HrParseError;
  flags: number | null;
  byteLength: number;
}

export type HrMeasurement = HrMeasurementOk | HrMeasurementError;

const FLAG_UINT16 = 0x01;
const FLAG_CONTACT_DETECTED = 0x02;
const FLAG_CONTACT_SUPPORTED = 0x04;
const FLAG_ENERGY = 0x08;
const FLAG_RR = 0x10;
const FLAG_RESERVED = 0xe0;

/** Converts a raw RR value (1/1024 s) to milliseconds. */
export function rawRrToMs(raw: number): number {
  return (raw * 1000) / 1024;
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function decodeContact(flags: number): HrContactStatus {
  if ((flags & FLAG_CONTACT_SUPPORTED) === 0) return 'unsupported';
  return (flags & FLAG_CONTACT_DETECTED) !== 0 ? 'detected' : 'not_detected';
}

export function parseHeartRateMeasurement(bytes: Uint8Array): HrMeasurement {
  const len = bytes.length;
  if (len === 0) {
    return { ok: false, error: 'empty', flags: null, byteLength: 0 };
  }

  const flags = bytes[0];
  const anomalies: HrParseAnomaly[] = [];
  if ((flags & FLAG_RESERVED) !== 0) anomalies.push('reserved_flags_set');

  // ── Heart rate value ──
  const isUint16 = (flags & FLAG_UINT16) !== 0;
  let offset = 1;
  let rawBpm: number;
  if (isUint16) {
    if (len < offset + 2) return { ok: false, error: 'truncated_bpm', flags, byteLength: len };
    rawBpm = readUint16LE(bytes, offset);
    offset += 2;
  } else {
    if (len < offset + 1) return { ok: false, error: 'truncated_bpm', flags, byteLength: len };
    rawBpm = bytes[offset];
    offset += 1;
  }

  let bpm: number | null = rawBpm;
  if (rawBpm === 0) {
    bpm = null;
    anomalies.push('zero_bpm');
  }

  // ── Energy expended ──
  let energyExpendedKj: number | null = null;
  if ((flags & FLAG_ENERGY) !== 0) {
    if (len < offset + 2) return { ok: false, error: 'truncated_energy', flags, byteLength: len };
    energyExpendedKj = readUint16LE(bytes, offset);
    offset += 2;
  }

  // ── RR intervals ──
  const rrPresentFlag = (flags & FLAG_RR) !== 0;
  const rrRaw: number[] = [];
  const rrMs: number[] = [];
  const remaining = len - offset;

  if (rrPresentFlag) {
    if (remaining === 0) {
      anomalies.push('rr_flag_without_data');
    } else {
      const pairs = Math.floor(remaining / 2);
      for (let i = 0; i < pairs; i++) {
        const raw = readUint16LE(bytes, offset + i * 2);
        rrRaw.push(raw);
        if (raw === 0) continue;
        rrMs.push(rawRrToMs(raw));
      }
      if (rrRaw.some(r => r === 0)) anomalies.push('rr_zero');
      if (remaining % 2 !== 0) anomalies.push('rr_trailing_byte');
    }
  } else if (remaining > 0) {
    anomalies.push('unexpected_trailing_bytes');
  }

  return {
    ok: true,
    flags,
    bpmFormat: isUint16 ? 'uint16' : 'uint8',
    rawBpm,
    bpm,
    contact: decodeContact(flags),
    energyExpendedKj,
    rrRaw,
    rrMs,
    rrPresentFlag,
    anomalies,
  };
}
