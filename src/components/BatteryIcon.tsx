/**
 * Battery icon with fill level that visually drains based on percentage.
 * Uses react-native-svg for crisp rendering at any size.
 */

import React from 'react';
import Svg, { Rect } from 'react-native-svg';
import { Colors } from './theme';

interface BatteryIconProps {
  percent: number;
  size?: number;
  color?: string;
}

export default function BatteryIcon({ percent, size = 16, color }: BatteryIconProps) {
  const clamped = Math.max(0, Math.min(100, percent));

  const fillColor =
    color ?? (clamped > 20 ? Colors.accent : Colors.hrCoral);

  // Proportions based on a 24x12 viewBox
  const bodyWidth = 20;
  const bodyHeight = 12;
  const tipWidth = 2.5;
  const tipHeight = 5;
  const totalWidth = bodyWidth + tipWidth + 0.5;
  const inset = 2; // padding inside body
  const fillMaxWidth = bodyWidth - inset * 2;
  const fillWidth = (clamped / 100) * fillMaxWidth;
  const fillHeight = bodyHeight - inset * 2;

  const aspect = totalWidth / bodyHeight;
  const w = size * aspect;
  const h = size;

  return (
    <Svg width={w} height={h} viewBox={`0 0 ${totalWidth} ${bodyHeight}`}>
      {/* Body outline */}
      <Rect
        x={0.5}
        y={0.5}
        width={bodyWidth - 1}
        height={bodyHeight - 1}
        rx={2}
        ry={2}
        stroke={fillColor}
        strokeWidth={1}
        fill="none"
      />
      {/* Tip (positive terminal) */}
      <Rect
        x={bodyWidth}
        y={(bodyHeight - tipHeight) / 2}
        width={tipWidth}
        height={tipHeight}
        rx={0.5}
        ry={0.5}
        fill={fillColor}
      />
      {/* Fill level */}
      {fillWidth > 0 && (
        <Rect
          x={inset}
          y={inset}
          width={fillWidth}
          height={fillHeight}
          rx={1}
          ry={1}
          fill={fillColor}
        />
      )}
    </Svg>
  );
}
