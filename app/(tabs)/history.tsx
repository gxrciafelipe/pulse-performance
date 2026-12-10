import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize, Radius } from '@/components/theme';
import { SPORTS } from '@/domain/types';
import type { Sport } from '@/domain/types';

interface MockSession {
  id: string;
  sport: Sport;
  date: string;
  durationLabel: string;
  avgBpm: number;
  maxBpm: number;
}

/** Clearly labeled mock data — not real sensor logs */
const MOCK_SESSIONS: MockSession[] = [
  { id: 'm1', sport: 'running',    date: '2026-12-09 07:14', durationLabel: '32:15', avgBpm: 142, maxBpm: 171 },
  { id: 'm2', sport: 'cycling',    date: '2026-12-07 18:40', durationLabel: '45:02', avgBpm: 128, maxBpm: 158 },
  { id: 'm3', sport: 'strength',   date: '2026-12-05 09:30', durationLabel: '55:48', avgBpm: 115, maxBpm: 148 },
  { id: 'm4', sport: 'basketball', date: '2026-12-02 20:05', durationLabel: '28:33', avgBpm: 155, maxBpm: 184 },
  { id: 'm5', sport: 'walking',    date: '2026-11-30 08:20', durationLabel: '20:00', avgBpm: 95,  maxBpm: 112 },
];

function sportLabel(sport: Sport) {
  return SPORTS.find(s => s.value === sport)?.label ?? sport;
}

export default function HistoryScreen() {
  function handleExport(session: MockSession) {
    Alert.alert(
      'Export (Mock)',
      `CSV export for "${sportLabel(session.sport)}" on ${session.date} will be available in Milestone 06 when real sessions are saved.`,
      [{ text: 'OK' }],
    );
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <View style={styles.banner}>
        <Text style={styles.bannerText}>MOCK DATA — no real sessions stored yet</Text>
      </View>

      {MOCK_SESSIONS.map(session => (
        <View key={session.id} style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.sportLabel}>{sportLabel(session.sport)}</Text>
            <Text style={styles.date}>{session.date}</Text>
          </View>
          <View style={styles.metrics}>
            <View style={styles.metric}>
              <Text style={styles.metricValue}>{session.durationLabel}</Text>
              <Text style={styles.metricLabel}>Duration</Text>
            </View>
            <View style={styles.metric}>
              <Text style={styles.metricValue}>{session.avgBpm}</Text>
              <Text style={styles.metricLabel}>Avg BPM</Text>
            </View>
            <View style={styles.metric}>
              <Text style={[styles.metricValue, styles.maxBpm]}>{session.maxBpm}</Text>
              <Text style={styles.metricLabel}>Max BPM</Text>
            </View>
          </View>
          <Pressable
            style={styles.exportButton}
            onPress={() => handleExport(session)}
            accessibilityRole="button"
            accessibilityLabel={`Export session from ${session.date}`}
          >
            <Text style={styles.exportText}>Export CSV</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    padding: 16,
    gap: 12,
  },
  banner: {
    backgroundColor: '#1A1A00',
    borderRadius: Radius.sm,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FBBF24',
    alignItems: 'center',
  },
  bannerText: {
    color: '#FBBF24',
    fontSize: FontSize.xs,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sportLabel: {
    color: Colors.textPrimary,
    fontSize: FontSize.md,
    fontWeight: '700',
  },
  date: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
  },
  metrics: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  metric: {
    alignItems: 'center',
    gap: 2,
  },
  metricValue: {
    color: Colors.textPrimary,
    fontSize: FontSize.xl,
    fontWeight: '700',
  },
  maxBpm: {
    color: Colors.hrCoral,
  },
  metricLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  exportButton: {
    borderRadius: Radius.sm,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    alignSelf: 'flex-end',
  },
  exportText: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
  },
});
