import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize } from './theme';
import { ZONE_DEFINITIONS, zoneBpmRange, type ZoneDefinition } from '../domain/zones';
import type { SessionStats } from '../domain/types';
import { formatMinSec } from '../features/live/format';
import { strings } from '../strings';

interface ZoneDistributionProps {
  stats: SessionStats;
  maxHr: number;
}

function rangeText(def: ZoneDefinition, maxHr: number): string {
  const range = zoneBpmRange(def, maxHr);
  if (range === null) return '';
  if (range.maxBpm === null) return `≥${range.minBpm}`;
  if (def.minPct === 0) return `<${range.maxBpm + 1}`;
  return `${range.minBpm}–${range.maxBpm}`;
}

/**
 * Time-in-zone bars (share of zone-eligible time) plus the time that was not
 * assigned to any zone. The 'below' bucket is shown as its own row.
 */
export default function ZoneDistribution({ stats, maxHr }: ZoneDistributionProps) {
  const { zones, coverage } = stats;

  return (
    <View>
      {zones.totalEligibleMs === 0 ? (
        <Text style={styles.note}>{strings.analysis.noZones}</Text>
      ) : (
        ZONE_DEFINITIONS.map(def => {
          const timeMs = zones.timeMs[def.label];
          const fraction = timeMs / zones.totalEligibleMs;
          const pct = Math.round(fraction * 100);
          const range = rangeText(def, maxHr);
          return (
            <View
              key={def.label}
              style={styles.row}
              accessible
              accessibilityLabel={strings.analysis.zoneA11y(strings.analysis.zoneName[def.label], pct, range)}
              testID={`zone-row-${def.label}`}
            >
              <View style={styles.labelCol}>
                <Text style={styles.label}>{strings.analysis.zoneShortLabel[def.label]}</Text>
                <Text style={styles.range}>{range}</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { flex: fraction, backgroundColor: def.color }]} />
                <View style={{ flex: 1 - fraction }} />
              </View>
              <Text style={styles.pct}>{pct}%</Text>
              <Text style={styles.time}>{formatMinSec(timeMs)}</Text>
            </View>
          );
        })
      )}

      <Text style={styles.note}>{strings.analysis.zoneNote}</Text>
      <Text style={styles.excluded} testID="zone-excluded">
        {`${strings.analysis.notInZones}: ${strings.analysis.suspectTime} ${formatMinSec(coverage.ms.suspect)}`}
        {` · ${strings.analysis.unavailableTime} ${formatMinSec(coverage.ms.unavailable)}`}
        {` · ${strings.analysis.noDataTime} ${formatMinSec(coverage.ms.unknown + coverage.ms.noData)}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  labelCol: {
    width: 56,
    alignItems: 'flex-end',
  },
  label: {
    color: Colors.textPrimary,
    fontSize: FontSize.sm,
    fontWeight: '600',
  },
  range: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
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
    width: 40,
    textAlign: 'right',
  },
  time: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
    width: 56,
    textAlign: 'right',
  },
  note: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
    marginTop: 4,
    lineHeight: 16,
  },
  excluded: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
    marginTop: 4,
  },
});
