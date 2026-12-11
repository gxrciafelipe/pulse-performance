import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Line, Text as SvgText } from 'react-native-svg';
import { Colors, FontSize } from './theme';
import { strings } from '../strings';
import type { HrSample } from '../domain/types';

interface TrendChartProps {
  samples: HrSample[];
  maxHR: number;
  width?: number;
  height?: number;
}

const PADDING = { top: 8, right: 8, bottom: 24, left: 32 };

const GAP_THRESHOLD_MS = 5000;

function isEligible(s: HrSample): boolean {
  return s.quality === 'consistent' && s.bpm !== null;
}

/**
 * Splits samples into runs of consecutive eligible samples. Any ineligible
 * sample (null, suspect, unavailable, unknown) or a time gap > 5 s ends a run,
 * so the line is never drawn across missing or doubtful data.
 */
export function buildTrendSegments(samples: HrSample[]): HrSample[][] {
  const segments: HrSample[][] = [];
  let current: HrSample[] = [];
  for (const s of samples) {
    if (!isEligible(s)) {
      if (current.length > 0) segments.push(current);
      current = [];
      continue;
    }
    const prev = current[current.length - 1];
    if (prev && s.elapsedMs - prev.elapsedMs > GAP_THRESHOLD_MS) {
      segments.push(current);
      current = [];
    }
    current.push(s);
  }
  if (current.length > 0) segments.push(current);
  return segments;
}

/**
 * Line chart of BPM over elapsed time (no ECG waveform).
 * Only plots apparently consistent samples; gaps are shown as breaks.
 * No interpolation across gaps.
 */
export default function TrendChart({
  samples,
  maxHR,
  width = 320,
  height = 100,
}: TrendChartProps) {
  const plotW = width - PADDING.left - PADDING.right;
  const plotH = height - PADDING.top - PADDING.bottom;

  const eligible = samples.filter(isEligible);
  const segments = buildTrendSegments(samples);

  // Need at least one drawable segment (2+ consecutive eligible samples).
  if (!segments.some(seg => seg.length >= 2)) {
    return (
      <View style={[styles.empty, { width, height }]}>
        <Text style={styles.emptyText}>{strings.trend.empty}</Text>
      </View>
    );
  }

  const minElapsed = eligible[0].elapsedMs;
  const maxElapsed = eligible[eligible.length - 1].elapsedMs;
  const elapsedRange = maxElapsed - minElapsed || 1;

  const bpmValues = eligible.map(s => s.bpm as number);
  const minBpm = Math.max(0, Math.min(...bpmValues) - 10);
  const maxBpm = Math.max(maxHR, Math.max(...bpmValues) + 10);
  const bpmRange = maxBpm - minBpm || 1;

  function toX(elapsedMs: number) {
    return PADDING.left + ((elapsedMs - minElapsed) / elapsedRange) * plotW;
  }

  function toY(bpm: number) {
    return PADDING.top + (1 - (bpm - minBpm) / bpmRange) * plotH;
  }

  const pathD = segments
    .filter(seg => seg.length >= 2)
    .map(seg => {
      const points = seg.map(s => `${toX(s.elapsedMs).toFixed(1)},${toY(s.bpm as number).toFixed(1)}`);
      return `M ${points.join(' L ')}`;
    })
    .join(' ');

  // Y-axis labels
  const yLabels = [
    { bpm: minBpm, y: toY(minBpm) },
    { bpm: Math.round((minBpm + maxBpm) / 2), y: toY(Math.round((minBpm + maxBpm) / 2)) },
    { bpm: maxBpm, y: toY(maxBpm) },
  ];

  return (
    <View accessible accessibilityLabel={strings.trend.a11y}>
      <Svg width={width} height={height}>
        {/* Y-axis grid lines and labels */}
        {yLabels.map(({ bpm, y }) => (
          <React.Fragment key={bpm}>
            <Line
              x1={PADDING.left}
              y1={y}
              x2={width - PADDING.right}
              y2={y}
              stroke={Colors.border}
              strokeWidth={1}
              strokeDasharray="3,3"
            />
            <SvgText
              x={PADDING.left - 4}
              y={y + 4}
              textAnchor="end"
              fontSize={FontSize.xs}
              fill={Colors.textSecondary}
            >
              {bpm}
            </SvgText>
          </React.Fragment>
        ))}

        {/* HR line */}
        {pathD ? (
          <Path
            d={pathD}
            stroke={Colors.hrCoral}
            strokeWidth={2}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
    borderRadius: 8,
  },
  emptyText: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
  },
});
