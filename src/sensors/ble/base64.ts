/**
 * Base64 → bytes for BLE characteristic values.
 *
 * react-native-ble-plx delivers characteristic values as base64 strings.
 * Uses the global `atob` (available in Hermes and in Node/Jest).
 * Do not use `Buffer`: in this app it is an empty shim (src/shims/buffer.js).
 */
export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
