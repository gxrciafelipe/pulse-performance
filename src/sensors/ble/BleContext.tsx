/**
 * React context for BLE connection state.
 *
 * Provides scan, connect, disconnect and state to all screens.
 * Wraps the BleConnectionManager singleton.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BleConnectionManager } from './connectionManager';
import { BleHrAdapter } from './bleHrAdapter';
import type { BleConnectionState, BleDeviceInfo } from '../../domain/types';
import type { DiscoveryResult } from './serviceDiscovery';
import type { SensorAdapter } from '../contracts';

export interface BleContextValue {
  connectionState: BleConnectionState;
  discoveredDevices: BleDeviceInfo[];
  connectedDeviceName: string | null;
  discoveryResult: DiscoveryResult | null;
  batteryPercent: number | null;
  errorMessage: string | null;

  startScan: () => void;
  stopScan: () => void;
  connectToDevice: (deviceId: string) => void;
  disconnect: () => void;
  clearError: () => void;
  /**
   * Creates a heart rate adapter bound to the current connection, or null when
   * no connected device exposes the standard Heart Rate service.
   */
  createHrAdapter: () => SensorAdapter | null;
}

const BleCtx = createContext<BleContextValue | null>(null);

export function BleProvider({ children }: { children: React.ReactNode }) {
  const managerRef = useRef<BleConnectionManager | null>(null);

  const [connectionState, setConnectionState] = useState<BleConnectionState>('idle');
  const [discoveredDevices, setDiscoveredDevices] = useState<BleDeviceInfo[]>([]);
  const [connectedDeviceName, setConnectedDeviceName] = useState<string | null>(null);
  const [discoveryResult, setDiscoveryResult] = useState<DiscoveryResult | null>(null);
  const [batteryPercent, setBatteryPercent] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const mgr = new BleConnectionManager();
    managerRef.current = mgr;

    const unsubs = [
      mgr.onStateChange((state) => {
        setConnectionState(state);
        if (state === 'connected') {
          const dev = mgr.connectedDevice;
          setConnectedDeviceName(dev?.name ?? dev?.localName ?? 'Unknown');
          setDiscoveryResult(mgr.discoveryResult);
          setBatteryPercent(mgr.batteryPercent);
        } else if (state === 'idle' || state === 'disconnected') {
          setConnectedDeviceName(null);
          setDiscoveryResult(null);
          setBatteryPercent(null);
        }
      }),
      mgr.onDeviceFound(() => {
        setDiscoveredDevices([...mgr.discoveredDevices]);
      }),
      mgr.onBatteryUpdate((percent) => {
        setBatteryPercent(percent);
      }),
      mgr.onError((msg) => {
        setErrorMessage(msg);
      }),
    ];

    return () => {
      unsubs.forEach(u => u());
      mgr.destroy();
      managerRef.current = null;
    };
  }, []);

  const startScan = useCallback(() => {
    setErrorMessage(null);
    setDiscoveredDevices([]);
    managerRef.current?.startScan();
  }, []);

  const stopScan = useCallback(() => {
    managerRef.current?.stopScan();
  }, []);

  const connectToDevice = useCallback((deviceId: string) => {
    setErrorMessage(null);
    managerRef.current?.connectToDevice(deviceId);
  }, []);

  const disconnect = useCallback(() => {
    setErrorMessage(null);
    managerRef.current?.disconnect();
  }, []);

  const clearError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  const createHrAdapter = useCallback((): SensorAdapter | null => {
    const mgr = managerRef.current;
    if (!mgr || mgr.connectionState !== 'connected' || !mgr.discoveryResult?.hasHeartRate) {
      return null;
    }
    const dev = mgr.connectedDevice;
    return new BleHrAdapter(mgr, { displayName: dev?.name ?? dev?.localName ?? undefined });
  }, []);

  const value = useMemo<BleContextValue>(() => ({
    connectionState,
    discoveredDevices,
    connectedDeviceName,
    discoveryResult,
    batteryPercent,
    errorMessage,
    startScan,
    stopScan,
    connectToDevice,
    disconnect,
    clearError,
    createHrAdapter,
  }), [
    connectionState,
    discoveredDevices,
    connectedDeviceName,
    discoveryResult,
    batteryPercent,
    errorMessage,
    startScan,
    stopScan,
    connectToDevice,
    disconnect,
    clearError,
    createHrAdapter,
  ]);

  return <BleCtx.Provider value={value}>{children}</BleCtx.Provider>;
}

/** Like useBle, but returns null outside <BleProvider> (e.g. isolated tests). */
export function useOptionalBle(): BleContextValue | null {
  return useContext(BleCtx);
}

export function useBle(): BleContextValue {
  const ctx = useContext(BleCtx);
  if (ctx === null) {
    throw new Error('useBle must be used inside <BleProvider>');
  }
  return ctx;
}
