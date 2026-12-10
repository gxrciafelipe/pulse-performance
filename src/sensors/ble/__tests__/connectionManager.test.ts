/**
 * Tests for BLE connection manager.
 *
 * Uses mocked react-native-ble-plx; no native modules needed.
 * jest.mock calls are hoisted above imports automatically by Jest.
 */

import { BleConnectionManager } from '../connectionManager';
import { requestBlePermissions } from '../../permissions';

// ─── Mock setup variables (accessed by hoisted mock factories) ───────────────

const mockSubscription = { remove: jest.fn() };

// These are set by the mock factory callbacks during test execution
let stateChangeCallback: ((state: string) => void) | null = null;
let scanCallback: ((error: Error | null, device: unknown) => void) | null = null;

const mockManager = {
  onStateChange: jest.fn((cb: (s: string) => void, emitCurrent?: boolean) => {
    stateChangeCallback = cb;
    if (emitCurrent) cb('PoweredOn');
    return mockSubscription;
  }),
  state: jest.fn().mockResolvedValue('PoweredOn'),
  startDeviceScan: jest.fn(
    (_uuids: null, _opts: unknown, cb: (err: Error | null, dev: unknown) => void) => {
      scanCallback = cb;
    },
  ),
  stopDeviceScan: jest.fn(),
  connectToDevice: jest.fn(),
  cancelDeviceConnection: jest.fn().mockResolvedValue(undefined),
  destroy: jest.fn(),
};

// ─── Mock declarations (hoisted by Jest) ─────────────────────────────────────

jest.mock('react-native-ble-plx', () => ({
  BleManager: jest.fn(() => mockManager),
  State: {
    Unknown: 'Unknown',
    Resetting: 'Resetting',
    Unsupported: 'Unsupported',
    Unauthorized: 'Unauthorized',
    PoweredOff: 'PoweredOff',
    PoweredOn: 'PoweredOn',
  },
}));

jest.mock('../../permissions', () => ({
  requestBlePermissions: jest.fn().mockResolvedValue('granted'),
  checkBlePermissions: jest.fn().mockResolvedValue('granted'),
}));

jest.mock('../serviceDiscovery', () => ({
  discoverServices: jest.fn().mockResolvedValue({
    services: [],
    hasHeartRate: true,
    hasBattery: true,
    hasDeviceInfo: false,
    hasProprietaryService: false,
  }),
  KNOWN_SERVICES: {
    HEART_RATE: '0000180d-0000-1000-8000-00805f9b34fb',
    BATTERY: '0000180f-0000-1000-8000-00805f9b34fb',
    DEVICE_INFO: '0000180a-0000-1000-8000-00805f9b34fb',
  },
  BATTERY_LEVEL_CHAR: '00002a19-0000-1000-8000-00805f9b34fb',
  HR_MEASUREMENT_CHAR: '00002a37-0000-1000-8000-00805f9b34fb',
}));

jest.mock('../batteryReader', () => ({
  readBatteryLevel: jest.fn().mockResolvedValue(67),
  subscribeBattery: jest.fn().mockReturnValue(jest.fn()),
}));

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('BleConnectionManager', () => {
  let manager: BleConnectionManager;

  beforeEach(() => {
    jest.clearAllMocks();
    stateChangeCallback = null;
    scanCallback = null;
    mockManager.state.mockResolvedValue('PoweredOn');
    (requestBlePermissions as jest.Mock).mockResolvedValue('granted');
    manager = new BleConnectionManager();
  });

  afterEach(() => {
    manager.destroy();
  });

  describe('initial state', () => {
    it('starts in idle connection state', () => {
      expect(manager.connectionState).toBe('idle');
    });

    it('has no connected device', () => {
      expect(manager.connectedDevice).toBeNull();
    });

    it('subscribes to adapter state changes', () => {
      expect(mockManager.onStateChange).toHaveBeenCalledWith(expect.any(Function), true);
    });
  });

  describe('scanning', () => {
    it('transitions to scanning state', async () => {
      const listener = jest.fn();
      manager.onStateChange(listener);

      await manager.startScan();

      expect(manager.connectionState).toBe('scanning');
      expect(listener).toHaveBeenCalledWith('scanning');
      expect(mockManager.startDeviceScan).toHaveBeenCalledWith(
        null,
        { allowDuplicates: false },
        expect.any(Function),
      );
    });

    it('collects discovered devices without duplicates', async () => {
      const deviceListener = jest.fn();
      manager.onDeviceFound(deviceListener);

      await manager.startScan();

      scanCallback!(null, { id: 'dev-1', name: 'Device 1', localName: null, rssi: -60 });
      scanCallback!(null, { id: 'dev-2', name: null, localName: 'Dev2Local', rssi: -70 });
      scanCallback!(null, { id: 'dev-1', name: 'Device 1', localName: null, rssi: -55 });

      expect(deviceListener).toHaveBeenCalledTimes(2);
      expect(manager.discoveredDevices).toHaveLength(2);
      expect(manager.discoveredDevices[0]).toEqual({
        id: 'dev-1',
        name: 'Device 1',
        rssi: -60,
      });
    });

    it('stops scan and transitions to idle', async () => {
      await manager.startScan();
      manager.stopScan();

      expect(mockManager.stopDeviceScan).toHaveBeenCalled();
      expect(manager.connectionState).toBe('idle');
    });

    it('reports error when permissions denied', async () => {
      (requestBlePermissions as jest.Mock).mockResolvedValue('denied');
      const errorListener = jest.fn();
      manager.onError(errorListener);

      await manager.startScan();

      expect(manager.connectionState).toBe('unauthorized');
      expect(errorListener).toHaveBeenCalledWith(
        expect.stringContaining('permissions are required'),
      );
    });

    it('reports error when permissions blocked', async () => {
      (requestBlePermissions as jest.Mock).mockResolvedValue('blocked');
      const errorListener = jest.fn();
      manager.onError(errorListener);

      await manager.startScan();

      expect(manager.connectionState).toBe('unauthorized');
      expect(errorListener).toHaveBeenCalledWith(
        expect.stringContaining('permanently denied'),
      );
    });

    it('reports error when bluetooth is off', async () => {
      mockManager.state.mockResolvedValue('PoweredOff');
      const errorListener = jest.fn();
      manager.onError(errorListener);

      await manager.startScan();

      expect(manager.connectionState).toBe('bluetooth_off');
      expect(errorListener).toHaveBeenCalledWith(
        expect.stringContaining('turned off'),
      );
    });

    it('handles scan errors', async () => {
      const errorListener = jest.fn();
      manager.onError(errorListener);

      await manager.startScan();
      scanCallback!(new Error('Scan failed'), null);

      expect(errorListener).toHaveBeenCalledWith(expect.stringContaining('Scan error'));
    });
  });

  describe('connection', () => {
    const mockDevice = {
      id: 'test-device',
      name: 'HRB1',
      localName: 'HRB1',
      rssi: -50,
      discoverAllServicesAndCharacteristics: jest.fn().mockResolvedValue(undefined),
      services: jest.fn().mockResolvedValue([]),
      characteristicsForService: jest.fn().mockResolvedValue([]),
      readCharacteristicForService: jest.fn().mockResolvedValue({ value: null }),
      monitorCharacteristicForService: jest.fn().mockReturnValue(mockSubscription),
      onDisconnected: jest.fn().mockReturnValue(mockSubscription),
    };

    beforeEach(() => {
      mockManager.connectToDevice.mockResolvedValue(mockDevice);
    });

    it('connects to device and discovers services', async () => {
      const stateListener = jest.fn();
      manager.onStateChange(stateListener);

      await manager.connectToDevice('test-device');

      expect(mockManager.connectToDevice).toHaveBeenCalledWith('test-device', {
        requestMTU: 185,
        timeout: 10_000,
      });

      const states = stateListener.mock.calls.map((c: unknown[]) => c[0]);
      expect(states).toContain('connecting');
      expect(states).toContain('discovering_services');
      expect(states).toContain('connected');
      expect(manager.connectionState).toBe('connected');
    });

    it('reads battery level after connection', async () => {
      const batteryListener = jest.fn();
      manager.onBatteryUpdate(batteryListener);

      await manager.connectToDevice('test-device');

      expect(manager.batteryPercent).toBe(67);
      expect(batteryListener).toHaveBeenCalledWith(67);
    });

    it('reports connection failure', async () => {
      mockManager.connectToDevice.mockRejectedValue(new Error('Connection timeout'));
      const errorListener = jest.fn();
      manager.onError(errorListener);

      await manager.connectToDevice('test-device');

      expect(manager.connectionState).toBe('disconnected');
      expect(errorListener).toHaveBeenCalledWith(expect.stringContaining('Connection failed'));
    });

    it('stops scan before connecting', async () => {
      await manager.startScan();
      await manager.connectToDevice('test-device');

      expect(mockManager.stopDeviceScan).toHaveBeenCalled();
    });
  });

  describe('disconnect', () => {
    const mockDevice = {
      id: 'test-device',
      name: 'HRB1',
      localName: 'HRB1',
      rssi: -50,
      discoverAllServicesAndCharacteristics: jest.fn().mockResolvedValue(undefined),
      services: jest.fn().mockResolvedValue([]),
      characteristicsForService: jest.fn().mockResolvedValue([]),
      readCharacteristicForService: jest.fn().mockResolvedValue({ value: null }),
      monitorCharacteristicForService: jest.fn().mockReturnValue(mockSubscription),
      onDisconnected: jest.fn().mockReturnValue(mockSubscription),
    };

    it('disconnects and clears state', async () => {
      mockManager.connectToDevice.mockResolvedValue(mockDevice);
      await manager.connectToDevice('test-device');

      await manager.disconnect();

      expect(mockManager.cancelDeviceConnection).toHaveBeenCalledWith('test-device');
      expect(manager.connectionState).toBe('idle');
      expect(manager.connectedDevice).toBeNull();
      expect(manager.batteryPercent).toBeNull();
    });
  });

  describe('bluetooth state changes', () => {
    it('transitions to bluetooth_off when adapter powers off', () => {
      const stateListener = jest.fn();
      manager.onStateChange(stateListener);

      stateChangeCallback?.('PoweredOff');

      expect(manager.connectionState).toBe('bluetooth_off');
    });

    it('transitions to unauthorized when adapter state is unauthorized', () => {
      stateChangeCallback?.('Unauthorized');
      expect(manager.connectionState).toBe('unauthorized');
    });
  });

  describe('cleanup', () => {
    it('destroys manager and clears listeners', () => {
      manager.destroy();

      expect(mockManager.stopDeviceScan).toHaveBeenCalled();
      expect(mockManager.destroy).toHaveBeenCalled();
    });

    it('unsubscribes listener callbacks', () => {
      const unsub = manager.onStateChange(jest.fn());
      unsub();
    });
  });
});
