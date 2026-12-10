/**
 * Context that makes live session state accessible to all tabs.
 * Wrap the tab layout with <LiveSessionProvider>.
 */

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { MockSensorAdapter } from '../../sensors/mock';
import type { HrSample, SensorState, Session, SessionStatus, SignalQuality, Sport } from '../../domain/types';

const TIMER_INTERVAL_MS = 500;
const MAX_SAMPLES = 500;

export interface LiveSessionState {
  status: SessionStatus;
  sport: Sport;
  sensorState: SensorState;
  currentBpm: number | null;
  currentQuality: SignalQuality;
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
  sensorState: 'idle',
  currentBpm: null,
  currentQuality: 'unknown',
  batteryPercent: null,
  elapsedMs: 0,
  samples: [],
  lastSession: null,
};

export function LiveSessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LiveSessionState>(DEFAULT_STATE);
  const adapterRef = useRef<MockSensorAdapter | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const samplesRef = useRef<HrSample[]>([]);

  useEffect(() => {
    return () => {
      adapterRef.current?.stop();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const setSport = useCallback((sport: Sport) => {
    setState(prev => ({ ...prev, sport }));
  }, []);

  const startSession = useCallback(() => {
    adapterRef.current?.stop();
    if (timerRef.current) clearInterval(timerRef.current);

    const adapter = new MockSensorAdapter();
    adapterRef.current = adapter;
    samplesRef.current = [];
    startTimeRef.current = Date.now();

    setState(prev => ({
      ...prev,
      status: 'running',
      sensorState: 'idle',
      currentBpm: null,
      currentQuality: 'unknown',
      batteryPercent: adapter.batteryPercent,
      elapsedMs: 0,
      samples: [],
    }));

    adapter.onStateChange(sensorState => {
      setState(prev => ({ ...prev, sensorState }));
    });

    adapter.onSample(sample => {
      samplesRef.current = [
        ...samplesRef.current.slice(-MAX_SAMPLES + 1),
        sample,
      ];
      setState(prev => ({
        ...prev,
        currentBpm: sample.bpm,
        currentQuality: sample.quality,
        samples: samplesRef.current,
      }));
    });

    timerRef.current = setInterval(() => {
      if (startTimeRef.current !== null) {
        setState(prev => ({
          ...prev,
          elapsedMs: Date.now() - (startTimeRef.current as number),
        }));
      }
    }, TIMER_INTERVAL_MS);

    adapter.start();
  }, []);

  const endSession = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    adapterRef.current?.stop();

    const startedAt = startTimeRef.current ?? Date.now();
    const endedAt = Date.now();

    setState(prev => {
      const session: Session = {
        id: `mock-${startedAt}`,
        sport: prev.sport,
        source: 'mock',
        startedAt,
        endedAt,
        durationMs: endedAt - startedAt,
        status: 'ended',
        samples: prev.samples,
      };
      return {
        ...prev,
        status: 'ended',
        sensorState: 'idle',
        currentBpm: null,
        currentQuality: 'unknown',
        lastSession: session,
      };
    });

    startTimeRef.current = null;
  }, []);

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
