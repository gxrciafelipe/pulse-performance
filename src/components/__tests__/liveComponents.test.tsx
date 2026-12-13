import React from 'react';
import StatusBadge from '../StatusBadge';
import QualityIndicator, { formatCoverage } from '../QualityIndicator';
import BpmGauge from '../BpmGauge';
import { buildTrendSegments } from '../TrendChart';
import { computeSessionStats } from '../../domain/sessionMath';
import { formatRr } from '../../features/live/format';
import { hasA11yLabel, hasTestId, hasText, renderTree } from '../../testing/renderText';
import type { HrSample, SignalQuality } from '../../domain/types';

// Icon fonts are not loadable in Jest; the icon is decorative (text carries meaning).
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

function s(elapsedMs: number, bpm: number | null, quality: SignalQuality): HrSample {
  return {
    elapsedMs, timestampMs: elapsedMs, bpm, quality,
    reasons: [], rrMs: null, contact: null, source: 'ble',
  };
}

describe('StatusBadge', () => {
  test('mock source shows SIMULATED', () => {
    const tree = renderTree(<StatusBadge sensorState="connected" source="mock" />);
    expect(hasText(tree, 'SIMULATED')).toBe(true);
    expect(hasText(tree, 'LIVE SENSOR')).toBe(false);
  });

  test('ble source shows LIVE SENSOR and keeps it while reconnecting', () => {
    const tree = renderTree(<StatusBadge sensorState="reconnecting" source="ble" />);
    expect(hasText(tree, 'LIVE SENSOR')).toBe(true);
    expect(hasText(tree, 'Reconnecting…')).toBe(true);
    expect(hasText(tree, 'SIMULATED')).toBe(false);
  });

  test('no source label without a session', () => {
    const tree = renderTree(<StatusBadge sensorState="idle" source={null} />);
    expect(hasTestId(tree, 'source-badge')).toBe(false);
  });
});

describe('QualityIndicator', () => {
  test('shows quality as text and reasons, with an accessible label', () => {
    const { coverage } = computeSessionStats(
      [s(0, 80, 'consistent'), s(1000, 200, 'suspect')], 2000, 195,
    );
    const tree = renderTree(
      <QualityIndicator quality="suspect" reasons={['rr_repeated_4000']} coverage={coverage} />,
    );
    expect(hasText(tree, 'Suspect')).toBe(true);
    expect(hasText(tree, '· repeated 4000 ms RR')).toBe(true);
    expect(hasA11yLabel(tree, 'Signal quality: Suspect (repeated 4000 ms RR)')).toBe(true);
    expect(
      hasText(tree, 'Coverage by time: Apparently consistent 50% · Suspect 50% · Unavailable 0% · No data 0%'),
    ).toBe(true);
  });

  test('coverage text when there is no elapsed time', () => {
    expect(formatCoverage(computeSessionStats([], 0, 195).coverage)).toBe('Coverage: no data yet');
  });

  test('unknown and no-data time are shown together as No data', () => {
    const samples = [s(0, 80, 'consistent'), { ...s(1000, null, 'unknown'), reasons: ['not_connected' as const] }];
    // 0–1000 consistent, 1000–4000 unknown (freshness), 4000–10000 no data
    const { coverage } = computeSessionStats(samples, 10000, 195);
    expect(formatCoverage(coverage)).toBe(
      'Coverage by time: Apparently consistent 10% · Suspect 0% · Unavailable 0% · No data 90%',
    );
  });
});

describe('BpmGauge', () => {
  test('null BPM shows a dash, never a number', () => {
    const tree = renderTree(<BpmGauge bpm={null} maxHR={190} quality="unavailable" />);
    expect(hasText(tree, '—')).toBe(true);
    expect(hasText(tree, 'Signal unavailable')).toBe(true);
  });

  test('a value with unknown quality carries a warning note', () => {
    const tree = renderTree(<BpmGauge bpm={80} maxHR={190} quality="unknown" />);
    expect(hasText(tree, 'Quality unknown')).toBe(true);
  });

  test('BPM above max HR is shown as received', () => {
    const tree = renderTree(<BpmGauge bpm={215} maxHR={190} quality="consistent" />);
    expect(hasText(tree, '215')).toBe(true);
  });
});

describe('buildTrendSegments', () => {
  test('breaks the line at null, suspect, unavailable and unknown samples', () => {
    const segments = buildTrendSegments([
      s(0, 80, 'consistent'),
      s(1000, 82, 'consistent'),
      s(2000, 200, 'suspect'),
      s(3000, 84, 'consistent'),
      s(4000, 85, 'consistent'),
      s(5000, null, 'unavailable'),
      s(6000, 86, 'consistent'),
      s(7000, null, 'unknown'),
      s(8000, 87, 'consistent'),
    ]);
    expect(segments.map(seg => seg.map(x => x.bpm))).toEqual([[80, 82], [84, 85], [86], [87]]);
  });

  test('breaks the line on time gaps > 5 s', () => {
    const segments = buildTrendSegments([
      s(0, 80, 'consistent'),
      s(1000, 81, 'consistent'),
      s(7000, 82, 'consistent'),
    ]);
    expect(segments).toHaveLength(2);
  });
});

describe('formatRr', () => {
  test('N/A when the source provides no RR', () => {
    expect(formatRr(null)).toBe('N/A');
  });
  test('null (dash) when no RR in the latest sample', () => {
    expect(formatRr([])).toBeNull();
  });
  test('latest RR rounded to ms', () => {
    expect(formatRr([743.1640625, 725.5859375])).toBe('726');
  });
});
