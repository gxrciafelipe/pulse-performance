/**
 * Tests for BLE permission handling.
 */

import { Platform, PermissionsAndroid } from 'react-native';
import { requestBlePermissions, checkBlePermissions } from '../permissions';

describe('requestBlePermissions', () => {
  const originalPlatform = Platform.OS;
  const originalVersion = Platform.Version;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalPlatform });
    Object.defineProperty(Platform, 'Version', { value: originalVersion });
    jest.restoreAllMocks();
  });

  it('returns granted on non-android platforms', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios' });
    expect(await requestBlePermissions()).toBe('granted');
  });

  describe('Android 12+ (API 31+)', () => {
    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', { value: 'android' });
      Object.defineProperty(Platform, 'Version', { value: 33 });
    });

    it('requests BLUETOOTH_SCAN and BLUETOOTH_CONNECT', async () => {
      const spy = jest.spyOn(PermissionsAndroid, 'requestMultiple').mockResolvedValue({
        [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN]: PermissionsAndroid.RESULTS.GRANTED,
        [PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]: PermissionsAndroid.RESULTS.GRANTED,
      } as any);

      const result = await requestBlePermissions();
      expect(result).toBe('granted');
      expect(spy).toHaveBeenCalledWith([
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      ]);
    });

    it('returns denied when permission not granted', async () => {
      jest.spyOn(PermissionsAndroid, 'requestMultiple').mockResolvedValue({
        [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN]: PermissionsAndroid.RESULTS.DENIED,
        [PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]: PermissionsAndroid.RESULTS.GRANTED,
      } as any);

      expect(await requestBlePermissions()).toBe('denied');
    });

    it('returns blocked when never_ask_again', async () => {
      jest.spyOn(PermissionsAndroid, 'requestMultiple').mockResolvedValue({
        [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN]: PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
        [PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]: PermissionsAndroid.RESULTS.GRANTED,
      } as any);

      expect(await requestBlePermissions()).toBe('blocked');
    });
  });

  describe('Android 11 and below (API < 31)', () => {
    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', { value: 'android' });
      Object.defineProperty(Platform, 'Version', { value: 30 });
    });

    it('requests ACCESS_FINE_LOCATION', async () => {
      const spy = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(
        PermissionsAndroid.RESULTS.GRANTED,
      );

      const result = await requestBlePermissions();
      expect(result).toBe('granted');
      expect(spy).toHaveBeenCalledWith(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        expect.any(Object),
      );
    });

    it('returns denied when location denied', async () => {
      jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(
        PermissionsAndroid.RESULTS.DENIED,
      );

      expect(await requestBlePermissions()).toBe('denied');
    });
  });
});

describe('checkBlePermissions', () => {
  const originalPlatform = Platform.OS;
  const originalVersion = Platform.Version;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalPlatform });
    Object.defineProperty(Platform, 'Version', { value: originalVersion });
    jest.restoreAllMocks();
  });

  it('returns granted when both permissions granted on Android 12+', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android' });
    Object.defineProperty(Platform, 'Version', { value: 33 });

    jest.spyOn(PermissionsAndroid, 'check')
      .mockResolvedValueOnce(true)  // BLUETOOTH_SCAN
      .mockResolvedValueOnce(true); // BLUETOOTH_CONNECT

    expect(await checkBlePermissions()).toBe('granted');
  });

  it('returns denied when permission missing on Android 12+', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android' });
    Object.defineProperty(Platform, 'Version', { value: 33 });

    jest.spyOn(PermissionsAndroid, 'check')
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    expect(await checkBlePermissions()).toBe('denied');
  });
});
