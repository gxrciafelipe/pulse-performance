/**
 * Heart rate settings rules. Pure module.
 *
 * DEFAULT_MAX_HR is a demo value only, not the user's measured max HR.
 */

export const DEFAULT_MAX_HR = 195;
export const MAX_HR_MIN = 100;
export const MAX_HR_MAX = 220;

export function isAcceptedMaxHr(value: number): boolean {
  return Number.isInteger(value) && value >= MAX_HR_MIN && value <= MAX_HR_MAX;
}

/**
 * Parses the max HR text field. Only plain digits are accepted (no sign,
 * decimal separator or spaces). Returns null when the value is not an
 * integer within [MAX_HR_MIN, MAX_HR_MAX].
 */
export function parseMaxHrInput(text: string): number | null {
  if (!/^\d{1,3}$/.test(text)) return null;
  const value = Number(text);
  return isAcceptedMaxHr(value) ? value : null;
}

/** Keeps only digits and limits to 3 characters, for the text field. */
export function sanitizeMaxHrInput(text: string): string {
  return text.replace(/\D/g, '').slice(0, 3);
}
