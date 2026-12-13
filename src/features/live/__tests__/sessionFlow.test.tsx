/**
 * Session flow across providers and the Analysis screen, with a fake adapter
 * and a fake clock. No native modules.
 */
import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import AnalysisScreen from '../../../../app/(tabs)/analysis';
import { LiveSessionProvider, useLiveSession } from '../LiveSessionContext';
import { SettingsProvider, useSettings } from '../../settings/SettingsContext';
import type { SensorAdapter, SensorCapabilities } from '../../../sensors/contracts';
import type { Clock } from '../../../sensors/clock';
import type { HrSample, SensorState } from '../../../domain/types';
import { act, allTexts, hasText, hasTestId, renderTree } from '../../../testing/renderText';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../sensors/ble/BleContext', () => ({
  useBle: () => null,
  useOptionalBle: () => null,
}));

class FakeAdapter implements SensorAdapter {
  readonly id = 'fake';
  readonly displayName = 'Fake';
  readonly capabilities: SensorCapabilities = { heartRate: true, battery: false, rrIntervals: false };
  state: SensorState = 'idle';
  batteryPercent: number | null = null;
  private sampleLs = new Set<(s: HrSample) => void>();
  constructor(readonly source: 'mock' | 'ble') {}
  start() {}
  stop() {}
  onStateChange() { return () => {}; }
  onSample(l: (s: HrSample) => void) { this.sampleLs.add(l); return () => { this.sampleLs.delete(l); }; }
  onBattery() { return () => {}; }
  emit(partial: Partial<HrSample>) {
    const sample: HrSample = {
      elapsedMs: 0, timestampMs: 0, bpm: 120, quality: 'consistent', reasons: [],
      rrMs: null, contact: null, source: this.source, ...partial,
    };
    this.sampleLs.forEach(l => l(sample));
  }
}

function fakeClock() {
  let mono = 1000;
  const clock: Clock = {
    nowUtcMs: () => 1_700_000_000_000 + mono,
    monotonicMs: () => mono,
    isMonotonic: true,
  };
  return { clock, advance: (ms: number) => { mono += ms; } };
}

type Ctx = ReturnType<typeof useLiveSession> & { settings: ReturnType<typeof useSettings> };

function Probe({ onValue }: { onValue: (v: Ctx) => void }) {
  const live = useLiveSession();
  const settings = useSettings();
  onValue({ ...live, settings });
  return null;
}

function setup(adapters: FakeAdapter[]) {
  const { clock, advance } = fakeClock();
  let ctx!: Ctx;
  let i = 0;
  const tree = renderTree(
    <SettingsProvider>
      <LiveSessionProvider clock={clock} adapterFactory={() => adapters[Math.min(i++, adapters.length - 1)]}>
        <Probe onValue={v => { ctx = v; }} />
        <AnalysisScreen />
      </LiveSessionProvider>
    </SettingsProvider>,
  );
  return { tree, advance, get ctx() { return ctx; } };
}

describe('session flow', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('Analysis is empty before any session', () => {
    const { tree } = setup([new FakeAdapter('mock')]);
    expect(hasText(tree, 'No session data')).toBe(true);
  });

  test('ended mock session: SIMULATED, sport label, zones, no-data and max HR used', () => {
    const adapter = new FakeAdapter('mock');
    const env = setup([adapter]);
    act(() => { env.ctx.setSport('tennis'); });
    act(() => { env.ctx.startSession(); });
    act(() => {
      adapter.emit({ elapsedMs: 0, bpm: 90 });     // 46% of 195 → below
      adapter.emit({ elapsedMs: 1000, bpm: 150 }); // 77% → Z3
    });
    act(() => { env.advance(10_000); env.ctx.endSession(); });

    const texts = allTexts(env.tree);
    expect(texts).toContain('Last Session · Tennis · SIMULATED');
    expect(texts).toContain('Max HR used: 195 bpm (fixed at session start)');
    expect(hasTestId(env.tree, 'zone-row-below')).toBe(true);
    // 0–1000 below, 1000–4000 Z3 (freshness), 4000–10000 no data
    expect(texts).toContain('Not in zones: Suspect 0m 0s · Unavailable 0m 0s · No data 0m 6s');
    expect(texts).toContain('77% of max HR');
    expect(env.ctx.lastSession?.durationMs).toBe(10_000);
    expect(hasTestId(env.tree, 'clock-discrepancy')).toBe(false);
  });

  test('session with no eligible data shows dashes, never zeros', () => {
    const adapter = new FakeAdapter('ble');
    const env = setup([adapter]);
    act(() => { env.ctx.startSession(); });
    act(() => { adapter.emit({ elapsedMs: 0, bpm: 230, quality: 'suspect', reasons: ['abrupt_change'] }); });
    act(() => { env.advance(5_000); env.ctx.endSession(); });

    const texts = allTexts(env.tree);
    expect(texts).toContain('Last Session · Running · LIVE SENSOR');
    expect(texts.filter(t => t === '—').length).toBeGreaterThanOrEqual(2); // avg and max
    expect(texts).toContain('Not enough eligible data for zone analysis.');
    expect(hasTestId(env.tree, 'max-percent')).toBe(false);
  });

  test('changing max HR affects the next session only', () => {
    const a1 = new FakeAdapter('mock');
    const a2 = new FakeAdapter('mock');
    const env = setup([a1, a2]);

    act(() => { env.ctx.startSession(); });
    act(() => { a1.emit({ elapsedMs: 0, bpm: 140 }); });
    act(() => { expect(env.ctx.settings.setMaxHr(150)).toBe(true); });
    expect(env.ctx.currentSession?.maxHr).toBe(195); // snapshot unchanged mid-session
    act(() => { env.advance(2_000); env.ctx.endSession(); });
    const first = env.ctx.lastSession!;
    expect(first.maxHr).toBe(195);

    act(() => { env.ctx.startSession(); });
    expect(env.ctx.currentSession?.maxHr).toBe(150);
    expect(first.maxHr).toBe(195);
    // Running session takes precedence in Analysis.
    expect(allTexts(env.tree)).toContain('Max HR used: 150 bpm (fixed at session start)');
  });

  test('invalid max HR values are refused by settings', () => {
    const env = setup([new FakeAdapter('mock')]);
    act(() => {
      expect(env.ctx.settings.setMaxHr(99)).toBe(false);
      expect(env.ctx.settings.setMaxHr(221)).toBe(false);
      expect(env.ctx.settings.setMaxHr(150.5)).toBe(false);
    });
    expect(env.ctx.settings.maxHr).toBe(195);
  });

  test('samples from another source are rejected and not shown', () => {
    const adapter = new FakeAdapter('mock');
    const env = setup([adapter]);
    act(() => { env.ctx.startSession(); });
    act(() => { adapter.emit({ elapsedMs: 0, bpm: 100, source: 'ble' }); });
    expect(env.ctx.currentBpm).toBeNull();
    expect(env.ctx.samples).toHaveLength(0);
    expect(env.ctx.currentSession?.rejectedSourceCount).toBe(1);
  });

  test('long sessions keep every sample (no 500-sample truncation)', () => {
    const adapter = new FakeAdapter('mock');
    const env = setup([adapter]);
    act(() => { env.ctx.startSession(); });
    act(() => {
      for (let i = 0; i < 1200; i++) adapter.emit({ elapsedMs: i * 1000, bpm: 120 });
    });
    act(() => { env.advance(1_200_000); env.ctx.endSession(); });
    expect(env.ctx.lastSession?.samples).toHaveLength(1200);
  });

  test('elapsed time comes from the monotonic clock, not from timer ticks', () => {
    const env = setup([new FakeAdapter('mock')]);
    act(() => { env.ctx.startSession(); });
    act(() => { env.advance(7_300); jest.advanceTimersByTime(500); });
    expect(env.ctx.elapsedMs).toBe(7_300);
  });

  test('app background period is recorded; no samples are synthesized', () => {
    let handler: ((s: AppStateStatus) => void) | undefined;
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, h) => {
      handler = h as (s: AppStateStatus) => void;
      return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
    });
    const adapter = new FakeAdapter('mock');
    const env = setup([adapter]);
    act(() => { env.ctx.startSession(); });
    act(() => { adapter.emit({ elapsedMs: 0, bpm: 120 }); });
    act(() => { env.advance(5_000); handler?.('background'); });
    act(() => { env.advance(30_000); handler?.('active'); });
    expect(env.ctx.currentSession?.interruptions).toEqual([{ fromElapsedMs: 5_000, toElapsedMs: 35_000 }]);
    expect(env.ctx.samples).toHaveLength(1);
    expect(env.ctx.elapsedMs).toBe(35_000);
    expect(allTexts(env.tree)).toContain('App left the foreground 1 time; data may be missing for those periods.');
    spy.mockRestore();
  });
});
