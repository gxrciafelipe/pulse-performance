import { subscribeHeartRate } from '../heartRateMonitor';

type Cb = (error: { message: string; errorCode: number } | null, char: { value: string | null } | null) => void;

function makeDevice() {
  let cb: Cb | null = null;
  const subscription = { remove: jest.fn() };
  const device = {
    monitorCharacteristicForService: jest.fn((_s: string, _c: string, callback: Cb) => {
      cb = callback;
      return subscription;
    }),
  };
  return { device, subscription, fire: (...args: Parameters<Cb>) => cb!(...args) };
}

describe('subscribeHeartRate', () => {
  test('monitors 180D / 2A37 and decodes base64 values to bytes', () => {
    const { device, fire } = makeDevice();
    const onBytes = jest.fn();
    subscribeHeartRate(device as never, onBytes, jest.fn());

    expect(device.monitorCharacteristicForService).toHaveBeenCalledWith(
      '0000180d-0000-1000-8000-00805f9b34fb',
      '00002a37-0000-1000-8000-00805f9b34fb',
      expect.any(Function),
    );
    fire(null, { value: 'Fks0Aw==' });
    expect(Array.from(onBytes.mock.calls[0][0])).toEqual([0x16, 0x4b, 0x34, 0x03]);
  });

  test('passes empty or undecodable values on as empty bytes (parser flags them)', () => {
    const { device, fire } = makeDevice();
    const onBytes = jest.fn();
    subscribeHeartRate(device as never, onBytes, jest.fn());
    fire(null, { value: null });
    fire(null, { value: '%%%not-base64' });
    expect(onBytes).toHaveBeenCalledTimes(2);
    expect(onBytes.mock.calls[0][0]).toHaveLength(0);
    expect(onBytes.mock.calls[1][0]).toHaveLength(0);
  });

  test('reports unexpected errors', () => {
    const { device, fire } = makeDevice();
    const onError = jest.fn();
    subscribeHeartRate(device as never, jest.fn(), onError);
    fire({ message: 'GATT failure', errorCode: 400 }, null);
    expect(onError).toHaveBeenCalledWith('GATT failure');
  });

  test.each([2, 102, 201])('ignores disconnect-related error code %i', code => {
    const { device, fire } = makeDevice();
    const onError = jest.fn();
    subscribeHeartRate(device as never, jest.fn(), onError);
    fire({ message: 'expected', errorCode: code }, null);
    expect(onError).not.toHaveBeenCalled();
  });

  test('unsubscribe removes once and silences later callbacks', () => {
    const { device, subscription, fire } = makeDevice();
    const onBytes = jest.fn();
    const onError = jest.fn();
    const unsubscribe = subscribeHeartRate(device as never, onBytes, onError);
    unsubscribe();
    unsubscribe();
    expect(subscription.remove).toHaveBeenCalledTimes(1);
    fire(null, { value: 'Fks0Aw==' });
    fire({ message: 'x', errorCode: 400 }, null);
    expect(onBytes).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});
