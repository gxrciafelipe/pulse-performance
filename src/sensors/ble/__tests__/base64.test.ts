import { base64ToBytes } from '../base64';
import { hex, toBase64 } from '../../../testing/hrPackets';

describe('base64ToBytes', () => {
  test('decodes a documented HR packet', () => {
    // 16 4B 34 03
    expect(Array.from(base64ToBytes('Fks0Aw=='))).toEqual([0x16, 0x4b, 0x34, 0x03]);
  });

  test('round-trips arbitrary bytes including 0x00 and 0xFF', () => {
    const bytes = hex('00 FF 10 80 7F');
    expect(Array.from(base64ToBytes(toBase64(bytes)))).toEqual(Array.from(bytes));
  });

  test('empty string gives empty array', () => {
    expect(base64ToBytes('')).toHaveLength(0);
  });
});
