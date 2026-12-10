/**
 * React context for BLE connection state.
 *
 * Provides scan, connect, disconnect and state to all screens.
 * Wraps the BleConnectionManager singleton.
 */

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { BleConnectionManager } from './connectionManager';
import type { BleConnectionState, BleDeviceInfo } from '../../domain/types';
import type { DiscoveryResult } from './serviceDiscovery';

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

  return (
    <BleCtx.Provider
      value={{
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
      }}
    >
      {children}
    </BleCtx.Provider>
  );
}

export function useBle(): BleContextValue {
  const ctx = useContext(BleCtx);
  if (ctx === null) {
    throw new Error('useBle must be used inside <BleProvider>');
  }
  return ctx;
}
