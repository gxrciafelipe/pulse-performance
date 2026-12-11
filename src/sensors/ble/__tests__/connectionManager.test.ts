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

  describe('heart rate notifications', () => {
    const HR_SERVICE = '0000180d-0000-1000-8000-00805f9b34fb';
    const HR_CHAR = '00002a37-0000-1000-8000-00805f9b34fb';
    let hrCallback: ((error: { message: string } | null, char: { value: string | null } | null) => void) | null;
    let onDisconnectedCb: ((error: Error | null, dev: unknown) => void) | null;
    const hrSubscription = { remove: jest.fn() };

    const makeHrDevice = () => ({
      id: 'test-device',
      name: 'HRB1',
      localName: 'HRB1',
      rssi: -50,
      discoverAllServicesAndCharacteristics: jest.fn().mockResolvedValue(undefined),
      services: jest.fn().mockResolvedValue([]),
      characteristicsForService: jest.fn().mockResolvedValue([]),
      readCharacteristicForService: jest.fn().mockResolvedValue({ value: null }),
      writeCharacteristicWithResponseForService: jest.fn(),
      writeCharacteristicWithoutResponseForService: jest.fn(),
      monitorCharacteristicForService: jest.fn(
        (_svc: string, _char: string, cb: typeof hrCallback) => {
          hrCallback = cb;
          return hrSubscription;
        },
      ),
      onDisconnected: jest.fn((cb: typeof onDisconnectedCb) => {
        onDisconnectedCb = cb;
        return mockSubscription;
      }),
    });

    let device: ReturnType<typeof makeHrDevice>;

    beforeEach(() => {
      hrCallback = null;
      onDisconnectedCb = null;
      device = makeHrDevice();
      mockManager.connectToDevice.mockResolvedValue(device);
    });

    it('subscribes only to the standard HR measurement characteristic', async () => {
      await manager.connectToDevice('test-device');
      expect(device.monitorCharacteristicForService).toHaveBeenCalledTimes(1);
      expect(device.monitorCharacteristicForService).toHaveBeenCalledWith(
        HR_SERVICE, HR_CHAR, expect.any(Function),
      );
    });

    it('never writes to any characteristic', async () => {
      await manager.connectToDevice('test-device');
      hrCallback!(null, { value: 'Fks0Aw==' });
      expect(device.writeCharacteristicWithResponseForService).not.toHaveBeenCalled();
      expect(device.writeCharacteristicWithoutResponseForService).not.toHaveBeenCalled();
    });

    it('forwards raw bytes with UTC and monotonic timestamps', async () => {
      const listener = jest.fn();
      manager.onHrPacket(listener);
      await manager.connectToDevice('test-device');

      hrCallback!(null, { value: 'Fks0Aw==' }); // 16 4B 34 03

      expect(listener).toHaveBeenCalledTimes(1);
      const packet = listener.mock.calls[0][0];
      expect(Array.from(packet.bytes)).toEqual([0x16, 0x4b, 0x34, 0x03]);
      expect(typeof packet.receivedAtUtcMs).toBe('number');
      expect(typeof packet.receivedAtMonotonicMs).toBe('number');
    });

    it('does not subscribe when the device has no HR service', async () => {
      const { discoverServices } = jest.requireMock('../serviceDiscovery');
      discoverServices.mockResolvedValueOnce({
        services: [], hasHeartRate: false, hasBattery: false,
        hasDeviceInfo: false, hasProprietaryService: false,
      });
      await manager.connectToDevice('test-device');
      expect(device.monitorCharacteristicForService).not.toHaveBeenCalled();
    });

    it('removes the HR subscription on user disconnect', async () => {
      await manager.connectToDevice('test-device');
      await manager.disconnect();
      expect(hrSubscription.remove).toHaveBeenCalledTimes(1);
    });

    it('removes the HR subscription when the device drops', async () => {
      jest.useFakeTimers();
      await manager.connectToDevice('test-device');
      onDisconnectedCb!(null, null);
      expect(hrSubscription.remove).toHaveBeenCalledTimes(1);
      jest.useRealTimers();
    });

    it('removes the HR subscription when Bluetooth turns off', async () => {
      await manager.connectToDevice('test-device');
      stateChangeCallback?.('PoweredOff');
      expect(hrSubscription.remove).toHaveBeenCalledTimes(1);
    });

    it('removes the HR subscription on destroy', async () => {
      await manager.connectToDevice('test-device');
      manager.destroy();
      expect(hrSubscription.remove).toHaveBeenCalledTimes(1);
    });

    it('ignores packets and errors after unsubscribe', async () => {
      const packetListener = jest.fn();
      const errorListener = jest.fn();
      manager.onHrPacket(packetListener);
      manager.onError(errorListener);
      await manager.connectToDevice('test-device');
      await manager.disconnect();

      hrCallback!({ message: 'Operation was cancelled' }, null);
      hrCallback!(null, { value: 'Fks0Aw==' });

      expect(packetListener).not.toHaveBeenCalled();
      expect(errorListener).not.toHaveBeenCalled();
    });

    it('reports notification errors while subscribed', async () => {
      const errorListener = jest.fn();
      manager.onError(errorListener);
      await manager.connectToDevice('test-device');
      hrCallback!({ message: 'boom' }, null);
      expect(errorListener).toHaveBeenCalledWith(expect.stringContaining('Heart rate notifications failed'));
    });
  });

  describe('reconnect', () => {
    let disconnectCallback: ((error: Error | null, dev: unknown) => void) | null = null;
    const makeDevice = () => ({
      id: 'test-device',
      name: 'HRB1',
      localName: 'HRB1',
      rssi: -50,
      discoverAllServicesAndCharacteristics: jest.fn().mockResolvedValue(undefined),
      services: jest.fn().mockResolvedValue([]),
      characteristicsForService: jest.fn().mockResolvedValue([]),
      readCharacteristicForService: jest.fn().mockResolvedValue({ value: null }),
      monitorCharacteristicForService: jest.fn().mockReturnValue(mockSubscription),
      onDisconnected: jest.fn((cb: (error: Error | null, dev: unknown) => void) => {
        disconnectCallback = cb;
        return mockSubscription;
      }),
    });

    beforeEach(() => {
      jest.useFakeTimers();
      disconnectCallback = null;
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    async function flushAsync() {
      // Let pending promise chains (connect → discovery → battery) settle.
      for (let i = 0; i < 20; i++) await Promise.resolve();
    }

    it('makes up to 3 attempts with backoff before giving up', async () => {
      mockManager.connectToDevice.mockResolvedValueOnce(makeDevice());
      await manager.connectToDevice('test-device');
      expect(manager.connectionState).toBe('connected');

      mockManager.connectToDevice.mockRejectedValue(new Error('timeout'));
      const errorListener = jest.fn();
      manager.onError(errorListener);

      disconnectCallback!(null, null);
      expect(manager.connectionState).toBe('reconnecting');

      jest.advanceTimersByTime(2_000);
      await flushAsync();
      expect(mockManager.connectToDevice).toHaveBeenCalledTimes(2);
      expect(manager.connectionState).toBe('reconnecting');

      jest.advanceTimersByTime(4_000);
      await flushAsync();
      expect(mockManager.connectToDevice).toHaveBeenCalledTimes(3);
      expect(manager.connectionState).toBe('reconnecting');

      jest.advanceTimersByTime(8_000);
      await flushAsync();
      expect(mockManager.connectToDevice).toHaveBeenCalledTimes(4);
      expect(manager.connectionState).toBe('disconnected');
      expect(errorListener).toHaveBeenCalledWith(expect.stringContaining('Reconnection failed'));

      jest.advanceTimersByTime(60_000);
      await flushAsync();
      expect(mockManager.connectToDevice).toHaveBeenCalledTimes(4);
    });

    it('restores the full reconnect budget after a successful reconnect', async () => {
      mockManager.connectToDevice.mockResolvedValue(makeDevice());
      await manager.connectToDevice('test-device');

      disconnectCallback!(null, null);
      jest.advanceTimersByTime(2_000);
      await flushAsync();
      expect(manager.connectionState).toBe('connected');

      // Second drop starts again at attempt 1 (2 s delay).
      disconnectCallback!(null, null);
      expect(manager.connectionState).toBe('reconnecting');
      jest.advanceTimersByTime(2_000);
      await flushAsync();
      expect(manager.connectionState).toBe('connected');
    });

    it('abandons an in-flight connect when the user disconnects', async () => {
      let resolveConnect: (d: unknown) => void = () => {};
      const device = makeDevice();
      mockManager.connectToDevice.mockReturnValueOnce(
        new Promise(r => { resolveConnect = r; }),
      );
      const pending = manager.connectToDevice('test-device');
      await manager.disconnect();
      expect(manager.connectionState).toBe('idle');

      resolveConnect(device);
      await pending;
      await flushAsync();

      expect(manager.connectionState).toBe('idle');
      expect(manager.connectedDevice).toBeNull();
      expect(device.monitorCharacteristicForService).not.toHaveBeenCalled();
      expect(mockManager.cancelDeviceConnection).toHaveBeenCalledWith('test-device');
    });

    it('a drop during service discovery fails the attempt once, without a parallel reconnect', async () => {
      const { discoverServices } = jest.requireMock('../serviceDiscovery');
      let resolveDiscovery: (v: unknown) => void = () => {};
      discoverServices.mockReturnValueOnce(new Promise(r => { resolveDiscovery = r; }));
      mockManager.connectToDevice.mockResolvedValue(makeDevice());

      const pending = manager.connectToDevice('test-device');
      await flushAsync();
      disconnectCallback!(null, null); // drop while discovering
      resolveDiscovery({
        services: [], hasHeartRate: true, hasBattery: false,
        hasDeviceInfo: false, hasProprietaryService: false,
      });
      await pending;

      expect(manager.connectionState).toBe('disconnected');
      jest.advanceTimersByTime(60_000);
      await flushAsync();
      expect(mockManager.connectToDevice).toHaveBeenCalledTimes(1);
    });

    it('a drop during setup of a reconnect consumes exactly one attempt', async () => {
      mockManager.connectToDevice.mockResolvedValueOnce(makeDevice());
      await manager.connectToDevice('test-device');

      const { discoverServices } = jest.requireMock('../serviceDiscovery');
      let resolveDiscovery: (v: unknown) => void = () => {};
      discoverServices.mockReturnValueOnce(new Promise(r => { resolveDiscovery = r; }));
      mockManager.connectToDevice.mockResolvedValue(makeDevice());

      disconnectCallback!(null, null); // drop after connected → attempt 1 in 2 s
      jest.advanceTimersByTime(2_000);
      await flushAsync();
      disconnectCallback!(null, null); // drop during attempt 1 setup
      resolveDiscovery({
        services: [], hasHeartRate: true, hasBattery: false,
        hasDeviceInfo: false, hasProprietaryService: false,
      });
      await flushAsync();

      // Attempt 2 scheduled after 4 s; exactly one more connect call.
      expect(manager.connectionState).toBe('reconnecting');
      jest.advanceTimersByTime(4_000);
      await flushAsync();
      expect(mockManager.connectToDevice).toHaveBeenCalledTimes(3);
      expect(manager.connectionState).toBe('connected');
    });

    it('does not reconnect after a user-initiated disconnect', async () => {
      mockManager.connectToDevice.mockResolvedValue(makeDevice());
      await manager.connectToDevice('test-device');
      await manager.disconnect();

      jest.advanceTimersByTime(60_000);
      await flushAsync();
      expect(mockManager.connectToDevice).toHaveBeenCalledTimes(1);
      expect(manager.connectionState).toBe('idle');
    });

    it('pauses while Bluetooth is off and reconnects when it powers back on', async () => {
      mockManager.connectToDevice.mockResolvedValue(makeDevice());
      await manager.connectToDevice('test-device');

      // Link drops first, then the adapter reports PoweredOff.
      disconnectCallback!(null, null);
      expect(manager.connectionState).toBe('reconnecting');
      stateChangeCallback!('PoweredOff');
      expect(manager.connectionState).toBe('bluetooth_off');

      // No attempts are spent while the radio is off.
      jest.advanceTimersByTime(60_000);
      await flushAsync();
      expect(mockManager.connectToDevice).toHaveBeenCalledTimes(1);

      stateChangeCallback!('PoweredOn');
      expect(manager.connectionState).toBe('reconnecting');
      jest.advanceTimersByTime(2_000);
      await flushAsync();
      expect(mockManager.connectToDevice).toHaveBeenCalledTimes(2);
      expect(manager.connectionState).toBe('connected');
    });

    it('resumes with a full budget after Bluetooth returns', async () => {
      mockManager.connectToDevice.mockResolvedValueOnce(makeDevice());
      await manager.connectToDevice('test-device');

      // PoweredOff arrives without a disconnect callback (subscription removed).
      stateChangeCallback!('PoweredOff');
      stateChangeCallback!('PoweredOn');

      mockManager.connectToDevice.mockRejectedValue(new Error('not ready'));
      for (const delay of [2_000, 4_000, 8_000]) {
        jest.advanceTimersByTime(delay);
        await flushAsync();
      }
      expect(mockManager.connectToDevice).toHaveBeenCalledTimes(4);
      expect(manager.connectionState).toBe('disconnected');
    });

    it('does not reconnect when Bluetooth returns after a user disconnect', async () => {
      mockManager.connectToDevice.mockResolvedValue(makeDevice());
      await manager.connectToDevice('test-device');
      await manager.disconnect();

      stateChangeCallback!('PoweredOff');
      stateChangeCallback!('PoweredOn');
      jest.advanceTimersByTime(60_000);
      await flushAsync();
      expect(mockManager.connectToDevice).toHaveBeenCalledTimes(1);
      expect(manager.connectionState).toBe('idle');
    });

    it('abandons an in-flight reconnect when Bluetooth turns off', async () => {
      mockManager.connectToDevice.mockResolvedValueOnce(makeDevice());
      await manager.connectToDevice('test-device');
      disconnectCallback!(null, null);

      let resolveConnect: (d: unknown) => void = () => {};
      mockManager.connectToDevice.mockImplementationOnce(
        () => new Promise((r) => { resolveConnect = r; }),
      );
      jest.advanceTimersByTime(2_000);
      await flushAsync();
      stateChangeCallback!('PoweredOff');
      resolveConnect(makeDevice());
      await flushAsync();

      expect(manager.connectionState).toBe('bluetooth_off');
      expect(manager.connectedDevice).toBeNull();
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
      const listener = jest.fn();
      const unsub = manager.onStateChange(listener);
      unsub();
      stateChangeCallback?.('PoweredOff');
      expect(listener).not.toHaveBeenCalled();
    });

    it('does not deliver HR packets after destroy', async () => {
      let hrCb: ((e: null, c: { value: string }) => void) | null = null;
      mockManager.connectToDevice.mockResolvedValue({
        id: 'test-device', name: 'HRB1', localName: 'HRB1', rssi: -50,
        discoverAllServicesAndCharacteristics: jest.fn().mockResolvedValue(undefined),
        services: jest.fn().mockResolvedValue([]),
        characteristicsForService: jest.fn().mockResolvedValue([]),
        readCharacteristicForService: jest.fn().mockResolvedValue({ value: null }),
        monitorCharacteristicForService: jest.fn((_s: string, _c: string, cb: typeof hrCb) => {
          hrCb = cb;
          return { remove: jest.fn() };
        }),
        onDisconnected: jest.fn().mockReturnValue(mockSubscription),
      });
      const listener = jest.fn();
      manager.onHrPacket(listener);
      await manager.connectToDevice('test-device');
      manager.destroy();
      hrCb!(null, { value: 'Fks0Aw==' });
      expect(listener).not.toHaveBeenCalled();
    });
  });
});
