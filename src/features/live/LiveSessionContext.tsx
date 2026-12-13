/**
 * Context that makes live session state accessible to all tabs.
 * Wrap the tab layout with <LiveSessionProvider> (inside <BleProvider> and
 * <SettingsProvider>).
 *
 * Session lifecycle and sample bookkeeping live in the pure SessionEngine;
 * this provider owns the sensor adapter, the UI refresh timer and React state.
 *
 * The sample source is fixed when a session starts:
 *   - a connected BLE device exposing the Heart Rate service → 'ble'
 *   - otherwise → simulated 'mock'
 * There is no fallback to simulated data if the BLE sensor drops mid-session;
 * the UI shows a dash and the connection state instead.
 *
 * Sessions are kept in memory only until SQLite persistence (M06); if the app
 * process is killed, the running session is lost.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { MockSensorAdapter } from '../../sensors/mock';
import { useOptionalBle } from '../../sensors/ble/BleContext';
import { systemClock, type Clock } from '../../sensors/clock';
import type { SensorAdapter } from '../../sensors/contracts';
import { SessionEngine, type SessionSink } from '../../domain/sessionEngine';
import { DEFAULT_MAX_HR } from '../../domain/settings';
import { useOptionalSettings } from '../settings/SettingsContext';
import type {
  HrSample,
  SampleSource,
  SensorState,
  Session,
  SessionStatus,
  SignalQuality,
  Sport,
} from '../../domain/types';

/** UI refresh period for the elapsed timer; elapsed time itself is always recomputed from the monotonic clock. */
const TIMER_INTERVAL_MS = 500;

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
  /** All accepted samples of the running session (never truncated) */
  samples: HrSample[];
  /** Running session snapshot; null when no session is running */
  currentSession: Session | null;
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
  currentSession: null,
  lastSession: null,
};

interface LiveSessionProviderProps {
  children: React.ReactNode;
  /** Test hook: overrides adapter selection. */
  adapterFactory?: () => SensorAdapter;
  clock?: Clock;
  /** Persistence seam (M06). Must be stable: it is read once when the engine is created. */
  sink?: SessionSink;
}

export function LiveSessionProvider({
  children,
  adapterFactory,
  clock = systemClock,
  sink,
}: LiveSessionProviderProps) {
  // Depend only on the stable factory, not on the whole (frequently changing) BLE value.
  const createHrAdapter = useOptionalBle()?.createHrAdapter;
  const maxHr = useOptionalSettings()?.maxHr ?? DEFAULT_MAX_HR;
  const [state, setState] = useState<LiveSessionState>(DEFAULT_STATE);
  const engineRef = useRef<SessionEngine | null>(null);
  if (engineRef.current === null) engineRef.current = new SessionEngine(sink);
  const adapterRef = useRef<SensorAdapter | null>(null);
  const adapterUnsubsRef = useRef<(() => void)[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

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

  // Record foreground interruptions (informational; no samples are synthesized).
  useEffect(() => {
    const subscription = AppState.addEventListener('change', appState => {
      const engine = engineRef.current;
      if (engine === null || !engine.isRunning) return;
      const now = clock.monotonicMs();
      if (appState === 'active') {
        engine.endInterruption(now);
        const elapsedMs = engine.elapsedMs(now);
        setState(prev => ({ ...prev, currentSession: engine.session, elapsedMs }));
      } else if (appState === 'background') {
        engine.beginInterruption(now);
        setState(prev => ({ ...prev, currentSession: engine.session }));
      }
    });
    return () => subscription.remove();
  }, [clock]);

  const setSport = useCallback((sport: Sport) => {
    setState(prev => ({ ...prev, sport }));
  }, []);

  const startSession = useCallback(() => {
    const engine = engineRef.current;
    if (engine === null || engine.isRunning) return;
    releaseAdapter();
    if (timerRef.current) clearInterval(timerRef.current);

    const adapter: SensorAdapter =
      adapterFactory?.() ?? createHrAdapter?.() ?? new MockSensorAdapter({ clock });
    adapterRef.current = adapter;

    // Sport and max HR are snapshotted at start; Settings changes apply to the next session.
    const session = engine.start({
      sport: state.sport,
      source: adapter.source,
      maxHr,
      startUtcMs: clock.nowUtcMs(),
      startMonoMs: clock.monotonicMs(),
    });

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
      currentSession: session,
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
        if (engine.addSample(sample) !== 'accepted') {
          setState(prev => ({ ...prev, currentSession: engine.session }));
          return;
        }
        const current = engine.session;
        setState(prev => ({
          ...prev,
          currentBpm: sample.bpm,
          currentQuality: sample.quality,
          currentRrMs: sample.rrMs,
          samples: current?.samples ?? prev.samples,
          currentSession: current,
        }));
      }),
      adapter.onBattery(percent => {
        setState(prev => ({ ...prev, batteryPercent: percent }));
      }),
    ];

    timerRef.current = setInterval(() => {
      if (!engine.isRunning) return;
      const elapsedMs = engine.elapsedMs(clock.monotonicMs());
      setState(prev => ({ ...prev, elapsedMs }));
    }, TIMER_INTERVAL_MS);

    adapter.start();
  }, [adapterFactory, createHrAdapter, clock, releaseAdapter, maxHr, state.sport]);

  const endSession = useCallback(() => {
    // No running session: never build a placeholder session or overwrite the last one.
    const engine = engineRef.current;
    if (engine === null || !engine.isRunning) return;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    releaseAdapter();
    const session = engine.end(clock.monotonicMs(), clock.nowUtcMs());
    if (session === null) return;

    setState(prev => ({
      ...prev,
      status: 'ended',
      sensorState: 'idle',
      currentBpm: null,
      currentQuality: 'unknown',
      currentRrMs: null,
      elapsedMs: session.durationMs ?? prev.elapsedMs,
      currentSession: null,
      lastSession: session,
    }));
  }, [clock, releaseAdapter]);

  const value = useMemo(
    () => ({ ...state, setSport, startSession, endSession }),
    [state, setSport, startSession, endSession],
  );

  return (
    <LiveSessionContext.Provider value={value}>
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
