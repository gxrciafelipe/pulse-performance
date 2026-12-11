import { strings } from '../../strings';

/**
 * RR card value: 'N/A' when the source does not provide RR, null (shown as a
 * dash) when no RR came with the latest sample, otherwise the latest RR in ms.
 */
export function formatRr(rrMs: number[] | null): string | null {
  if (rrMs === null) return strings.live.notApplicable;
  if (rrMs.length === 0) return null;
  return String(Math.round(rrMs[rrMs.length - 1]));
}
