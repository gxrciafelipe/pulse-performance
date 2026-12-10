import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize, Radius } from './theme';
import type { SensorState, SignalQuality } from '../domain/types';

interface StatusBadgeProps {
  sensorState: SensorState;
  quality: SignalQuality;
  isSimulated: boolean;
}

function getStateLabel(state: SensorState): string {
  switch (state) {
    case 'idle': return 'Idle';
    case 'connecting': return 'Connecting…';
    case 'connected': return 'Connected';
    case 'reconnecting': return 'Reconnecting…';
    case 'disconnected': return 'Disconnected';
    case 'no_signal': return 'No Signal';
  }
}

function getQualityLabel(quality: SignalQuality): string {
  switch (quality) {
    case 'good': return 'Good';
    case 'suspect': return 'Suspect';
    case 'unavailable': return 'Unavailable';
    case 'unknown': return 'Unknown';
  }
}

function getStateColor(state: SensorState): string {
  switch (state) {
    case 'connected': return Colors.accent;
    case 'connecting':
    case 'reconnecting': return '#FBBF24';
    case 'no_signal':
    case 'disconnected': return Colors.hrCoral;
    case 'idle': return Colors.textSecondary;
  }
}

export default function StatusBadge({ sensorState, quality, isSimulated }: StatusBadgeProps) {
  const stateColor = getStateColor(sensorState);

  return (
    <View style={styles.container}>
      {isSimulated && (
        <View style={styles.simulatedBadge}>
          <Text style={styles.simulatedText}>SIMULATED</Text>
        </View>
      )}
      <View style={styles.badge}>
        <View style={[styles.dot, { backgroundColor: stateColor }]} />
        <Text style={[styles.stateText, { color: stateColor }]}>
          {getStateLabel(sensorState)}
        </Text>
        {sensorState === 'connected' && (
          <Text style={styles.qualityText}>· {getQualityLabel(quality)}</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  simulatedBadge: {
    backgroundColor: '#1E2D3D',
    borderRadius: Radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#FBBF24',
  },
  simulatedText: {
    color: '#FBBF24',
    fontSize: FontSize.xs,
    fontWeight: '700',
    letterSpacing: 1,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  stateText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
  },
  qualityText: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
  },
});
