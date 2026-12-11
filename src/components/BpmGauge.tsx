import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Colors, FontSize } from './theme';
import { strings } from '../strings';
import type { SignalQuality } from '../domain/types';

interface BpmGaugeProps {
  bpm: number | null;
  maxHR: number;
  quality: SignalQuality;
  size?: number;
}

const STROKE_WIDTH = 12;

/**
 * SVG arc gauge showing current BPM as a filled arc from 0 to maxHR.
 * Displays "—" for null/unavailable BPM — never fabricates values.
 * Values above maxHR are shown as received; only the arc fill is capped.
 */
export default function BpmGauge({ bpm, maxHR, quality, size = 200 }: BpmGaugeProps) {
  const radius = (size - STROKE_WIDTH) / 2;
  const cx = size / 2;
  const cy = size / 2;

  // Arc spans 240 degrees (from 150° to 390° = 30°), starting bottom-left
  const START_ANGLE = 150;
  const TOTAL_DEGREES = 240;

  const fraction = bpm !== null && maxHR > 0
    ? Math.min(bpm / maxHR, 1)
    : 0;

  const fillDegrees = fraction * TOTAL_DEGREES;

  function polarToCartesian(angleDeg: number) {
    const rad = (angleDeg - 90) * (Math.PI / 180);
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    };
  }

  function describeArc(startDeg: number, endDeg: number) {
    const start = polarToCartesian(endDeg);
    const end = polarToCartesian(startDeg);
    const largeArcFlag = endDeg - startDeg <= 180 ? '0' : '1';
    return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
  }

  const trackPath = describeArc(START_ANGLE, START_ANGLE + TOTAL_DEGREES);
  const fillPath = fillDegrees > 0
    ? describeArc(START_ANGLE, START_ANGLE + fillDegrees)
    : null;

  const arcColor =
    quality === 'suspect' ? '#FBBF24'
    : quality === 'unavailable' ? Colors.textSecondary
    : bpm !== null && maxHR > 0 && bpm / maxHR >= 0.9 ? Colors.hrCoral
    : Colors.accent;

  const bpmLabel = bpm !== null ? String(bpm) : '—';
  const qualityNote =
    quality === 'suspect' ? strings.gauge.suspect
    : quality === 'unavailable' ? strings.gauge.unavailable
    : quality === 'unknown' && bpm !== null ? strings.gauge.unknown
    : null;

  return (
    <View style={styles.container} accessible accessibilityLabel={strings.gauge.a11y(bpmLabel)}>
      <Svg width={size} height={size}>
        {/* Track */}
        <Path
          d={trackPath}
          stroke={Colors.card}
          strokeWidth={STROKE_WIDTH}
          fill="none"
          strokeLinecap="round"
        />
        {/* Fill */}
        {fillPath && (
          <Path
            d={fillPath}
            stroke={arcColor}
            strokeWidth={STROKE_WIDTH}
            fill="none"
            strokeLinecap="round"
          />
        )}
        {/* Center background */}
        <Circle
          cx={cx}
          cy={cy}
          r={radius - STROKE_WIDTH / 2 - 4}
          fill={Colors.background}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.labelContainer]}>
        <Text style={styles.bpmValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
          {bpmLabel}
        </Text>
        <Text style={styles.bpmUnit}>{strings.gauge.unit}</Text>
        {qualityNote && (
          <Text style={styles.qualityNote}>{qualityNote}</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bpmValue: {
    color: Colors.textPrimary,
    fontSize: FontSize.xxl,
    fontWeight: '800',
    lineHeight: FontSize.xxl * 1.1,
    minWidth: 80,
    textAlign: 'center',
  },
  bpmUnit: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  qualityNote: {
    color: '#FBBF24',
    fontSize: FontSize.xs,
    marginTop: 2,
    textAlign: 'center',
  },
});
