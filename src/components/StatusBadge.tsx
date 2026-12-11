import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize, Radius } from './theme';
import { strings } from '../strings';
import type { SampleSource, SensorState } from '../domain/types';

interface StatusBadgeProps {
  sensorState: SensorState;
  /** Source of the active session; null hides the source label */
  source: SampleSource | null;
}

const WARNING = '#FBBF24';

function getStateColor(state: SensorState): string {
  switch (state) {
    case 'connected': return Colors.accent;
    case 'connecting':
    case 'reconnecting': return WARNING;
    case 'no_signal':
    case 'disconnected': return Colors.hrCoral;
    case 'idle': return Colors.textSecondary;
  }
}

/**
 * Connection state (dot + text) and a source label. The source label comes from
 * the session's source, never from the BLE link state, so simulated data is
 * always labeled SIMULATED even if a sensor is connected.
 */
export default function StatusBadge({ sensorState, source }: StatusBadgeProps) {
  const stateColor = getStateColor(sensorState);

  return (
    <View style={styles.container}>
      {source === 'mock' && (
        <View style={[styles.sourceBadge, styles.simulatedBadge]} testID="source-badge">
          <Text style={[styles.sourceText, { color: WARNING }]}>{strings.source.simulated}</Text>
        </View>
      )}
      {source === 'ble' && (
        <View style={[styles.sourceBadge, styles.liveBadge]} testID="source-badge">
          <Text style={[styles.sourceText, { color: Colors.accent }]}>{strings.source.liveSensor}</Text>
        </View>
      )}
      <View style={styles.badge}>
        <View style={[styles.dot, { backgroundColor: stateColor }]} />
        <Text style={[styles.stateText, { color: stateColor }]}>
          {strings.sensorState[sensorState]}
        </Text>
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
  sourceBadge: {
    backgroundColor: '#1E2D3D',
    borderRadius: Radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
  },
  simulatedBadge: {
    borderColor: WARNING,
  },
  liveBadge: {
    borderColor: Colors.accent,
  },
  sourceText: {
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
});
