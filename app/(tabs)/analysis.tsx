import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize, Radius } from '@/components/theme';
import SummaryCard from '@/components/SummaryCard';
import ZoneDistribution from '@/components/ZoneDistribution';
import { formatCoverage } from '@/components/QualityIndicator';
import { useLiveSession } from '@/features/live/LiveSessionContext';
import { formatBpm, formatMinSec } from '@/features/live/format';
import { computeSessionStats } from '@/domain/sessionMath';
import { clockDiscrepancyMs } from '@/domain/sessionEngine';
import { SPORTS } from '@/domain/types';
import { strings } from '@/strings';

export default function AnalysisScreen() {
  const { currentSession, lastSession, elapsedMs } = useLiveSession();

  // A running session takes precedence over the last ended one.
  const session = currentSession ?? lastSession;

  const stats = useMemo(() => {
    if (session === null) return null;
    const lastSampleMs = session.samples.length > 0
      ? session.samples[session.samples.length - 1].elapsedMs
      : 0;
    const durationMs = session.durationMs ?? Math.max(elapsedMs, lastSampleMs);
    return computeSessionStats(session.samples, durationMs, session.maxHr);
  }, [session, elapsedMs]);

  if (session === null || stats === null) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>{strings.analysis.emptyTitle}</Text>
        <Text style={styles.emptySubtitle}>{strings.analysis.emptySubtitle}</Text>
      </View>
    );
  }

  const sportLabel = SPORTS.find(s => s.value === session.sport)?.label ?? session.sport;
  const sourceLabel = session.source === 'mock' ? strings.source.simulated : strings.source.liveSensor;
  const coveragePct = Math.round(stats.coverage.fractions.consistent * 100);
  const maxPct = stats.maxPercentOfMaxHr !== null ? Math.round(stats.maxPercentOfMaxHr) : null;
  const interruptions = session.interruptions.length;
  const discrepancyMs = clockDiscrepancyMs(session);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <Text style={styles.sessionLabel}>
        {session.status === 'running' ? strings.analysis.liveSession : strings.analysis.lastSession}
        {' · '}
        {sportLabel}
        {' · '}
        {sourceLabel}
      </Text>
      <Text style={styles.meta}>{strings.analysis.maxHrSetting(session.maxHr)}</Text>

      {/* Summary cards */}
      <View style={styles.cardRow}>
        <SummaryCard
          label={strings.analysis.avgHr}
          value={formatBpm(stats.avgBpm)}
          unit={strings.analysis.unitBpm}
        />
        <SummaryCard
          label={strings.analysis.maxHr}
          value={formatBpm(stats.maxBpm)}
          unit={strings.analysis.unitBpm}
          accent
        />
      </View>
      {maxPct !== null && (
        <Text style={styles.meta} testID="max-percent">{strings.analysis.percentOfMax(maxPct)}</Text>
      )}
      <View style={styles.cardRow}>
        <SummaryCard
          label={strings.analysis.coverage}
          value={stats.durationMs > 0 ? `${coveragePct}` : null}
          unit={strings.analysis.unitPercent}
        />
        <SummaryCard
          label={strings.analysis.duration}
          value={formatMinSec(stats.durationMs)}
        />
      </View>
      <Text style={styles.meta}>{formatCoverage(stats.coverage)}</Text>
      {interruptions > 0 && (
        <Text style={styles.meta}>{strings.analysis.interruptions(interruptions)}</Text>
      )}
      {discrepancyMs !== null && (
        <Text style={styles.meta} testID="clock-discrepancy">
          {strings.analysis.clockDiscrepancy(Math.round(Math.abs(discrepancyMs) / 1000))}
        </Text>
      )}

      {/* Zone distribution */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{strings.analysis.zoneDistribution}</Text>
        <ZoneDistribution stats={stats} maxHr={session.maxHr} />
      </View>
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
  empty: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 32,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontSize: FontSize.xl,
    fontWeight: '700',
  },
  emptySubtitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.md,
    textAlign: 'center',
  },
  sessionLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  meta: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
    textAlign: 'center',
  },
  cardRow: {
    flexDirection: 'row',
    gap: 8,
  },
  section: {
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    padding: 16,
    gap: 4,
  },
  sectionTitle: {
    color: Colors.textPrimary,
    fontSize: FontSize.md,
    fontWeight: '700',
    marginBottom: 12,
  },
});
