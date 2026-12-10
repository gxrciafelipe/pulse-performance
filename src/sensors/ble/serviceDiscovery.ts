/**
 * Service and characteristic discovery after BLE connection.
 *
 * Discovers all services; identifies standard services (HR, Battery, Device Info)
 * and proprietary Beyond Pulse service. Never writes to any characteristic.
 */

import type { Device } from 'react-native-ble-plx';
import type { BleServiceInfo, BleCharacteristicInfo } from '../../domain/types';

// Standard BLE short UUIDs (Bluetooth base: 0000XXXX-0000-1000-8000-00805f9b34fb)
const BT_BASE_SUFFIX = '-0000-1000-8000-00805f9b34fb';

export const KNOWN_SERVICES = {
  HEART_RATE: `0000180d${BT_BASE_SUFFIX}`,
  BATTERY: `0000180f${BT_BASE_SUFFIX}`,
  DEVICE_INFO: `0000180a${BT_BASE_SUFFIX}`,
} as const;

// Beyond Pulse proprietary base: 99dbXXXX-ac2d-11e3-a5e2-0800200c9a66
const PROPRIETARY_BASE = '99db3000-ac2d-11e3-a5e2-0800200c9a66';

export const BATTERY_LEVEL_CHAR = `00002a19${BT_BASE_SUFFIX}`;
export const HR_MEASUREMENT_CHAR = `00002a37${BT_BASE_SUFFIX}`;

export interface DiscoveryResult {
  services: BleServiceInfo[];
  hasHeartRate: boolean;
  hasBattery: boolean;
  hasDeviceInfo: boolean;
  hasProprietaryService: boolean;
}

export async function discoverServices(device: Device): Promise<DiscoveryResult> {
  await device.discoverAllServicesAndCharacteristics();

  const rawServices = await device.services();
  const services: BleServiceInfo[] = [];

  let hasHeartRate = false;
  let hasBattery = false;
  let hasDeviceInfo = false;
  let hasProprietaryService = false;

  for (const svc of rawServices) {
    const uuid = svc.uuid.toLowerCase();
    const rawChars = await device.characteristicsForService(svc.uuid);

    const characteristics: BleCharacteristicInfo[] = rawChars.map(c => ({
      uuid: c.uuid.toLowerCase(),
      isReadable: c.isReadable,
      isNotifiable: c.isNotifiable,
      isWritable: c.isWritableWithResponse || c.isWritableWithoutResponse,
    }));

    services.push({ uuid, characteristics });

    if (uuid === KNOWN_SERVICES.HEART_RATE) hasHeartRate = true;
    if (uuid === KNOWN_SERVICES.BATTERY) hasBattery = true;
    if (uuid === KNOWN_SERVICES.DEVICE_INFO) hasDeviceInfo = true;
    if (uuid === PROPRIETARY_BASE) hasProprietaryService = true;
  }

  return { services, hasHeartRate, hasBattery, hasDeviceInfo, hasProprietaryService };
}
