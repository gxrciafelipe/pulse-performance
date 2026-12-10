/**
 * BLE connection manager.
 *
 * Wraps react-native-ble-plx BleManager with explicit lifecycle:
 * scan, connect, discover services, disconnect, reconnect with bounded backoff.
 * One active connection at a time.
 */

import { BleManager, Device, State, Subscription } from 'react-native-ble-plx';
import type { BleAdapterState, BleConnectionState, BleDeviceInfo } from '../../domain/types';
import { requestBlePermissions } from '../permissions';
import { discoverServices, type DiscoveryResult } from './serviceDiscovery';
import { readBatteryLevel, subscribeBattery } from './batteryReader';

const SCAN_TIMEOUT_MS = 15_000;
const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_BASE_MS = 2_000;

type StateListener = (state: BleConnectionState) => void;
type DeviceFoundListener = (device: BleDeviceInfo) => void;
type BatteryUpdateListener = (percent: number) => void;
type ErrorListener = (message: string) => void;

function mapAdapterState(state: State): BleAdapterState {
  switch (state) {
    case State.PoweredOn: return 'powered_on';
    case State.PoweredOff: return 'powered_off';
    case State.Unauthorized: return 'unauthorized';
    case State.Resetting: return 'resetting';
    case State.Unsupported: return 'unsupported';
    default: return 'unknown';
  }
}

export class BleConnectionManager {
  private _manager: BleManager;
  private _connectionState: BleConnectionState = 'idle';
  private _adapterState: BleAdapterState = 'unknown';
  private _connectedDevice: Device | null = null;
  private _discoveryResult: DiscoveryResult | null = null;
  private _batteryPercent: number | null = null;

  private _scanTimeout: ReturnType<typeof setTimeout> | null = null;
  private _reconnectAttempt = 0;
  private _reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private _isDestroyed = false;

  private _subscriptions: Subscription[] = [];
  private _batteryUnsubscribe: (() => void) | null = null;
  private _disconnectSubscription: Subscription | null = null;

  private _stateListeners = new Set<StateListener>();
  private _deviceFoundListeners = new Set<DeviceFoundListener>();
  private _batteryListeners = new Set<BatteryUpdateListener>();
  private _errorListeners = new Set<ErrorListener>();

  // Track discovered devices during scan to avoid duplicates
  private _discoveredDevices = new Map<string, BleDeviceInfo>();

  constructor() {
    this._manager = new BleManager();

    const sub = this._manager.onStateChange((state) => {
      this._adapterState = mapAdapterState(state);

      if (state === State.PoweredOff) {
        this._setConnectionState('bluetooth_off');
        this._cleanupConnection();
      } else if (state === State.Unauthorized) {
        this._setConnectionState('unauthorized');
      }
    }, true);
    this._subscriptions.push(sub);
  }

  // ─── Getters ────────────────────────────────────────────────────────────────

  get connectionState(): BleConnectionState { return this._connectionState; }
  get adapterState(): BleAdapterState { return this._adapterState; }
  get connectedDevice(): Device | null { return this._connectedDevice; }
  get discoveryResult(): DiscoveryResult | null { return this._discoveryResult; }
  get batteryPercent(): number | null { return this._batteryPercent; }
  get discoveredDevices(): BleDeviceInfo[] { return Array.from(this._discoveredDevices.values()); }

  // ─── Listeners ──────────────────────────────────────────────────────────────

  onStateChange(listener: StateListener): () => void {
    this._stateListeners.add(listener);
    return () => this._stateListeners.delete(listener);
  }

  onDeviceFound(listener: DeviceFoundListener): () => void {
    this._deviceFoundListeners.add(listener);
    return () => this._deviceFoundListeners.delete(listener);
  }

  onBatteryUpdate(listener: BatteryUpdateListener): () => void {
    this._batteryListeners.add(listener);
    return () => this._batteryListeners.delete(listener);
  }

  onError(listener: ErrorListener): () => void {
    this._errorListeners.add(listener);
    return () => this._errorListeners.delete(listener);
  }

  // ─── Scan ───────────────────────────────────────────────────────────────────

  async startScan(): Promise<void> {
    if (this._isDestroyed) return;

    const permResult = await requestBlePermissions();
    if (permResult === 'denied' || permResult === 'blocked') {
      this._setConnectionState('unauthorized');
      this._emitError(
        permResult === 'blocked'
          ? 'Bluetooth permissions permanently denied. Enable in device settings.'
          : 'Bluetooth permissions are required to scan for devices.',
      );
      return;
    }

    const state = await this._manager.state();
    if (state !== State.PoweredOn) {
      this._setConnectionState('bluetooth_off');
      this._emitError('Bluetooth is turned off. Please enable Bluetooth.');
      return;
    }

    this._discoveredDevices.clear();
    this._setConnectionState('scanning');

    this._manager.startDeviceScan(
      null, // no UUID filter — discover all devices
      { allowDuplicates: false },
      (error, device) => {
        if (error) {
          this._emitError(`Scan error: ${error.message}`);
          this.stopScan();
          return;
        }

        if (device && !this._discoveredDevices.has(device.id)) {
          const info: BleDeviceInfo = {
            id: device.id,
            name: device.name ?? device.localName ?? null,
            rssi: device.rssi,
          };
          this._discoveredDevices.set(device.id, info);
          this._deviceFoundListeners.forEach(l => l(info));
        }
      },
    );

    this._scanTimeout = setTimeout(() => {
      this.stopScan();
    }, SCAN_TIMEOUT_MS);
  }

  stopScan(): void {
    this._manager.stopDeviceScan();
    if (this._scanTimeout) {
      clearTimeout(this._scanTimeout);
      this._scanTimeout = null;
    }
    if (this._connectionState === 'scanning') {
      this._setConnectionState('idle');
    }
  }

  // ─── Connect ────────────────────────────────────────────────────────────────

  async connectToDevice(deviceId: string): Promise<void> {
    if (this._isDestroyed) return;

    this.stopScan();
    this._cleanupConnection();
    this._reconnectAttempt = 0;
    this._setConnectionState('connecting');

    try {
      const device = await this._manager.connectToDevice(deviceId, {
        requestMTU: 185,
        timeout: 10_000,
      });
      this._connectedDevice = device;

      // Monitor disconnects for reconnection
      this._disconnectSubscription = device.onDisconnected((error, dev) => {
        if (this._isDestroyed) return;
        this._cleanupSubscriptions();
        this._discoveryResult = null;
        this._batteryPercent = null;

        if (this._reconnectAttempt < MAX_RECONNECT_ATTEMPTS) {
          this._attemptReconnect(deviceId);
        } else {
          this._setConnectionState('disconnected');
          this._emitError('Device disconnected. Reconnection attempts exhausted.');
        }
      });

      // Discover services
      this._setConnectionState('discovering_services');
      const discovery = await discoverServices(device);
      this._discoveryResult = discovery;

      // Read battery if available
      if (discovery.hasBattery) {
        try {
          const level = await readBatteryLevel(device);
          if (level !== null) {
            this._batteryPercent = level;
            this._batteryListeners.forEach(l => l(level));
          }

          // Subscribe to battery notifications
          this._batteryUnsubscribe = subscribeBattery(device, (percent) => {
            this._batteryPercent = percent;
            this._batteryListeners.forEach(l => l(percent));
          });
        } catch {
          // Battery read is optional — do not block connection
        }
      }

      this._setConnectionState('connected');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Connection failed';
      this._connectedDevice = null;

      if (message.includes('already connected') || message.includes('another app')) {
        this._emitError('Device may be connected to another app (e.g., nRF Connect). Disconnect it first.');
      } else {
        this._emitError(`Connection failed: ${message}`);
      }
      this._setConnectionState('disconnected');
    }
  }

  // ─── Disconnect ─────────────────────────────────────────────────────────────

  async disconnect(): Promise<void> {
    this._reconnectAttempt = MAX_RECONNECT_ATTEMPTS; // prevent reconnect
    if (this._reconnectTimeout) {
      clearTimeout(this._reconnectTimeout);
      this._reconnectTimeout = null;
    }

    const deviceId = this._connectedDevice?.id;
    this._connectedDevice = null;
    this._cleanupConnection();

    if (deviceId) {
      try {
        await this._manager.cancelDeviceConnection(deviceId);
      } catch {
        // Already disconnected
      }
    }
    this._discoveryResult = null;
    this._batteryPercent = null;
    this._setConnectionState('idle');
  }

  // ─── Reconnect ──────────────────────────────────────────────────────────────

  private _attemptReconnect(deviceId: string): void {
    this._reconnectAttempt++;
    this._setConnectionState('reconnecting');

    const delay = RECONNECT_BASE_MS * Math.pow(2, this._reconnectAttempt - 1);
    this._emitError(
      `Connection lost. Reconnecting (attempt ${this._reconnectAttempt}/${MAX_RECONNECT_ATTEMPTS})...`,
    );

    this._reconnectTimeout = setTimeout(async () => {
      if (this._isDestroyed) return;
      try {
        await this.connectToDevice(deviceId);
      } catch {
        if (this._reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) {
          this._setConnectionState('disconnected');
          this._emitError('Reconnection failed. Please reconnect manually.');
        }
      }
    }, delay);
  }

  // ─── Cleanup ────────────────────────────────────────────────────────────────

  private _cleanupSubscriptions(): void {
    if (this._batteryUnsubscribe) {
      this._batteryUnsubscribe();
      this._batteryUnsubscribe = null;
    }
    if (this._disconnectSubscription) {
      this._disconnectSubscription.remove();
      this._disconnectSubscription = null;
    }
  }

  private _cleanupConnection(): void {
    this._cleanupSubscriptions();
  }

  destroy(): void {
    this._isDestroyed = true;
    this.stopScan();

    if (this._reconnectTimeout) {
      clearTimeout(this._reconnectTimeout);
      this._reconnectTimeout = null;
    }

    this._cleanupConnection();

    this._subscriptions.forEach(s => s.remove());
    this._subscriptions = [];

    this._stateListeners.clear();
    this._deviceFoundListeners.clear();
    this._batteryListeners.clear();
    this._errorListeners.clear();

    this._manager.destroy();
  }

  // ─── Internal ───────────────────────────────────────────────────────────────

  private _setConnectionState(state: BleConnectionState): void {
    if (this._connectionState !== state) {
      this._connectionState = state;
      this._stateListeners.forEach(l => l(state));
    }
  }

  private _emitError(message: string): void {
    this._errorListeners.forEach(l => l(message));
  }
}
