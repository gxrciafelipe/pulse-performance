import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Radius } from './theme';
import { strings } from '../strings';
import type { QualityReason, SignalQuality, TimeCoverage } from '../domain/types';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

interface QualityIndicatorProps {
  quality: SignalQuality;
  reasons: QualityReason[];
  coverage: TimeCoverage;
}

/** Distinct icon shape per state so quality is never conveyed by color alone. */
const ICONS: Record<SignalQuality, IoniconsName> = {
  consistent: 'checkmark-circle-outline',
  suspect: 'warning-outline',
  unavailable: 'close-circle-outline',
  unknown: 'help-circle-outline',
};

const COLORS: Record<SignalQuality, string> = {
  consistent: Colors.accent,
  suspect: '#FBBF24',
  unavailable: Colors.hrCoral,
  unknown: Colors.textSecondary,
};

const pct = (fraction: number) => `${Math.round(fraction * 100)}%`;

/**
 * Time-weighted coverage text. 'unknown' (e.g. not connected) and 'noData'
 * (no fresh sample) are shown together as "No data".
 */
export function formatCoverage(coverage: TimeCoverage): string {
  if (coverage.durationMs <= 0) return strings.quality.coverageNone;
  const f = coverage.fractions;
  const parts = [
    `${strings.quality.consistent} ${pct(f.consistent)}`,
    `${strings.quality.suspect} ${pct(f.suspect)}`,
    `${strings.quality.unavailable} ${pct(f.unavailable)}`,
    `${strings.quality.noData} ${pct(f.unknown + f.noData)}`,
  ];
  return `${strings.quality.coverage}: ${parts.join(' · ')}`;
}

/**
 * Current sample quality (icon + text + reasons) and time-weighted coverage.
 * Heuristics are experimental; labels never claim accuracy.
 */
export default function QualityIndicator({ quality, reasons, coverage }: QualityIndicatorProps) {
  const label = strings.quality[quality];
  const reasonText = reasons.map(r => strings.qualityReason[r]).join(', ');

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{strings.quality.title}</Text>
      <View
        style={styles.row}
        accessible
        accessibilityLabel={strings.quality.a11y(reasonText ? `${label} (${reasonText})` : label)}
      >
        <Ionicons name={ICONS[quality]} size={18} color={COLORS[quality]} />
        <Text style={[styles.label, { color: COLORS[quality] }]}>{label}</Text>
        {reasonText !== '' && <Text style={styles.reasons}>· {reasonText}</Text>}
      </View>
      <Text style={styles.coverage}>{formatCoverage(coverage)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    padding: 12,
    gap: 4,
  },
  title: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  label: {
    fontSize: FontSize.md,
    fontWeight: '700',
  },
  reasons: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    flexShrink: 1,
  },
  coverage: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
  },
});
