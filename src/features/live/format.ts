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

/** Duration as "Xm Ys" (or "Xh Ym" from one hour) for summaries. */
export function formatMinSec(ms: number): string {
  const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m ${s}s`;
}

/** Rounded BPM for display, or null (dash) when unknown. */
export function formatBpm(bpm: number | null): string | null {
  return bpm === null ? null : String(Math.round(bpm));
}
