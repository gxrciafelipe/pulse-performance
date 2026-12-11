/**
 * Heart Rate Measurement (0x2A37) notification subscription.
 *
 * Subscribes via the standard CCCD (the only write, performed by the library).
 * Delivers raw bytes; parsing and quality assessment happen elsewhere.
 * Errors that arrive after unsubscribe (e.g. "operation cancelled" on
 * disconnect) are ignored.
 */

import type { BleError, Characteristic, Device } from 'react-native-ble-plx';
import { HR_MEASUREMENT_CHAR, KNOWN_SERVICES } from './serviceDiscovery';
import { base64ToBytes } from './base64';

/**
 * BleErrorCode values (react-native-ble-plx 3.x, src/BleError.js) that are part
 * of a normal disconnect, not a notification failure. Kept as numbers so this
 * module does not need the runtime enum (mocked away in unit tests).
 */
const EXPECTED_ON_DISCONNECT = new Set<number>([
  2, // OperationCancelled
  102, // BluetoothPoweredOff
  201, // DeviceDisconnected
]);

export function subscribeHeartRate(
  device: Device,
  onBytes: (bytes: Uint8Array) => void,
  onError: (message: string) => void,
): () => void {
  let active = true;

  const subscription = device.monitorCharacteristicForService(
    KNOWN_SERVICES.HEART_RATE,
    HR_MEASUREMENT_CHAR,
    (error: BleError | null, char: Characteristic | null) => {
      if (!active) return;
      if (error) {
        // Disconnect-related errors are handled by the connection lifecycle.
        if (!EXPECTED_ON_DISCONNECT.has(error.errorCode)) onError(error.message);
        return;
      }
      if (!char) return;
      // Empty or undecodable values are passed on as empty bytes so the parser
      // reports them as malformed instead of silently dropping them.
      let bytes: Uint8Array;
      try {
        bytes = base64ToBytes(char.value ?? '');
      } catch {
        bytes = new Uint8Array(0);
      }
      onBytes(bytes);
    },
  );

  return () => {
    if (!active) return;
    active = false;
    subscription.remove();
  };
}
