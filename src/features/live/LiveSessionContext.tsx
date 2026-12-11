/**
 * Context that makes live session state accessible to all tabs.
 * Wrap the tab layout with <LiveSessionProvider> (inside <BleProvider>).
 *
 * The sample source is fixed when a session starts:
 *   - a connected BLE device exposing the Heart Rate service → 'ble'
 *   - otherwise → simulated 'mock'
 * There is no fallback to simulated data if the BLE sensor drops mid-session;
 * the UI shows a dash and the connection state instead.
 */

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { MockSensorAdapter } from '../../sensors/mock';
import { useOptionalBle } from '../../sensors/ble/BleContext';
import { systemClock, type Clock } from '../../sensors/clock';
import type { SensorAdapter } from '../../sensors/contracts';
import type {
  HrSample,
  SampleSource,
  SensorState,
  Session,
  SessionStatus,
  SignalQuality,
  Sport,
} from '../../domain/types';

const TIMER_INTERVAL_MS = 500;
const MAX_SAMPLES = 500;

export interface LiveSessionState {
  status: SessionStatus;
  sport: Sport;
  /** Source of the current/last session; null before the first session */
  source: SampleSource | null;
  sensorState: SensorState;
  currentBpm: number | null;
  currentQuality: SignalQuality;
  /** RR of the latest sample: null = source provides no RR; [] = none in this sample */
  currentRrMs: number[] | null;
  batteryPercent: number | null;
  elapsedMs: number;
  samples: HrSample[];
  lastSession: Session | null;
}

export interface LiveSessionActions {
  setSport: (sport: Sport) => void;
  startSession: () => void;
  endSession: () => void;
}

type LiveSessionContextValue = LiveSessionState & LiveSessionActions;

const LiveSessionContext = createContext<LiveSessionContextValue | null>(null);

const DEFAULT_STATE: LiveSessionState = {
  status: 'idle',
  sport: 'running',
  source: null,
  sensorState: 'idle',
  currentBpm: null,
  currentQuality: 'unknown',
  currentRrMs: null,
  batteryPercent: null,
  elapsedMs: 0,
  samples: [],
  lastSession: null,
};

interface LiveSessionProviderProps {
  children: React.ReactNode;
  /** Test hook: overrides adapter selection. */
  adapterFactory?: () => SensorAdapter;
  clock?: Clock;
}

export function LiveSessionProvider({
  children,
  adapterFactory,
  clock = systemClock,
}: LiveSessionProviderProps) {
  // Depend only on the stable factory, not on the whole (frequently changing) BLE value.
  const createHrAdapter = useOptionalBle()?.createHrAdapter;
  const [state, setState] = useState<LiveSessionState>(DEFAULT_STATE);
  const adapterRef = useRef<SensorAdapter | null>(null);
  const adapterUnsubsRef = useRef<(() => void)[]>([]);
  const startUtcRef = useRef<number | null>(null);
  const startMonoRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const samplesRef = useRef<HrSample[]>([]);

  const releaseAdapter = useCallback(() => {
    adapterUnsubsRef.current.forEach(u => u());
    adapterUnsubsRef.current = [];
    adapterRef.current?.stop();
    adapterRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      releaseAdapter();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [releaseAdapter]);

  const setSport = useCallback((sport: Sport) => {
    setState(prev => ({ ...prev, sport }));
  }, []);

  const startSession = useCallback(() => {
    releaseAdapter();
    if (timerRef.current) clearInterval(timerRef.current);

    const adapter: SensorAdapter =
      adapterFactory?.() ?? createHrAdapter?.() ?? new MockSensorAdapter();
    adapterRef.current = adapter;
    samplesRef.current = [];
    startUtcRef.current = clock.nowUtcMs();
    startMonoRef.current = clock.monotonicMs();

    setState(prev => ({
      ...prev,
      status: 'running',
      source: adapter.source,
      sensorState: 'idle',
      currentBpm: null,
      currentQuality: 'unknown',
      currentRrMs: null,
      batteryPercent: adapter.batteryPercent,
      elapsedMs: 0,
      samples: [],
    }));

    adapterUnsubsRef.current = [
      adapter.onStateChange(sensorState => {
        setState(prev => ({
          ...prev,
          sensorState,
          // Never show a stale value once the sensor is not delivering data.
          currentBpm: sensorState === 'connected' ? prev.currentBpm : null,
        }));
      }),
      adapter.onSample(sample => {
        samplesRef.current = [
          ...samplesRef.current.slice(-MAX_SAMPLES + 1),
          sample,
        ];
        setState(prev => ({
          ...prev,
          currentBpm: sample.bpm,
          currentQuality: sample.quality,
          currentRrMs: sample.rrMs,
          samples: samplesRef.current,
        }));
      }),
      adapter.onBattery(percent => {
        setState(prev => ({ ...prev, batteryPercent: percent }));
      }),
    ];

    timerRef.current = setInterval(() => {
      if (startMonoRef.current !== null) {
        const elapsedMs = clock.monotonicMs() - startMonoRef.current;
        setState(prev => ({ ...prev, elapsedMs }));
      }
    }, TIMER_INTERVAL_MS);

    adapter.start();
  }, [adapterFactory, createHrAdapter, clock, releaseAdapter]);

  const endSession = useCallback(() => {
    // No running session: never build a placeholder session or overwrite the last one.
    const adapter = adapterRef.current;
    if (adapter === null || startMonoRef.current === null || startUtcRef.current === null) {
      return;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const source = adapter.source;
    releaseAdapter();

    const startedAt = startUtcRef.current;
    const durationMs = clock.monotonicMs() - startMonoRef.current;
    const endedAt = startedAt + durationMs;

    setState(prev => {
      const session: Session = {
        id: `${source}-${startedAt}`,
        sport: prev.sport,
        source,
        startedAt,
        endedAt,
        durationMs,
        status: 'ended',
        samples: prev.samples,
      };
      return {
        ...prev,
        status: 'ended',
        sensorState: 'idle',
        currentBpm: null,
        currentQuality: 'unknown',
        currentRrMs: null,
        elapsedMs: durationMs,
        lastSession: session,
      };
    });

    startUtcRef.current = null;
    startMonoRef.current = null;
  }, [clock, releaseAdapter]);

  return (
    <LiveSessionContext.Provider value={{ ...state, setSport, startSession, endSession }}>
      {children}
    </LiveSessionContext.Provider>
  );
}

export function useLiveSession(): LiveSessionContextValue {
  const ctx = useContext(LiveSessionContext);
  if (ctx === null) {
    throw new Error('useLiveSession must be used inside <LiveSessionProvider>');
  }
  return ctx;
}
