import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize, Radius } from '@/components/theme';
import SummaryCard from '@/components/SummaryCard';
import { useLiveSession } from '@/features/live/LiveSessionContext';
import { computeSessionStats } from '@/domain/sessionMath';
import { ZONE_DEFINITIONS } from '@/domain/zones';
import type { ZoneLabel } from '@/domain/types';
import { strings } from '@/strings';

const DEFAULT_MAX_HR = 190;

function formatMs(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}m ${s}s`;
}

function ZoneBar({
  label,
  timeMs,
  totalMs,
  color,
  name,
}: {
  label: ZoneLabel;
  timeMs: number;
  totalMs: number;
  color: string;
  name: string;
}) {
  const fraction = totalMs > 0 ? timeMs / totalMs : 0;
  const pct = Math.round(fraction * 100);

  return (
    <View style={zoneStyles.row} accessible accessibilityLabel={`${name}: ${pct}%`}>
      <Text style={zoneStyles.label}>{label}</Text>
      <View style={zoneStyles.barTrack}>
        <View style={[zoneStyles.barFill, { flex: fraction, backgroundColor: color }]} />
        <View style={{ flex: 1 - fraction }} />
      </View>
      <Text style={zoneStyles.pct}>{pct}%</Text>
      <Text style={zoneStyles.time}>{formatMs(timeMs)}</Text>
    </View>
  );
}

const zoneStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  label: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    width: 36,
    textAlign: 'right',
  },
  barTrack: {
    flex: 1,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.border,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  barFill: {
    borderRadius: 6,
  },
  pct: {
    color: Colors.textPrimary,
    fontSize: FontSize.sm,
    width: 36,
    textAlign: 'right',
  },
  time: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
    width: 52,
    textAlign: 'right',
  },
});

export default function AnalysisScreen() {
  const { lastSession, status, samples, sport, elapsedMs, source } = useLiveSession();

  // Show current running session or last ended session
  const session = lastSession ?? (
    status === 'running'
      ? {
          id: 'current',
          sport,
          source: source ?? 'mock',
          startedAt: Date.now() - elapsedMs,
          endedAt: null,
          durationMs: null,
          status: 'running' as const,
          samples,
        }
      : null
  );

  if (session === null) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>{strings.analysis.emptyTitle}</Text>
        <Text style={styles.emptySubtitle}>{strings.analysis.emptySubtitle}</Text>
      </View>
    );
  }

  const stats = computeSessionStats(session, DEFAULT_MAX_HR);
  const { zones } = stats;

  const coveragePct = Math.round(stats.consistentCoverage * 100);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <Text style={styles.sessionLabel}>
        {session.status === 'running' ? strings.analysis.liveSession : strings.analysis.lastSession} · {session.sport}
        {' · '}
        {session.source === 'mock' ? strings.source.simulated : strings.source.liveSensor}
      </Text>

      {/* Summary cards */}
      <View style={styles.cardRow}>
        <SummaryCard
          label={strings.analysis.avgHr}
          value={stats.avgBpm !== null ? String(stats.avgBpm) : null}
          unit={strings.analysis.unitBpm}
        />
        <SummaryCard
          label={strings.analysis.maxHr}
          value={stats.maxBpm !== null ? String(stats.maxBpm) : null}
          unit={strings.analysis.unitBpm}
          accent
        />
      </View>
      <View style={styles.cardRow}>
        <SummaryCard
          label={strings.analysis.coverage}
          value={`${coveragePct}`}
          unit={strings.analysis.unitPercent}
        />
        <SummaryCard
          label={strings.analysis.duration}
          value={formatMs(stats.durationMs)}
        />
      </View>

      {/* Zone distribution */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{strings.analysis.zoneDistribution}</Text>
        {zones.totalEligibleMs === 0 ? (
          <Text style={styles.noZones}>{strings.analysis.noZones}</Text>
        ) : (
          ZONE_DEFINITIONS.map(def => (
            <ZoneBar
              key={def.label}
              label={def.label}
              name={def.name}
              timeMs={zones.timeMs[def.label]}
              totalMs={zones.totalEligibleMs}
              color={def.color}
            />
          ))
        )}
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
  noZones: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
  },
});
