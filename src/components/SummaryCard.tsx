import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize, Radius } from './theme';

interface SummaryCardProps {
  label: string;
  value: string | null;
  unit?: string;
  /** Highlight the value in accent color */
  accent?: boolean;
}

/**
 * Displays a single metric (label + value + unit).
 * Shows "—" when value is null — never fabricates numbers.
 */
export default function SummaryCard({ label, value, unit, accent }: SummaryCardProps) {
  const displayValue = value ?? '—';

  return (
    <View style={styles.card}>
      <Text style={styles.label} numberOfLines={1}>{label}</Text>
      <View style={styles.row}>
        <Text
          style={[styles.value, accent && styles.valueAccent]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {displayValue}
        </Text>
        {unit && value !== null && (
          <Text style={styles.unit}>{unit}</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
    minWidth: 90,
    flex: 1,
  },
  label: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  value: {
    color: Colors.textPrimary,
    fontSize: FontSize.xl,
    fontWeight: '700',
    flexShrink: 1,
  },
  valueAccent: {
    color: Colors.accent,
  },
  unit: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
  },
});
