import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize, Radius } from '@/components/theme';
import BpmGauge from '@/components/BpmGauge';
import TrendChart from '@/components/TrendChart';
import SummaryCard from '@/components/SummaryCard';
import SportSelector from '@/components/SportSelector';
import StatusBadge from '@/components/StatusBadge';
import { useLiveSession } from '@/features/live/LiveSessionContext';
import { computeAvgBpm, computeMaxBpm, formatDuration } from '@/domain/sessionMath';

const DEFAULT_MAX_HR = 190;

export default function LiveScreen() {
  const {
    status,
    sport,
    setSport,
    sensorState,
    currentBpm,
    currentQuality,
    batteryPercent,
    elapsedMs,
    samples,
    startSession,
    endSession,
  } = useLiveSession();

  const isRunning = status === 'running';
  const avgBpm = isRunning ? computeAvgBpm(samples) : null;
  const maxBpm = isRunning ? computeMaxBpm(samples) : null;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      {/* Sport selector */}
      <View style={styles.sportRow}>
        <Text style={styles.sectionLabel}>Sport</Text>
        <SportSelector value={sport} onChange={setSport} disabled={isRunning} />
      </View>

      {/* Status */}
      <View style={styles.statusRow}>
        <StatusBadge
          sensorState={sensorState}
          quality={currentQuality}
          isSimulated
        />
        {batteryPercent !== null && isRunning && (
          <Text style={styles.battery}>{batteryPercent}% 🔋</Text>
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
          label="Avg HR"
          value={avgBpm !== null ? String(avgBpm) : null}
          unit="bpm"
        />
        <SummaryCard
          label="Max HR"
          value={maxBpm !== null ? String(maxBpm) : null}
          unit="bpm"
          accent
        />
        <SummaryCard
          label="Time"
          value={isRunning ? formatDuration(elapsedMs) : null}
        />
      </View>

      {/* Trend chart */}
      {isRunning && samples.length >= 2 && (
        <View style={styles.chartContainer}>
          <Text style={styles.sectionLabel}>HR Trend</Text>
          <TrendChart samples={samples} maxHR={DEFAULT_MAX_HR} width={320} height={100} />
        </View>
      )}

      {/* Start / End button */}
      <Pressable
        style={[styles.button, isRunning ? styles.buttonEnd : styles.buttonStart]}
        onPress={isRunning ? endSession : startSession}
        accessibilityRole="button"
        accessibilityLabel={isRunning ? 'End session' : 'Start session'}
      >
        <Text style={styles.buttonText}>
          {isRunning ? 'End Session' : 'Start Session'}
        </Text>
      </Pressable>

      {status === 'ended' && (
        <Text style={styles.endedNote}>
          Session ended — view results in Analysis
        </Text>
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
  battery: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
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
