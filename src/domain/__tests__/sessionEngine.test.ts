import {
  clockDiscrepancyMs,
  SessionEngine,
  type SessionSink,
  type SessionStartParams,
} from '../sessionEngine';
import type { Session } from '../types';
import { sample } from '../../testing/fixtures';

const START: SessionStartParams = {
  sport: 'tennis',
  source: 'mock',
  maxHr: 180,
  startUtcMs: 1_700_000_000_000,
  startMonoMs: 5_000,
};

describe('SessionEngine lifecycle', () => {
  test('start fixes sport, source and max HR snapshot', () => {
    const engine = new SessionEngine();
    const s = engine.start(START);
    expect(engine.isRunning).toBe(true);
    expect(s).toMatchObject({
      sport: 'tennis', source: 'mock', maxHr: 180, status: 'running',
      startedAt: START.startUtcMs, endedAt: null, durationMs: null, samples: [],
    });
  });

  test('starting twice throws instead of silently replacing a session', () => {
    const engine = new SessionEngine();
    engine.start(START);
    expect(() => engine.start(START)).toThrow();
  });

  test('duration comes from the monotonic clock; endedAt is derived UTC', () => {
    const engine = new SessionEngine();
    engine.start(START);
    expect(engine.elapsedMs(START.startMonoMs + 1234)).toBe(1234);
    const ended = engine.end(START.startMonoMs + 90_500)!;
    expect(ended.status).toBe('ended');
    expect(ended.durationMs).toBe(90_500);
    expect(ended.endedAt).toBe(START.startUtcMs + 90_500);
    expect(engine.isRunning).toBe(false);
    expect(engine.session).toBeNull();
  });

  test('wall-clock duration is recorded next to the monotonic one', () => {
    const engine = new SessionEngine();
    engine.start(START);
    const ended = engine.end(START.startMonoMs + 60_000, START.startUtcMs + 61_000)!;
    expect(ended.durationMs).toBe(60_000);
    expect(ended.wallClockDurationMs).toBe(61_000);
    expect(clockDiscrepancyMs(ended)).toBeNull(); // within 5 s tolerance
  });

  test('a suspended monotonic clock is detected as a discrepancy, never hidden', () => {
    const engine = new SessionEngine();
    engine.start(START);
    // Monotonic advanced 60 s while the wall clock advanced 180 s.
    const ended = engine.end(START.startMonoMs + 60_000, START.startUtcMs + 180_000)!;
    expect(ended.durationMs).toBe(60_000);
    expect(clockDiscrepancyMs(ended)).toBe(120_000);
  });

  test('no discrepancy is reported for a running session or without end UTC', () => {
    const engine = new SessionEngine();
    const running = engine.start(START);
    expect(clockDiscrepancyMs(running)).toBeNull();
    const ended = engine.end(START.startMonoMs + 1000)!;
    expect(ended.wallClockDurationMs).toBeNull();
    expect(clockDiscrepancyMs(ended)).toBeNull();
  });

  test('session ids are unique even for the same start time', () => {
    const engine = new SessionEngine();
    const a = engine.start(START).id;
    engine.end(START.startMonoMs + 1);
    const b = engine.start(START).id;
    expect(a).not.toBe(b);
  });

  test('monotonic clock going backwards never yields negative elapsed time', () => {
    const engine = new SessionEngine();
    engine.start(START);
    expect(engine.elapsedMs(START.startMonoMs - 100)).toBe(0);
  });

  test('end without a running session is a no-op (double end)', () => {
    const sink: SessionSink = { onSessionEnded: jest.fn() };
    const engine = new SessionEngine(sink);
    expect(engine.end(1000)).toBeNull();
    engine.start(START);
    engine.end(START.startMonoMs + 1000);
    expect(engine.end(START.startMonoMs + 2000)).toBeNull();
    expect(sink.onSessionEnded).toHaveBeenCalledTimes(1);
  });

  test('ended session is handed to the persistence sink', () => {
    const ended: Session[] = [];
    const engine = new SessionEngine({ onSessionEnded: s => ended.push(s) });
    engine.start(START);
    engine.addSample(sample(0, 100, 'consistent'));
    engine.end(START.startMonoMs + 1000);
    expect(ended).toHaveLength(1);
    expect(ended[0].samples).toHaveLength(1);
  });

  test('a new session can start after ending; previous session is unchanged', () => {
    const engine = new SessionEngine();
    engine.start(START);
    engine.addSample(sample(0, 100, 'consistent'));
    const first = engine.end(START.startMonoMs + 1000)!;
    engine.start({ ...START, maxHr: 150, startMonoMs: 100_000 });
    expect(engine.session!.maxHr).toBe(150);
    expect(engine.session!.samples).toHaveLength(0);
    expect(first.maxHr).toBe(180);
    expect(first.samples).toHaveLength(1);
  });
});

describe('SessionEngine samples', () => {
  test('accepts samples of the session source, never truncated', () => {
    const engine = new SessionEngine();
    engine.start(START);
    for (let i = 0; i < 4000; i++) {
      expect(engine.addSample(sample(i * 1000, 100, 'consistent'))).toBe('accepted');
    }
    expect(engine.session!.samples).toHaveLength(4000);
  });

  test('BLE sample in a mock session is rejected and counted', () => {
    const engine = new SessionEngine();
    engine.start(START);
    expect(engine.addSample(sample(0, 100, 'consistent', { source: 'ble' }))).toBe('rejected_source');
    expect(engine.session!.samples).toHaveLength(0);
    expect(engine.session!.rejectedSourceCount).toBe(1);
  });

  test('mock sample in a BLE session is rejected and counted', () => {
    const engine = new SessionEngine();
    engine.start({ ...START, source: 'ble' });
    expect(engine.addSample(sample(0, 100, 'consistent', { source: 'mock' }))).toBe('rejected_source');
    expect(engine.session!.rejectedSourceCount).toBe(1);
  });

  test('backwards or invalid elapsedMs is rejected and counted; equal is accepted', () => {
    const engine = new SessionEngine();
    engine.start(START);
    engine.addSample(sample(1000, 100, 'consistent'));
    expect(engine.addSample(sample(500, 100, 'consistent'))).toBe('rejected_order');
    expect(engine.addSample(sample(NaN, 100, 'consistent'))).toBe('rejected_order');
    expect(engine.addSample(sample(1000, 101, 'consistent'))).toBe('accepted');
    expect(engine.session!.rejectedOrderCount).toBe(2);
    expect(engine.session!.samples).toHaveLength(2);
  });

  test('samples are ignored when no session is running', () => {
    const engine = new SessionEngine();
    expect(engine.addSample(sample(0, 100, 'consistent'))).toBe('not_running');
  });

  test('previous snapshots are not mutated by later samples', () => {
    const engine = new SessionEngine();
    engine.start(START);
    engine.addSample(sample(0, 100, 'consistent'));
    const snapshot = engine.session!;
    engine.addSample(sample(1000, 100, 'consistent'));
    expect(snapshot.samples).toHaveLength(1);
  });
});

describe('SessionEngine interruptions', () => {
  test('background period is recorded in elapsed time; no samples are added', () => {
    const engine = new SessionEngine();
    engine.start(START);
    engine.beginInterruption(START.startMonoMs + 10_000);
    engine.beginInterruption(START.startMonoMs + 12_000); // repeated: ignored
    engine.endInterruption(START.startMonoMs + 40_000);
    const s = engine.session!;
    expect(s.interruptions).toEqual([{ fromElapsedMs: 10_000, toElapsedMs: 40_000 }]);
    expect(s.samples).toHaveLength(0);
  });

  test('ending during an interruption closes it at session end', () => {
    const engine = new SessionEngine();
    engine.start(START);
    engine.beginInterruption(START.startMonoMs + 5_000);
    const ended = engine.end(START.startMonoMs + 8_000)!;
    expect(ended.interruptions).toEqual([{ fromElapsedMs: 5_000, toElapsedMs: 8_000 }]);
  });

  test('interruption calls without a session are ignored', () => {
    const engine = new SessionEngine();
    engine.beginInterruption(1);
    engine.endInterruption(2);
    expect(engine.session).toBeNull();
  });
});
