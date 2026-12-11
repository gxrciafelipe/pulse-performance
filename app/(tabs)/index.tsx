import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize, Radius } from '@/components/theme';
import BpmGauge from '@/components/BpmGauge';
import TrendChart from '@/components/TrendChart';
import SummaryCard from '@/components/SummaryCard';
import SportSelector from '@/components/SportSelector';
import StatusBadge from '@/components/StatusBadge';
import BatteryIcon from '@/components/BatteryIcon';
import QualityIndicator from '@/components/QualityIndicator';
import { useLiveSession } from '@/features/live/LiveSessionContext';
import { useBle } from '@/sensors/ble/BleContext';
import { computeAvgBpm, computeMaxBpm, formatDuration } from '@/domain/sessionMath';
import { computeQualityCoverage } from '@/domain/signalQuality';
import { formatRr } from '@/features/live/format';
import { strings } from '@/strings';

const DEFAULT_MAX_HR = 190;

export default function LiveScreen() {
  const {
    status,
    sport,
    setSport,
    source,
    sensorState,
    currentBpm,
    currentQuality,
    currentRrMs,
    batteryPercent,
    elapsedMs,
    samples,
    startSession,
    endSession,
  } = useLiveSession();

  const { connectionState: bleState, connectedDeviceName, discoveryResult } = useBle();
  const isRunning = status === 'running';
  const avgBpm = isRunning ? computeAvgBpm(samples) : null;
  const maxBpm = isRunning ? computeMaxBpm(samples) : null;
  const coverage = useMemo(() => computeQualityCoverage(samples), [samples]);
  const latestReasons = samples.length > 0 ? samples[samples.length - 1].reasons : [];
  const bleHrReady = bleState === 'connected' && discoveryResult?.hasHeartRate === true;
  const rrValue = isRunning ? formatRr(currentRrMs) : null;
  // Battery is only meaningful while the sensor link is up; hide last-known values otherwise.
  const sensorLinked = sensorState === 'connected' || sensorState === 'no_signal';

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      {/* Sport selector */}
      <View style={styles.sportRow}>
        <Text style={styles.sectionLabel}>{strings.live.sport}</Text>
        <SportSelector value={sport} onChange={setSport} disabled={isRunning} />
      </View>

      {/* Status: source label follows the session source, not the BLE link */}
      <View style={styles.statusRow}>
        <StatusBadge sensorState={sensorState} source={isRunning ? source : null} />
        {isRunning && source === 'ble' && connectedDeviceName && (
          <Text style={styles.bleLabel}>{connectedDeviceName}</Text>
        )}
        {isRunning && sensorLinked && batteryPercent !== null && (
          <View style={styles.batteryRow}>
            <BatteryIcon percent={batteryPercent} size={14} />
            <Text style={styles.battery}>{batteryPercent}%</Text>
          </View>
        )}
      </View>

      {/* BPM Gauge */}
      <BpmGauge
        bpm={isRunning ? currentBpm : null}
        maxHR={DEFAULT_MAX_HR}
        quality={currentQuality}
        size={220}
      />

      {/* Summary cards */}
      <View style={styles.cardRow}>
        <SummaryCard
          label={strings.live.avgHr}
          value={avgBpm !== null ? String(avgBpm) : null}
          unit={strings.live.unitBpm}
        />
        <SummaryCard
          label={strings.live.maxHr}
          value={maxBpm !== null ? String(maxBpm) : null}
          unit={strings.live.unitBpm}
          accent
        />
      </View>
      <View style={styles.cardRow}>
        <SummaryCard
          label={strings.live.time}
          value={isRunning ? formatDuration(elapsedMs) : null}
        />
        <SummaryCard
          label={strings.live.rrLast}
          value={rrValue}
          unit={rrValue !== strings.live.notApplicable ? strings.live.unitMs : undefined}
        />
      </View>

      {/* Signal quality */}
      {isRunning && (
        <QualityIndicator quality={currentQuality} reasons={latestReasons} coverage={coverage} />
      )}

      {/* Trend chart */}
      {isRunning && samples.length >= 2 && (
        <View style={styles.chartContainer}>
          <Text style={styles.sectionLabel}>{strings.live.trend}</Text>
          <TrendChart samples={samples} maxHR={DEFAULT_MAX_HR} width={320} height={100} />
        </View>
      )}

      {/* Start / End button */}
      <Pressable
        style={[styles.button, isRunning ? styles.buttonEnd : styles.buttonStart]}
        onPress={isRunning ? endSession : startSession}
        accessibilityRole="button"
        accessibilityLabel={isRunning ? strings.live.endSessionA11y : strings.live.startSessionA11y}
      >
        <Text style={styles.buttonText}>
          {isRunning ? strings.live.endSession : strings.live.startSession}
        </Text>
      </Pressable>

      {!isRunning && (
        <Text style={styles.endedNote} testID="next-source-note">
          {bleHrReady
            ? strings.live.nextSourceBle(connectedDeviceName ?? '')
            : strings.live.nextSourceMock}
        </Text>
      )}

      {status === 'ended' && (
        <Text style={styles.endedNote}>{strings.live.sessionEnded}</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 20,
    gap: 16,
  },
  sportRow: {
    width: '100%',
    gap: 6,
  },
  sectionLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  batteryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  battery: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
  },
  bleLabel: {
    color: Colors.accent,
    fontSize: FontSize.xs,
    fontWeight: '600',
  },
  cardRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  chartContainer: {
    width: '100%',
    gap: 6,
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    padding: 12,
  },
  button: {
    borderRadius: Radius.lg,
    paddingVertical: 16,
    paddingHorizontal: 48,
    alignItems: 'center',
    minWidth: 200,
    marginTop: 4,
  },
  buttonStart: {
    backgroundColor: Colors.accent,
  },
  buttonEnd: {
    backgroundColor: Colors.hrCoral,
  },
  buttonText: {
    color: Colors.background,
    fontSize: FontSize.lg,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  endedNote: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    textAlign: 'center',
  },
});
