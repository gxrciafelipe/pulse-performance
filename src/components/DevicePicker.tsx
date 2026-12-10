/**
 * BLE device scanner and connection UI.
 *
 * Shows scan button, discovered device list, connection status,
 * battery level, and disconnect control.
 */

import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Radius } from './theme';
import BatteryIcon from './BatteryIcon';
import { useBle } from '../sensors/ble/BleContext';
import type { BleDeviceInfo } from '../domain/types';

function maskDeviceId(id: string): string {
  // Show only last 5 chars for privacy
  if (id.length > 8) {
    return `...${id.slice(-5)}`;
  }
  return id;
}

function DeviceRow({ device, onPress, isConnecting, disabled }: {
  device: BleDeviceInfo;
  onPress: () => void;
  isConnecting: boolean;
  disabled: boolean;
}) {
  return (
    <Pressable
      style={styles.deviceRow}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`Connect to ${device.name ?? 'unknown device'}`}
    >
      <View style={styles.deviceInfo}>
        <Ionicons name="bluetooth" size={18} color={Colors.accent} />
        <Text style={styles.deviceName} numberOfLines={1}>
          {device.name ?? maskDeviceId(device.id)}
        </Text>
      </View>
      <View style={styles.deviceMeta}>
        {device.rssi !== null && (
          <Text style={styles.rssiText}>{device.rssi} dBm</Text>
        )}
        {isConnecting ? (
          <ActivityIndicator size="small" color={Colors.accent} />
        ) : (
          <Ionicons name="chevron-forward" size={16} color={Colors.textSecondary} />
        )}
      </View>
    </Pressable>
  );
}

export default function DevicePicker() {
  const {
    connectionState,
    discoveredDevices,
    connectedDeviceName,
    discoveryResult,
    batteryPercent,
    errorMessage,
    startScan,
    stopScan,
    connectToDevice,
    disconnect,
    clearError,
  } = useBle();

  const [connectingId, setConnectingId] = React.useState<string | null>(null);

  const isScanning = connectionState === 'scanning';
  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting' || connectionState === 'discovering_services';
  const isReconnecting = connectionState === 'reconnecting';

  // Clear connectingId when no longer connecting
  React.useEffect(() => {
    if (!isConnecting) setConnectingId(null);
  }, [isConnecting]);

  // ─── Connected state ────────────────────────────────────────────────────────

  if (isConnected && connectedDeviceName) {
    return (
      <View style={styles.container}>
        <View style={styles.connectedCard}>
          <View style={styles.connectedHeader}>
            <Ionicons name="bluetooth" size={20} color={Colors.accent} />
            <Text style={styles.connectedName}>{connectedDeviceName}</Text>
          </View>

          <View style={styles.capabilitiesRow}>
            {discoveryResult?.hasHeartRate && (
              <View style={styles.capBadge}>
                <Ionicons name="heart" size={12} color={Colors.hrCoral} />
                <Text style={styles.capText}>HR</Text>
              </View>
            )}
            {batteryPercent !== null && (
              <View style={styles.capBadge}>
                <BatteryIcon percent={batteryPercent} size={12} />
                <Text style={styles.capText}>{batteryPercent}%</Text>
              </View>
            )}
            {discoveryResult?.hasProprietaryService && (
              <View style={styles.capBadge}>
                <Ionicons name="flash" size={12} color={Colors.textSecondary} />
                <Text style={styles.capText}>Proprietary</Text>
              </View>
            )}
          </View>

          <Pressable
            style={styles.disconnectBtn}
            onPress={disconnect}
            accessibilityRole="button"
            accessibilityLabel="Disconnect device"
          >
            <Ionicons name="close-circle-outline" size={18} color={Colors.hrCoral} />
            <Text style={styles.disconnectText}>Disconnect</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ─── Scanning / idle state ──────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      {/* Error message */}
      {errorMessage && (
        <Pressable style={styles.errorCard} onPress={clearError}>
          <Ionicons name="warning" size={16} color={Colors.hrCoral} />
          <Text style={styles.errorText}>{errorMessage}</Text>
        </Pressable>
      )}

      {/* Reconnecting banner */}
      {isReconnecting && (
        <View style={styles.reconnectBanner}>
          <ActivityIndicator size="small" color={Colors.accent} />
          <Text style={styles.reconnectText}>Reconnecting...</Text>
        </View>
      )}

      {/* Scan button */}
      <Pressable
        style={[styles.scanBtn, isScanning && styles.scanBtnActive]}
        onPress={isScanning ? stopScan : startScan}
        disabled={isConnecting || isReconnecting}
        accessibilityRole="button"
        accessibilityLabel={isScanning ? 'Stop scanning' : 'Scan for devices'}
      >
        {isScanning ? (
          <ActivityIndicator size="small" color={Colors.background} />
        ) : (
          <Ionicons name="search" size={18} color={Colors.background} />
        )}
        <Text style={styles.scanBtnText}>
          {isScanning ? 'Scanning...' : 'Scan for Devices'}
        </Text>
      </Pressable>

      {/* Connecting indicator */}
      {isConnecting && (
        <View style={styles.connectingRow}>
          <ActivityIndicator size="small" color={Colors.accent} />
          <Text style={styles.connectingText}>Connecting...</Text>
        </View>
      )}

      {/* Device list */}
      {discoveredDevices.length > 0 && (
        <FlatList
          data={discoveredDevices}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <DeviceRow
              device={item}
              onPress={() => { setConnectingId(item.id); connectToDevice(item.id); }}
              isConnecting={isConnecting && connectingId === item.id}
              disabled={isConnecting}
            />
          )}
          scrollEnabled={false}
          style={styles.deviceList}
        />
      )}

      {/* Empty state */}
      {!isScanning && discoveredDevices.length === 0 && !isConnecting && !isReconnecting && (
        <Text style={styles.emptyText}>
          No devices found. Tap scan to search for nearby Bluetooth sensors.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#2D1518',
    borderRadius: Radius.sm,
    padding: 10,
  },
  errorText: {
    color: Colors.hrCoral,
    fontSize: FontSize.sm,
    flex: 1,
  },
  reconnectBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
  },
  reconnectText: {
    color: Colors.accent,
    fontSize: FontSize.sm,
  },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.accent,
    borderRadius: Radius.sm,
    paddingVertical: 12,
  },
  scanBtnActive: {
    backgroundColor: Colors.textSecondary,
  },
  scanBtnText: {
    color: Colors.background,
    fontSize: FontSize.md,
    fontWeight: '600',
  },
  connectingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    justifyContent: 'center',
  },
  connectingText: {
    color: Colors.accent,
    fontSize: FontSize.sm,
  },
  deviceList: {
    marginTop: 4,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  deviceInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  deviceName: {
    color: Colors.textPrimary,
    fontSize: FontSize.md,
    flex: 1,
  },
  deviceMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rssiText: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
  },
  connectedCard: {
    gap: 10,
  },
  connectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  connectedName: {
    color: Colors.accent,
    fontSize: FontSize.md,
    fontWeight: '700',
  },
  capabilitiesRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  capBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.background,
    borderRadius: Radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  capText: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
  },
  disconnectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  disconnectText: {
    color: Colors.hrCoral,
    fontSize: FontSize.sm,
    fontWeight: '600',
  },
  emptyText: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    textAlign: 'center',
    paddingVertical: 12,
  },
});
