/**
 * Session engine: explicit start/end lifecycle (no pause in MVP).
 *
 * Pure module: no React, no timers, no clocks. Callers pass monotonic and UTC
 * times explicitly so behavior is deterministic and testable.
 *
 * Rules:
 * - Sport, source and max HR are fixed at start.
 * - Samples from a different source are rejected and counted (mock and live
 *   never silently mix).
 * - Samples whose elapsedMs is before the previous accepted sample (or not a
 *   finite non-negative number) are rejected and counted. Equal elapsedMs is
 *   accepted (coarse clocks can stamp two notifications with the same ms).
 * - Duration comes from the monotonic clock; endedAt = startedAt + duration.
 * - App interruptions are recorded for information only; no samples are
 *   synthesized. Freshness limits turn the gap into "no data".
 * - Sample elapsedMs is relative to the adapter start, which the caller starts
 *   immediately after session start, so it is treated as session elapsed time.
 */

import type { HrSample, SampleSource, Session, Sport } from './types';

export interface SessionStartParams {
  sport: Sport;
  source: SampleSource;
  maxHr: number;
  startUtcMs: number;
  startMonoMs: number;
}

/** Persistence seam: SQLite (M06) plugs in here without touching screens. */
export interface SessionSink {
  onSessionEnded(session: Session): void;
}

let sessionCounter = 0;

/**
 * Difference between wall-clock and monotonic duration above which the
 * session is flagged (e.g. the monotonic clock paused while the phone slept).
 */
export const CLOCK_DISCREPANCY_THRESHOLD_MS = 5000;

/** Wall-clock minus monotonic duration when it exceeds the threshold; otherwise null. */
export function clockDiscrepancyMs(session: Session): number | null {
  if (session.durationMs === null || session.wallClockDurationMs === null) return null;
  const diff = session.wallClockDurationMs - session.durationMs;
  return Math.abs(diff) > CLOCK_DISCREPANCY_THRESHOLD_MS ? diff : null;
}

export type AddSampleResult = 'accepted' | 'rejected_source' | 'rejected_order' | 'not_running';

export class SessionEngine {
  private _session: Session | null = null;
  private _startMonoMs = 0;
  private _interruptionStartMono: number | null = null;

  constructor(private readonly _sink?: SessionSink) {}

  get isRunning(): boolean {
    return this._session !== null;
  }

  /** Current running session snapshot (immutable updates), or null. */
  get session(): Session | null {
    return this._session;
  }

  start(params: SessionStartParams): Session {
    if (this._session !== null) {
      throw new Error('SessionEngine.start: a session is already running');
    }
    this._startMonoMs = params.startMonoMs;
    this._interruptionStartMono = null;
    this._session = {
      id: `${params.source}-${params.startUtcMs}-${(++sessionCounter).toString(36)}`,
      sport: params.sport,
      source: params.source,
      startedAt: params.startUtcMs,
      endedAt: null,
      durationMs: null,
      status: 'running',
      maxHr: params.maxHr,
      wallClockDurationMs: null,
      samples: [],
      interruptions: [],
      rejectedSourceCount: 0,
      rejectedOrderCount: 0,
    };
    return this._session;
  }

  elapsedMs(nowMonoMs: number): number {
    if (this._session === null) return 0;
    return Math.max(0, nowMonoMs - this._startMonoMs);
  }

  addSample(sample: HrSample): AddSampleResult {
    const session = this._session;
    if (session === null) return 'not_running';

    if (sample.source !== session.source) {
      this._session = { ...session, rejectedSourceCount: session.rejectedSourceCount + 1 };
      return 'rejected_source';
    }
    const last = session.samples[session.samples.length - 1];
    if (
      !Number.isFinite(sample.elapsedMs) ||
      sample.elapsedMs < 0 ||
      (last !== undefined && sample.elapsedMs < last.elapsedMs)
    ) {
      this._session = { ...session, rejectedOrderCount: session.rejectedOrderCount + 1 };
      return 'rejected_order';
    }
    this._session = { ...session, samples: [...session.samples, sample] };
    return 'accepted';
  }

  /** App left the foreground. Repeated calls keep the first start. */
  beginInterruption(nowMonoMs: number): void {
    const session = this._session;
    if (session === null || this._interruptionStartMono !== null) return;
    this._interruptionStartMono = nowMonoMs;
    this._session = {
      ...session,
      interruptions: [
        ...session.interruptions,
        { fromElapsedMs: this.elapsedMs(nowMonoMs), toElapsedMs: null },
      ],
    };
  }

  /** App returned to the foreground. */
  endInterruption(nowMonoMs: number): void {
    const session = this._session;
    if (session === null || this._interruptionStartMono === null) return;
    this._interruptionStartMono = null;
    this._session = { ...session, interruptions: closeOpenInterruption(session, this.elapsedMs(nowMonoMs)) };
  }

  /**
   * Ends the running session. Returns null (no-op) when none is running.
   * endUtcMs is used only to record the wall-clock duration next to the
   * monotonic one, so a suspended monotonic clock can be detected.
   */
  end(endMonoMs: number, endUtcMs?: number): Session | null {
    const session = this._session;
    if (session === null) return null;
    const durationMs = this.elapsedMs(endMonoMs);
    const ended: Session = {
      ...session,
      status: 'ended',
      durationMs,
      endedAt: session.startedAt + durationMs,
      wallClockDurationMs: endUtcMs === undefined ? null : endUtcMs - session.startedAt,
      interruptions: closeOpenInterruption(session, durationMs),
    };
    this._session = null;
    this._interruptionStartMono = null;
    this._sink?.onSessionEnded(ended);
    return ended;
  }
}

function closeOpenInterruption(session: Session, toElapsedMs: number) {
  return session.interruptions.map(i => (i.toElapsedMs === null ? { ...i, toElapsedMs } : i));
}
