/**
 * BLE permission handling for Android.
 *
 * Android 12+ (API 31+): BLUETOOTH_SCAN + BLUETOOTH_CONNECT
 * Android 11 and below: ACCESS_FINE_LOCATION
 */

import { Platform, PermissionsAndroid } from 'react-native';

export type PermissionResult = 'granted' | 'denied' | 'blocked';

export async function requestBlePermissions(): Promise<PermissionResult> {
  if (Platform.OS !== 'android') {
    return 'granted';
  }

  const apiLevel = Platform.Version;

  if (typeof apiLevel === 'number' && apiLevel >= 31) {
    // Android 12+
    const results = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    ]);

    const scan = results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN];
    const connect = results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT];

    if (
      scan === PermissionsAndroid.RESULTS.GRANTED &&
      connect === PermissionsAndroid.RESULTS.GRANTED
    ) {
      return 'granted';
    }

    if (
      scan === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ||
      connect === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
    ) {
      return 'blocked';
    }

    return 'denied';
  }

  // Android 11 and below: location required for BLE scan
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    {
      title: 'Location Permission',
      message: 'Bluetooth scanning requires location permission on this Android version.',
      buttonPositive: 'Allow',
    },
  );

  if (result === PermissionsAndroid.RESULTS.GRANTED) {
    return 'granted';
  }
  if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
    return 'blocked';
  }
  return 'denied';
}

export async function checkBlePermissions(): Promise<PermissionResult> {
  if (Platform.OS !== 'android') {
    return 'granted';
  }

  const apiLevel = Platform.Version;

  if (typeof apiLevel === 'number' && apiLevel >= 31) {
    const scan = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
    );
    const connect = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    );
    return scan && connect ? 'granted' : 'denied';
  }

  const location = await PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
  );
  return location ? 'granted' : 'denied';
}
