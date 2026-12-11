/**
 * Synthetic Heart Rate Measurement (0x2A37) packets for tests.
 *
 * Built from the Bluetooth SIG layout and the documented examples in the
 * project notes. These are NOT recordings of any real person or device.
 */

export function hex(str: string): Uint8Array {
  const clean = str.replace(/[\s-]/g, '');
  if (clean.length % 2 !== 0) throw new Error(`Odd hex length: ${str}`);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach(b => { binary += String.fromCharCode(b); });
  return btoa(binary);
}

export const HR_PACKETS = {
  /** Documented: flags 0x16, 75 BPM, one RR raw 0x0334 = 820 → 800.78125 ms */
  docExample75WithRr: '16 4B 34 03',
  /** Documented: invalid/unavailable HR (0 BPM), RR flag set but no RR bytes */
  docInvalidZero: '16 00',
  /** Documented: 75 BPM with two RR values (761 and 743 raw) */
  docTwoRr: '16 4B F9 02 E7 02',
  /** Minimal uint8, no contact support, no RR */
  uint8Minimal: '00 3C',
  /** uint16 HR = 300 (not clamped) */
  uint16High: '01 2C 01',
  /** uint8 with energy expended = 16 kJ */
  withEnergy: '08 4B 10 00',
  /** uint16 75 BPM, energy 1000 kJ, RR raw 1024 → 1000 ms */
  allFields: '19 4B 00 E8 03 00 04',
  /** Contact supported, not detected */
  contactNotDetected: '04 4B',
  /** Contact bit 1 set but not supported (bit 2 = 0) → unsupported */
  contactBitWithoutSupport: '02 4B',
  /** Two RR values of exactly 4000 ms (raw 4096) */
  rr4000Twice: '16 4B 00 10 00 10',
  /** RR flag with an odd trailing byte */
  rrTrailingByte: '10 4B 34',
  /** RR raw value zero */
  rrZero: '10 4B 00 00',
  /** Reserved flag bits set */
  reservedBits: 'E0 4B',
  /** Bytes after HR without RR flag */
  unexpectedTrailing: '00 4B 01',
  /** Empty packet */
  empty: '',
  /** uint16 flag but only one HR byte */
  truncatedUint16: '01 4B',
  /** Flags only, no HR byte */
  flagsOnly: '00',
  /** Energy flag set but only one energy byte */
  truncatedEnergy: '08 4B 10',
} as const;
