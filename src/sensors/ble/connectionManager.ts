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
import { subscribeHeartRate } from './heartRateMonitor';
import { systemClock, type Clock } from '../clock';

const SCAN_TIMEOUT_MS = 15_000;
const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_BASE_MS = 2_000;

/** Raw Heart Rate Measurement notification with receive timestamps. */
export interface HrPacket {
  bytes: Uint8Array;
  /** UTC ms since epoch */
  receivedAtUtcMs: number;
  /** Monotonic ms (arbitrary origin, see Clock) */
  receivedAtMonotonicMs: number;
}

type StateListener = (state: BleConnectionState) => void;
type DeviceFoundListener = (device: BleDeviceInfo) => void;
type BatteryUpdateListener = (percent: number) => void;
type ErrorListener = (message: string) => void;
type HrPacketListener = (packet: HrPacket) => void;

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
  /** Incremented on connect/disconnect/destroy; in-flight attempts compare against it. */
  private _generation = 0;
  /** Whether the user currently wants a connection (false after disconnect/destroy). */
  private _wantConnected = false;
  /** Device the user asked to connect to; used to resume after Bluetooth returns. */
  private _targetDeviceId: string | null = null;

  private _subscriptions: Subscription[] = [];
  private _batteryUnsubscribe: (() => void) | null = null;
  private _hrUnsubscribe: (() => void) | null = null;
  private _disconnectSubscription: Subscription | null = null;

  private _stateListeners = new Set<StateListener>();
  private _deviceFoundListeners = new Set<DeviceFoundListener>();
  private _batteryListeners = new Set<BatteryUpdateListener>();
  private _errorListeners = new Set<ErrorListener>();
  private _hrPacketListeners = new Set<HrPacketListener>();

  // Track discovered devices during scan to avoid duplicates
  private _discoveredDevices = new Map<string, BleDeviceInfo>();

  private readonly _clock: Clock;

  constructor(clock: Clock = systemClock) {
    this._clock = clock;
    this._manager = new BleManager();

    const sub = this._manager.onStateChange((state) => {
      this._adapterState = mapAdapterState(state);

      if (state === State.PoweredOff) {
        this._handleAdapterOff();
      } else if (state === State.PoweredOn) {
        this._handleAdapterOn();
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

  /** Raw 0x2A37 notifications while connected. No parsing happens here. */
  onHrPacket(listener: HrPacketListener): () => void {
    this._hrPacketListeners.add(listener);
    return () => this._hrPacketListeners.delete(listener);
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

  /** User-initiated connection. Resets the reconnect budget. */
  async connectToDevice(deviceId: string): Promise<void> {
    if (this._isDestroyed) return;
    this._generation++;
    this._wantConnected = true;
    this._targetDeviceId = deviceId;
    this._clearReconnectTimeout();
    this._reconnectAttempt = 0;
    await this._connect(deviceId, false);
  }

  /**
   * Performs one connection attempt. Returns true on success.
   *
   * - During a reconnect attempt, failures schedule the next attempt (bounded by
   *   MAX_RECONNECT_ATTEMPTS) instead of ending in 'disconnected' immediately.
   * - If the user disconnects, connects elsewhere, or the manager is destroyed
   *   while this attempt is awaiting, the attempt is abandoned without touching
   *   shared state (generation check).
   * - A drop during setup is treated as a failed attempt; only drops after
   *   'connected' start a new reconnect sequence.
   */
  private async _connect(deviceId: string, isReconnect: boolean): Promise<boolean> {
    const generation = this._generation;
    const isStale = () => this._isDestroyed || generation !== this._generation;

    this.stopScan();
    this._cleanupConnection();
    this._setConnectionState(isReconnect ? 'reconnecting' : 'connecting');

    let device: Device | null = null;
    let disconnectSub: Subscription | null = null;
    let established = false;
    let droppedDuringSetup = false;

    const abandon = async (): Promise<false> => {
      disconnectSub?.remove();
      // Only tear down the link if nobody wants it any more (user disconnect/destroy).
      if (device && !this._wantConnected && !this._isDestroyed) {
        try {
          await this._manager.cancelDeviceConnection(deviceId);
        } catch {
          // Already disconnected
        }
      }
      return false;
    };

    try {
      device = await this._manager.connectToDevice(deviceId, {
        requestMTU: 185,
        timeout: 10_000,
      });
      if (isStale()) return await abandon();

      // Monitor disconnects for reconnection
      disconnectSub = device.onDisconnected(() => {
        if (isStale()) return;
        if (!established) {
          droppedDuringSetup = true;
          return;
        }
        this._cleanupSubscriptions();
        this._connectedDevice = null;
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
      if (isStale()) return await abandon();
      if (droppedDuringSetup) throw new Error('Device disconnected during setup');

      // Read battery if available (optional; readBatteryLevel never throws)
      const level = discovery.hasBattery ? await readBatteryLevel(device) : null;
      if (isStale()) return await abandon();
      if (droppedDuringSetup) throw new Error('Device disconnected during setup');

      // ── Commit: from here on everything is synchronous ──
      this._connectedDevice = device;
      this._disconnectSubscription = disconnectSub;
      this._discoveryResult = discovery;

      if (level !== null) {
        this._batteryPercent = level;
        this._batteryListeners.forEach(l => l(level));
      }
      if (discovery.hasBattery) {
        try {
          this._batteryUnsubscribe = subscribeBattery(device, (percent) => {
            this._batteryPercent = percent;
            this._batteryListeners.forEach(l => l(percent));
          });
        } catch {
          // Battery notifications are optional — do not block connection
        }
      }

      // Subscribe to Heart Rate Measurement notifications (standard CCCD only).
      if (discovery.hasHeartRate) {
        this._hrUnsubscribe = subscribeHeartRate(
          device,
          (bytes) => {
            const packet: HrPacket = {
              bytes,
              receivedAtUtcMs: this._clock.nowUtcMs(),
              receivedAtMonotonicMs: this._clock.monotonicMs(),
            };
            this._hrPacketListeners.forEach(l => l(packet));
          },
          (message) => this._emitError(`Heart rate notifications failed: ${message}`),
        );
      }

      // A successful (re)connection restores the full reconnect budget.
      established = true;
      this._reconnectAttempt = 0;
      this._setConnectionState('connected');
      return true;
    } catch (err: unknown) {
      if (isStale()) return await abandon();
      const message = err instanceof Error ? err.message : 'Connection failed';
      disconnectSub?.remove();
      this._connectedDevice = null;
      this._cleanupConnection();
      if (device && !droppedDuringSetup) {
        // Link may be up even though setup failed; release it before retrying.
        try {
          await this._manager.cancelDeviceConnection(deviceId);
        } catch {
          // Already disconnected
        }
        if (isStale()) return false;
      }

      if (isReconnect && this._reconnectAttempt < MAX_RECONNECT_ATTEMPTS) {
        this._attemptReconnect(deviceId);
        return false;
      }

      if (isReconnect) {
        this._emitError('Reconnection failed. Please reconnect manually.');
      } else if (message.includes('already connected') || message.includes('another app')) {
        this._emitError('Device may be connected to another app (e.g., nRF Connect). Disconnect it first.');
      } else {
        this._emitError(`Connection failed: ${message}`);
      }
      this._setConnectionState('disconnected');
      return false;
    }
  }

  // ─── Disconnect ─────────────────────────────────────────────────────────────

  async disconnect(): Promise<void> {
    this._generation++; // abandons any in-flight attempt
    this._wantConnected = false;
    this._targetDeviceId = null;
    this._reconnectAttempt = MAX_RECONNECT_ATTEMPTS; // prevent reconnect
    this._clearReconnectTimeout();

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

  // ─── Adapter power ──────────────────────────────────────────────────────────

  /**
   * Bluetooth turned off: drop the link and pause reconnecting. Attempts made
   * while the radio is off would fail immediately and burn the retry budget,
   * so nothing is scheduled until the adapter powers on again.
   */
  private _handleAdapterOff(): void {
    this._generation++; // abandons any in-flight attempt and stale disconnect callbacks
    this._clearReconnectTimeout();
    this._cleanupConnection();
    this._connectedDevice = null;
    this._discoveryResult = null;
    this._batteryPercent = null;
    this._setConnectionState('bluetooth_off');
  }

  /** Bluetooth back on: resume with a fresh budget if the user still wants the device. */
  private _handleAdapterOn(): void {
    if (this._isDestroyed || this._connectionState !== 'bluetooth_off') return;
    if (this._wantConnected && this._targetDeviceId) {
      this._reconnectAttempt = 0;
      this._attemptReconnect(this._targetDeviceId);
    } else {
      this._setConnectionState('idle');
    }
  }

  // ─── Reconnect ──────────────────────────────────────────────────────────────

  private _clearReconnectTimeout(): void {
    if (this._reconnectTimeout) {
      clearTimeout(this._reconnectTimeout);
      this._reconnectTimeout = null;
    }
  }

  private _attemptReconnect(deviceId: string): void {
    this._clearReconnectTimeout(); // never leave an orphaned timer
    this._reconnectAttempt++;
    this._setConnectionState('reconnecting');

    const delay = RECONNECT_BASE_MS * Math.pow(2, this._reconnectAttempt - 1);
    this._emitError(
      `Connection lost. Reconnecting (attempt ${this._reconnectAttempt}/${MAX_RECONNECT_ATTEMPTS})...`,
    );

    this._reconnectTimeout = setTimeout(() => {
      this._reconnectTimeout = null;
      if (this._isDestroyed) return;
      void this._connect(deviceId, true);
    }, delay);
  }

  // ─── Cleanup ────────────────────────────────────────────────────────────────

  private _cleanupSubscriptions(): void {
    if (this._hrUnsubscribe) {
      this._hrUnsubscribe();
      this._hrUnsubscribe = null;
    }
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
    this._generation++;
    this._wantConnected = false;
    this._targetDeviceId = null;
    this.stopScan();
    this._clearReconnectTimeout();

    this._cleanupConnection();

    this._subscriptions.forEach(s => s.remove());
    this._subscriptions = [];

    this._stateListeners.clear();
    this._deviceFoundListeners.clear();
    this._batteryListeners.clear();
    this._errorListeners.clear();
    this._hrPacketListeners.clear();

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
