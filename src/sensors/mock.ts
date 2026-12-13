/**
 * Deterministic mock sensor adapter.
 *
 * Simulates a heart rate sensor going through a scripted scenario:
 *   Phase 0 (0–30s):  connected, consistent quality, BPM 65→130 (warmup)
 *   Phase 1 (30–60s): connected, consistent quality, BPM steady ~130
 *   Phase 2 (60–70s): no_signal (contact lost)
 *   Phase 3 (70–80s): reconnecting
 *   Phase 4 (80–90s): connected, suspect quality, erratic values
 *   Phase 5 (90s+):   connected, consistent quality, BPM 130→80 (cooldown), then ~80 plateau
 *
 * All samples are labeled source: 'mock'. Simulated mode must be shown clearly.
 */

import type { HrSample, SensorState } from '../domain/types';
import type {
  SensorAdapter,
  SensorCapabilities,
  SensorStateListener,
  HrSampleListener,
  BatteryListener,
} from './contracts';
import { systemClock, type Clock } from './clock';

const SAMPLE_INTERVAL_MS = 1000;

interface Phase {
  startS: number;
  endS: number;
  state: SensorState;
  quality: HrSample['quality'];
  reasons: HrSample['reasons'];
  bpmFn: (elapsedS: number) => number | null;
}

const PHASES: Phase[] = [
  {
    startS: 0, endS: 30,
    state: 'connected', quality: 'consistent', reasons: [],
    bpmFn: (s) => Math.round(65 + (s / 30) * 65 + 5 * Math.sin(s * 0.5)),
  },
  {
    startS: 30, endS: 60,
    state: 'connected', quality: 'consistent', reasons: [],
    bpmFn: (s) => Math.round(130 + 8 * Math.sin(s * 0.3)),
  },
  {
    startS: 60, endS: 70,
    state: 'no_signal', quality: 'unavailable', reasons: ['stale'],
    bpmFn: () => null,
  },
  {
    startS: 70, endS: 80,
    state: 'reconnecting', quality: 'unknown', reasons: ['not_connected'],
    bpmFn: () => null,
  },
  {
    startS: 80, endS: 90,
    state: 'connected', quality: 'suspect', reasons: ['abrupt_change'],
    bpmFn: (s) => Math.round(130 + 30 * Math.sin(s * 2.0)),
  },
  {
    startS: 90, endS: Infinity,
    state: 'connected', quality: 'consistent', reasons: [],
    // Cooldown to ~80 bpm, then plateau: values never fall to 0 or below in long sessions.
    bpmFn: (s) => Math.round(Math.max(80, 130 - ((s - 90) / 60) * 50) + 5 * Math.sin(s * 0.4)),
  },
];

function getPhase(elapsedS: number): Phase {
  for (const phase of PHASES) {
    if (elapsedS >= phase.startS && elapsedS < phase.endS) {
      return phase;
    }
  }
  return PHASES[PHASES.length - 1];
}

export class MockSensorAdapter implements SensorAdapter {
  readonly id = 'mock-sensor-01';
  readonly displayName = 'Mock Sensor (Simulated)';
  readonly source = 'mock' as const;
  readonly capabilities: SensorCapabilities = {
    heartRate: true,
    battery: true,
    rrIntervals: false,
  };

  private _state: SensorState = 'idle';
  private _batteryPercent: number | null = 72;
  private _intervalId: ReturnType<typeof setInterval> | null = null;
  /** Monotonic start time; null when stopped */
  private _startMonoMs: number | null = null;
  private readonly _clock: Clock;

  private _stateListeners: Set<SensorStateListener> = new Set();
  private _sampleListeners: Set<HrSampleListener> = new Set();
  private _batteryListeners: Set<BatteryListener> = new Set();

  constructor(options: { clock?: Clock } = {}) {
    this._clock = options.clock ?? systemClock;
  }

  get state(): SensorState { return this._state; }
  get batteryPercent(): number | null { return this._batteryPercent; }

  start(): void {
    if (this._intervalId !== null) return;

    this._startMonoMs = this._clock.monotonicMs();
    this._emitState('connecting');

    setTimeout(() => {
      if (this._startMonoMs === null) return;
      this._emitState('connected');
      this._tick();
      this._intervalId = setInterval(() => this._tick(), SAMPLE_INTERVAL_MS);
    }, 500);
  }

  stop(): void {
    if (this._intervalId !== null) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
    this._startMonoMs = null;
    this._emitState('idle');
  }

  onStateChange(listener: SensorStateListener): () => void {
    this._stateListeners.add(listener);
    return () => this._stateListeners.delete(listener);
  }

  onSample(listener: HrSampleListener): () => void {
    this._sampleListeners.add(listener);
    return () => this._sampleListeners.delete(listener);
  }

  onBattery(listener: BatteryListener): () => void {
    this._batteryListeners.add(listener);
    return () => this._batteryListeners.delete(listener);
  }

  private _tick(): void {
    if (this._startMonoMs === null) return;

    // Elapsed time from the monotonic clock; UTC only for the stored timestamp.
    const elapsedMs = this._clock.monotonicMs() - this._startMonoMs;
    const elapsedS = elapsedMs / 1000;

    const phase = getPhase(elapsedS);

    if (phase.state !== this._state) {
      this._emitState(phase.state);
    }

    const bpm = phase.bpmFn(elapsedS);

    const sample: HrSample = {
      elapsedMs,
      timestampMs: this._clock.nowUtcMs(),
      bpm,
      quality: phase.quality,
      reasons: phase.reasons,
      // Mock source does not provide RR intervals; never derive RR from BPM.
      rrMs: null,
      contact: null,
      source: 'mock',
    };

    this._sampleListeners.forEach(l => l(sample));
  }

  private _emitState(state: SensorState): void {
    this._state = state;
    this._stateListeners.forEach(l => l(state));
  }
}
