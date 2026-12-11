import { MockSensorAdapter } from '../mock';

describe('MockSensorAdapter', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('initial state is idle', () => {
    const adapter = new MockSensorAdapter();
    expect(adapter.state).toBe('idle');
  });

  test('source is mock', () => {
    const adapter = new MockSensorAdapter();
    expect(adapter.source).toBe('mock');
  });

  test('start transitions through connecting then connected', () => {
    const adapter = new MockSensorAdapter();
    const states: string[] = [];
    adapter.onStateChange(s => states.push(s));

    adapter.start();
    expect(states).toContain('connecting');

    jest.advanceTimersByTime(600);
    expect(states).toContain('connected');

    adapter.stop();
  });

  test('stop returns to idle', () => {
    const adapter = new MockSensorAdapter();
    adapter.start();
    jest.advanceTimersByTime(600);

    adapter.stop();
    expect(adapter.state).toBe('idle');
  });

  test('emits samples with correct source', () => {
    const adapter = new MockSensorAdapter();
    const samples: import('../../domain/types').HrSample[] = [];
    adapter.onSample(s => samples.push(s));

    adapter.start();
    jest.advanceTimersByTime(3000); // 2 samples after connect

    expect(samples.length).toBeGreaterThan(0);
    samples.forEach(s => {
      expect(s.source).toBe('mock');
    });

    adapter.stop();
  });

  test('no_signal phase emits null bpm and unavailable quality', () => {
    const adapter = new MockSensorAdapter();
    const samples: import('../../domain/types').HrSample[] = [];
    adapter.onSample(s => samples.push(s));

    adapter.start();
    // Advance to no_signal phase (60s elapsed)
    jest.advanceTimersByTime(62000);

    const noSignalSamples = samples.filter(s => s.quality === 'unavailable');
    expect(noSignalSamples.length).toBeGreaterThan(0);
    noSignalSamples.forEach(s => {
      expect(s.bpm).toBeNull();
    });

    adapter.stop();
  });

  test('onStateChange unsubscribe stops callbacks', () => {
    const adapter = new MockSensorAdapter();
    const states: string[] = [];
    const unsub = adapter.onStateChange(s => states.push(s));

    unsub();
    adapter.start();
    jest.advanceTimersByTime(600);

    expect(states).toHaveLength(0);
    adapter.stop();
  });

  test('long sessions never emit 0 or negative BPM (1 h)', () => {
    const adapter = new MockSensorAdapter();
    const bpms: number[] = [];
    adapter.onSample(s => { if (s.bpm !== null) bpms.push(s.bpm); });
    adapter.start();
    jest.advanceTimersByTime(3_600_000);
    adapter.stop();
    expect(bpms.length).toBeGreaterThan(3000);
    expect(Math.min(...bpms)).toBeGreaterThan(0);
    expect(Math.min(...bpms.slice(-600))).toBeGreaterThanOrEqual(75); // plateau ~80 ±5
  });

  test('elapsed time follows the injected monotonic clock', () => {
    let mono = 50_000;
    const adapter = new MockSensorAdapter({
      clock: { monotonicMs: () => mono, nowUtcMs: () => 1_700_000_000_000 + mono, isMonotonic: true },
    });
    const samples: import('../../domain/types').HrSample[] = [];
    adapter.onSample(s => samples.push(s));
    adapter.start();
    mono += 500;
    jest.advanceTimersByTime(500);
    expect(samples[0].elapsedMs).toBe(500);
    expect(samples[0].timestampMs).toBe(1_700_000_050_500);
    adapter.stop();
  });

  test('battery percent is non-null', () => {
    const adapter = new MockSensorAdapter();
    expect(adapter.batteryPercent).not.toBeNull();
  });

  test('calling start twice does not create double intervals', () => {
    const adapter = new MockSensorAdapter();
    const samples: unknown[] = [];
    adapter.onSample(s => samples.push(s));

    adapter.start();
    adapter.start(); // second call should be a no-op
    jest.advanceTimersByTime(3000);

    // Should not have double the samples
    expect(samples.length).toBeLessThan(10);
    adapter.stop();
  });
});
