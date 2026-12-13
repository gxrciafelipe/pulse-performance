/**
 * Generic BLE Heart Rate adapter (standard 0x180D / 0x2A37).
 *
 * Pipeline: raw packet → SIG parser → provisional quality → HrSample.
 * Responsibilities:
 *   - map connection state to SensorState
 *   - emit ONE gap marker (bpm null) on staleness or loss of connection;
 *     never repeat or freeze the last value
 *   - record source 'ble', UTC receive time and monotonic elapsed time
 *
 * It never falls back to simulated data.
 */

import type { BleConnectionState, HrSample, QualityReason, SensorState } from '../../domain/types';
import {
  assessSampleQuality,
  DEFAULT_QUALITY_THRESHOLDS,
  type QualityHistoryEntry,
  type QualityThresholds,
} from '../../domain/signalQuality';
import { DEFAULT_FRESHNESS_MS } from '../../domain/sessionMath';
import type {
  BatteryListener,
  HrSampleListener,
  SensorAdapter,
  SensorCapabilities,
  SensorStateListener,
} from '../contracts';
import { systemClock, type Clock } from '../clock';
import type { HrPacket } from './connectionManager';
import { parseHeartRateMeasurement } from './heartRateMeasurement';

/**
 * Default stale timeout. Same value as the session freshness timeout so the UI
 * "no fresh data" state and session statistics agree. Experimental.
 */
export const DEFAULT_STALE_TIMEOUT_MS = DEFAULT_FRESHNESS_MS;
const HISTORY_SIZE = 10;

/** The subset of the connection manager this adapter needs (eases testing). */
export interface HrPacketSource {
  readonly connectionState: BleConnectionState;
  readonly batteryPercent: number | null;
  onStateChange(listener: (state: BleConnectionState) => void): () => void;
  onHrPacket(listener: (packet: HrPacket) => void): () => void;
  onBatteryUpdate(listener: (percent: number) => void): () => void;
}

export interface BleHrAdapterOptions {
  displayName?: string;
  clock?: Clock;
  thresholds?: QualityThresholds;
  staleTimeoutMs?: number;
}

function mapConnectionState(state: BleConnectionState): SensorState {
  switch (state) {
    case 'connected': return 'connected';
    case 'connecting':
    case 'discovering_services': return 'connecting';
    case 'reconnecting': return 'reconnecting';
    case 'idle':
    case 'scanning':
    case 'disconnected':
    case 'bluetooth_off':
    case 'unauthorized': return 'disconnected';
  }
}

export class BleHrAdapter implements SensorAdapter {
  readonly id = 'ble-hr';
  readonly displayName: string;
  readonly source = 'ble' as const;

  private readonly _source: HrPacketSource;
  private readonly _clock: Clock;
  private readonly _thresholds: QualityThresholds;
  private readonly _staleTimeoutMs: number;

  private _state: SensorState = 'idle';
  private _batteryPercent: number | null;
  private _rrObserved = false;
  private _started = false;
  private _startMonotonicMs = 0;
  private _history: QualityHistoryEntry[] = [];
  private _gapMarkerEmitted = false;
  private _staleTimer: ReturnType<typeof setTimeout> | null = null;
  private _unsubs: (() => void)[] = [];

  private _stateListeners = new Set<SensorStateListener>();
  private _sampleListeners = new Set<HrSampleListener>();
  private _batteryListeners = new Set<BatteryListener>();

  constructor(source: HrPacketSource, options: BleHrAdapterOptions = {}) {
    this._source = source;
    this.displayName = options.displayName ?? 'BLE heart rate sensor';
    this._clock = options.clock ?? systemClock;
    this._thresholds = options.thresholds ?? DEFAULT_QUALITY_THRESHOLDS;
    this._staleTimeoutMs = options.staleTimeoutMs ?? DEFAULT_STALE_TIMEOUT_MS;
    this._batteryPercent = source.batteryPercent;
  }

  get state(): SensorState { return this._state; }
  get batteryPercent(): number | null { return this._batteryPercent; }

  get capabilities(): SensorCapabilities {
    return {
      heartRate: true,
      battery: this._batteryPercent !== null,
      // RR support is only known once the sensor has actually sent RR values.
      rrIntervals: this._rrObserved,
    };
  }

  start(): void {
    if (this._started) return;
    this._started = true;
    this._startMonotonicMs = this._clock.monotonicMs();
    this._history = [];
    this._gapMarkerEmitted = false;

    this._unsubs = [
      this._source.onStateChange(s => this._handleConnectionState(s)),
      this._source.onHrPacket(p => this._handlePacket(p)),
      this._source.onBatteryUpdate(percent => {
        this._batteryPercent = percent;
        this._batteryListeners.forEach(l => l(percent));
      }),
    ];

    this._handleConnectionState(this._source.connectionState);
  }

  stop(): void {
    if (!this._started) return;
    this._started = false;
    this._clearStaleTimer();
    this._unsubs.forEach(u => u());
    this._unsubs = [];
    this._history = [];
    this._setState('idle');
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

  // ─── Internal ───────────────────────────────────────────────────────────────

  private _handleConnectionState(connState: BleConnectionState): void {
    if (!this._started) return;
    const mapped = mapConnectionState(connState);

    if (mapped === 'connected') {
      if (this._state !== 'connected' && this._state !== 'no_signal') {
        // Fresh (re)connection: do not compare against readings from before the gap.
        this._history = [];
        this._gapMarkerEmitted = false;
        this._setState('connected');
      }
      this._armStaleTimer();
      return;
    }

    this._clearStaleTimer();
    this._history = [];
    if (this._state === 'connected' || this._state === 'no_signal') {
      this._emitGapMarker('unknown', 'not_connected');
    }
    this._setState(mapped);
  }

  private _handlePacket(packet: HrPacket): void {
    if (!this._started) return;

    const connected = this._state === 'connected' || this._state === 'no_signal';
    const parsed = parseHeartRateMeasurement(packet.bytes);

    const rrMs = parsed.ok ? parsed.rrMs : [];
    if (rrMs.length > 0) this._rrObserved = true;

    const assessment = assessSampleQuality(
      {
        monotonicMs: packet.receivedAtMonotonicMs,
        parseOk: parsed.ok,
        bpm: parsed.ok ? parsed.bpm : null,
        zeroBpm: parsed.ok && parsed.anomalies.includes('zero_bpm'),
        rrMs,
        rrIrregular:
          parsed.ok &&
          parsed.anomalies.some(a =>
            a === 'rr_flag_without_data' || a === 'rr_trailing_byte' || a === 'rr_zero'),
        contact: parsed.ok ? parsed.contact : 'unsupported',
        connected,
      },
      this._history,
      this._thresholds,
    );

    const bpm = parsed.ok ? parsed.bpm : null;
    this._history = [
      ...this._history.slice(-(HISTORY_SIZE - 1)),
      {
        monotonicMs: packet.receivedAtMonotonicMs,
        bpm,
        rrMs,
        rrMismatch: assessment.rrMismatch,
      },
    ];

    const sample: HrSample = {
      elapsedMs: Math.max(0, packet.receivedAtMonotonicMs - this._startMonotonicMs),
      timestampMs: packet.receivedAtUtcMs,
      bpm,
      quality: assessment.quality,
      reasons: assessment.reasons,
      // null (N/A) until this sensor has actually sent RR; [] afterwards when absent.
      rrMs: this._rrObserved ? rrMs : null,
      contact: parsed.ok ? parsed.contact : null,
      source: 'ble',
    };

    if (connected) {
      this._gapMarkerEmitted = false;
      if (this._state === 'no_signal') this._setState('connected');
      this._armStaleTimer();
    }
    this._sampleListeners.forEach(l => l(sample));
  }

  private _armStaleTimer(): void {
    this._clearStaleTimer();
    this._staleTimer = setTimeout(() => {
      this._staleTimer = null;
      if (!this._started || this._state !== 'connected') return;
      this._history = [];
      this._emitGapMarker('unavailable', 'stale');
      this._setState('no_signal');
    }, this._staleTimeoutMs);
  }

  private _clearStaleTimer(): void {
    if (this._staleTimer !== null) {
      clearTimeout(this._staleTimer);
      this._staleTimer = null;
    }
  }

  /** Emits a single bpm-null sample marking a gap; repeated calls are ignored. */
  private _emitGapMarker(quality: 'unavailable' | 'unknown', reason: QualityReason): void {
    if (this._gapMarkerEmitted) return;
    this._gapMarkerEmitted = true;
    const nowMono = this._clock.monotonicMs();
    const sample: HrSample = {
      elapsedMs: Math.max(0, nowMono - this._startMonotonicMs),
      timestampMs: this._clock.nowUtcMs(),
      bpm: null,
      quality,
      reasons: [reason],
      rrMs: this._rrObserved ? [] : null,
      contact: null,
      source: 'ble',
    };
    this._sampleListeners.forEach(l => l(sample));
  }

  private _setState(state: SensorState): void {
    if (this._state === state) return;
    this._state = state;
    this._stateListeners.forEach(l => l(state));
  }
}
