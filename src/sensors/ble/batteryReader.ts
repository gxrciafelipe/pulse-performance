/**
 * Battery Service (0x180F) reader.
 *
 * Reads current battery level and optionally subscribes to notifications.
 * Battery Level characteristic 0x2A19 returns a single uint8 (0–100).
 */

import type { Device } from 'react-native-ble-plx';
import { KNOWN_SERVICES, BATTERY_LEVEL_CHAR } from './serviceDiscovery';

function decodeBatteryLevel(base64: string): number | null {
  // base64 → single byte → 0-100
  const binary = atob(base64);
  if (binary.length < 1) return null;
  const value = binary.charCodeAt(0);
  return value >= 0 && value <= 100 ? value : null;
}

export async function readBatteryLevel(device: Device): Promise<number | null> {
  try {
    const char = await device.readCharacteristicForService(
      KNOWN_SERVICES.BATTERY,
      BATTERY_LEVEL_CHAR,
    );
    if (char.value) {
      return decodeBatteryLevel(char.value);
    }
  } catch {
    // Battery read is optional
  }
  return null;
}

export function subscribeBattery(
  device: Device,
  onUpdate: (percent: number) => void,
): () => void {
  const subscription = device.monitorCharacteristicForService(
    KNOWN_SERVICES.BATTERY,
    BATTERY_LEVEL_CHAR,
    (error, char) => {
      if (error || !char?.value) return;
      const level = decodeBatteryLevel(char.value);
      if (level !== null) {
        onUpdate(level);
      }
    },
  );

  return () => subscription.remove();
}
