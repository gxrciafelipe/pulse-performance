/**
 * Live screen + LiveSessionProvider integration with a fake sensor adapter.
 * The BLE context is mocked; no native modules are used.
 */
import React from 'react';
import LiveScreen from '../../../../app/(tabs)/index';
import { LiveSessionProvider, useLiveSession } from '../LiveSessionContext';
import { SettingsProvider } from '../../settings/SettingsContext';
import type { SensorAdapter, SensorCapabilities } from '../../../sensors/contracts';
import type { HrSample, SensorState } from '../../../domain/types';
import { act, hasA11yLabel, hasText, renderTree } from '../../../testing/renderText';
import type { ReactTestRenderer } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

const mockBle = {
  connectionState: 'connected',
  connectedDeviceName: 'HR Strap',
  discoveryResult: { hasHeartRate: true },
  batteryPercent: 67,
  createHrAdapter: jest.fn(),
};

jest.mock('../../../sensors/ble/BleContext', () => ({
  useBle: () => mockBle,
  useOptionalBle: () => mockBle,
}));

class FakeAdapter implements SensorAdapter {
  readonly id = 'fake';
  readonly displayName = 'Fake';
  readonly capabilities: SensorCapabilities;
  state: SensorState = 'idle';
  batteryPercent: number | null = 55;
  private stateLs = new Set<(s: SensorState) => void>();
  private sampleLs = new Set<(s: HrSample) => void>();
  private batteryLs = new Set<(p: number) => void>();
  constructor(readonly source: 'mock' | 'ble') {
    this.capabilities = { heartRate: true, battery: true, rrIntervals: source === 'ble' };
  }
  start() { this.emitState('connected'); }
  stop() { this.state = 'idle'; }
  onStateChange(l: (s: SensorState) => void) { this.stateLs.add(l); return () => { this.stateLs.delete(l); }; }
  onSample(l: (s: HrSample) => void) { this.sampleLs.add(l); return () => { this.sampleLs.delete(l); }; }
  onBattery(l: (p: number) => void) { this.batteryLs.add(l); return () => { this.batteryLs.delete(l); }; }
  emitState(s: SensorState) { this.state = s; this.stateLs.forEach(l => l(s)); }
  emitSample(partial: Partial<HrSample>) {
    const sample: HrSample = {
      elapsedMs: 0, timestampMs: 0, bpm: 75, quality: 'consistent', reasons: [],
      rrMs: this.source === 'ble' ? [800.78125] : null, contact: null, source: this.source,
      ...partial,
    };
    this.sampleLs.forEach(l => l(sample));
  }
}

function pressStart(tree: ReactTestRenderer) {
  const button = tree.root.findAll(
    n => n.props.accessibilityLabel === 'Start session' && typeof n.props.onPress === 'function',
  )[0];
  if (!button) throw new Error('Start button not found');
  act(() => { button.props.onPress(); });
}

describe('LiveSessionProvider.endSession', () => {
  function Probe({ onValue }: { onValue: (v: ReturnType<typeof useLiveSession>) => void }) {
    onValue(useLiveSession());
    return null;
  }

  test('ending without a running session does not create or overwrite a session', () => {
    jest.useFakeTimers();
    const adapter = new FakeAdapter('ble');
    let ctx!: ReturnType<typeof useLiveSession>;
    renderTree(
      <LiveSessionProvider adapterFactory={() => adapter}>
        <Probe onValue={v => { ctx = v; }} />
      </LiveSessionProvider>,
    );

    act(() => { ctx.endSession(); });
    expect(ctx.lastSession).toBeNull();

    act(() => { ctx.startSession(); });
    act(() => { ctx.endSession(); });
    const first = ctx.lastSession;
    expect(first?.source).toBe('ble');

    act(() => { ctx.endSession(); }); // stray second press
    expect(ctx.lastSession).toBe(first);
    jest.useRealTimers();
  });
});

describe('Live screen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockBle.createHrAdapter.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('BLE session: labeled LIVE SENSOR, shows real BPM and RR', () => {
    const adapter = new FakeAdapter('ble');
    mockBle.createHrAdapter.mockReturnValue(adapter);
    const tree = renderTree(<SettingsProvider><LiveSessionProvider><LiveScreen /></LiveSessionProvider></SettingsProvider>);

    expect(hasText(tree, 'Next session uses live sensor: HR Strap')).toBe(true);
    pressStart(tree);
    act(() => { adapter.emitSample({ bpm: 75 }); });

    expect(hasText(tree, 'LIVE SENSOR')).toBe(true);
    expect(hasText(tree, 'SIMULATED')).toBe(false);
    expect(hasText(tree, '75')).toBe(true);
    expect(hasText(tree, '801')).toBe(true); // RR card, ms
    expect(hasText(tree, 'Apparently consistent')).toBe(true);
  });

  test('BLE disconnect: dash instead of last value, no simulated fallback', () => {
    const adapter = new FakeAdapter('ble');
    mockBle.createHrAdapter.mockReturnValue(adapter);
    const tree = renderTree(<SettingsProvider><LiveSessionProvider><LiveScreen /></LiveSessionProvider></SettingsProvider>);
    pressStart(tree);
    act(() => { adapter.emitSample({ bpm: 92 }); });
    expect(hasA11yLabel(tree, 'Heart rate: 92 BPM')).toBe(true);

    act(() => { adapter.emitState('reconnecting'); });

    expect(hasA11yLabel(tree, 'Heart rate: — BPM')).toBe(true);
    expect(hasText(tree, '—')).toBe(true);
    expect(hasText(tree, 'LIVE SENSOR')).toBe(true);
    expect(hasText(tree, 'Reconnecting…')).toBe(true);
    expect(hasText(tree, 'SIMULATED')).toBe(false);
  });

  test('stale gap marker clears the gauge', () => {
    const adapter = new FakeAdapter('ble');
    mockBle.createHrAdapter.mockReturnValue(adapter);
    const tree = renderTree(<SettingsProvider><LiveSessionProvider><LiveScreen /></LiveSessionProvider></SettingsProvider>);
    pressStart(tree);
    act(() => { adapter.emitSample({ bpm: 88 }); });
    act(() => {
      adapter.emitSample({ bpm: null, quality: 'unavailable', reasons: ['stale'], rrMs: [] });
      adapter.emitState('no_signal');
    });
    expect(hasA11yLabel(tree, 'Heart rate: — BPM')).toBe(true);
    expect(hasText(tree, 'Signal unavailable')).toBe(true);
  });

  test('simulated session stays SIMULATED even while a BLE device is connected', () => {
    const adapter = new FakeAdapter('mock');
    const tree = renderTree(
      <SettingsProvider>
        <LiveSessionProvider adapterFactory={() => adapter}><LiveScreen /></LiveSessionProvider>
      </SettingsProvider>,
    );
    pressStart(tree);
    act(() => { adapter.emitSample({ bpm: 70 }); });

    expect(hasText(tree, 'SIMULATED')).toBe(true);
    expect(hasText(tree, 'LIVE SENSOR')).toBe(false);
    expect(hasText(tree, 'N/A')).toBe(true); // RR not provided by mock
  });

  test('falls back to simulated only when no HR sensor is available at start', () => {
    mockBle.createHrAdapter.mockReturnValue(null);
    const tree = renderTree(<SettingsProvider><LiveSessionProvider><LiveScreen /></LiveSessionProvider></SettingsProvider>);
    pressStart(tree);
    expect(hasText(tree, 'SIMULATED')).toBe(true);
  });
});
