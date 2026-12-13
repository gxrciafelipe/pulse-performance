import {
  DEFAULT_MAX_HR,
  isAcceptedMaxHr,
  MAX_HR_MAX,
  MAX_HR_MIN,
  parseMaxHrInput,
  sanitizeMaxHrInput,
} from '../settings';

describe('max HR settings rules', () => {
  test('demo default is 195 within the accepted range 100–220', () => {
    expect(DEFAULT_MAX_HR).toBe(195);
    expect(MAX_HR_MIN).toBe(100);
    expect(MAX_HR_MAX).toBe(220);
    expect(isAcceptedMaxHr(DEFAULT_MAX_HR)).toBe(true);
  });

  test.each([
    ['100', 100],
    ['220', 220],
    ['187', 187],
  ])('accepts %s', (text, value) => {
    expect(parseMaxHrInput(text)).toBe(value);
  });

  test.each(['', '99', '221', '19', '1950', '0', '-150', '150.5', '15 0', 'abc', '1e2'])(
    'rejects %p',
    text => {
      expect(parseMaxHrInput(text)).toBeNull();
    },
  );

  test('rejects non-integers', () => {
    expect(isAcceptedMaxHr(150.5)).toBe(false);
    expect(isAcceptedMaxHr(NaN)).toBe(false);
  });

  test('sanitize keeps only digits, max 3 characters', () => {
    expect(sanitizeMaxHrInput('1a9-5')).toBe('195');
    expect(sanitizeMaxHrInput('1950')).toBe('195');
    expect(sanitizeMaxHrInput('18.5')).toBe('185');
    expect(sanitizeMaxHrInput('')).toBe('');
  });
});
