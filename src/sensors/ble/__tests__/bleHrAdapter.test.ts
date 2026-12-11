import { BleHrAdapter, type HrPacketSource } from '../bleHrAdapter';
import type { HrPacket } from '../connectionManager';
import type { Clock } from '../../clock';
import type { BleConnectionState, HrSample, SensorState } from '../../../domain/types';
import { HR_PACKETS, hex } from '../../../testing/hrPackets';

class FakeSource implements HrPacketSource {
  connectionState: BleConnectionState = 'connected';
  batteryPercent: number | null = 67;
  private stateLs = new Set<(s: BleConnectionState) => void>();
  private packetLs = new Set<(p: HrPacket) => void>();
  private batteryLs = new Set<(p: number) => void>();

  onStateChange(l: (s: BleConnectionState) => void) { this.stateLs.add(l); return () => { this.stateLs.delete(l); }; }
  onHrPacket(l: (p: HrPacket) => void) { this.packetLs.add(l); return () => { this.packetLs.delete(l); }; }
  onBatteryUpdate(l: (p: number) => void) { this.batteryLs.add(l); return () => { this.batteryLs.delete(l); }; }

  setState(s: BleConnectionState) { this.connectionState = s; this.stateLs.forEach(l => l(s)); }
  emitBattery(p: number) { this.batteryLs.forEach(l => l(p)); }
  get listenerCount() { return this.stateLs.size + this.packetLs.size + this.batteryLs.size; }

  send(packetHex: string, clock: FakeClock) {
    const p: HrPacket = {
      bytes: hex(packetHex),
      receivedAtUtcMs: clock.nowUtcMs(),
      receivedAtMonotonicMs: clock.monotonicMs(),
    };
    this.packetLs.forEach(l => l(p));
  }
}

class FakeClock implements Clock {
  mono = 1_000;
  utc = 1_700_000_000_000;
  readonly isMonotonic = true;
  nowUtcMs() { return this.utc; }
  monotonicMs() { return this.mono; }
  advance(ms: number) { this.mono += ms; this.utc += ms; jest.advanceTimersByTime(ms); }
}

describe('BleHrAdapter', () => {
  let source: FakeSource;
  let clock: FakeClock;
  let adapter: BleHrAdapter;
  let samples: HrSample[];
  let states: SensorState[];

  beforeEach(() => {
    jest.useFakeTimers();
    source = new FakeSource();
    clock = new FakeClock();
    adapter = new BleHrAdapter(source, { clock, staleTimeoutMs: 3000 });
    samples = [];
    states = [];
    adapter.onSample(s => samples.push(s));
    adapter.onStateChange(s => states.push(s));
  });

  afterEach(() => {
    adapter.stop();
    jest.useRealTimers();
  });

  test('source is ble and starts connected when the link is up', () => {
    adapter.start();
    expect(adapter.source).toBe('ble');
    expect(adapter.state).toBe('connected');
  });

  test('decodes a documented packet into a labeled sample', () => {
    adapter.start();
    clock.advance(500);
    source.send(HR_PACKETS.docExample75WithRr, clock);

    expect(samples).toHaveLength(1);
    expect(samples[0]).toEqual({
      elapsedMs: 500,
      timestampMs: clock.utc,
      bpm: 75,
      quality: 'consistent',
      reasons: [],
      rrMs: [800.78125],
      contact: 'detected',
      source: 'ble',
    });
    expect(adapter.capabilities.rrIntervals).toBe(true);
  });

  test('RR is N/A (null) until observed, then [] when a packet has none', () => {
    adapter.start();
    source.send(HR_PACKETS.uint8Minimal, clock);
    expect(adapter.capabilities.rrIntervals).toBe(false);
    expect(samples[0].rrMs).toBeNull();

    source.send(HR_PACKETS.docExample75WithRr, clock);
    source.send(HR_PACKETS.uint8Minimal, clock);
    expect(samples[1].rrMs).toEqual([800.78125]);
    expect(samples[2].rrMs).toEqual([]);
  });

  test('0 BPM packet yields null BPM and unavailable', () => {
    adapter.start();
    source.send(HR_PACKETS.docInvalidZero, clock);
    expect(samples[0].bpm).toBeNull();
    expect(samples[0].quality).toBe('unavailable');
    expect(samples[0].reasons).toContain('zero_bpm');
  });

  test('malformed packet yields null BPM and unavailable/malformed', () => {
    adapter.start();
    source.send(HR_PACKETS.truncatedUint16, clock);
    expect(samples[0]).toMatchObject({ bpm: null, quality: 'unavailable', reasons: ['malformed'] });
  });

  test('stale data emits exactly one gap marker and switches to no_signal', () => {
    adapter.start();
    source.send(HR_PACKETS.docExample75WithRr, clock);
    clock.advance(3000);

    expect(samples).toHaveLength(2);
    expect(samples[1]).toMatchObject({ bpm: null, quality: 'unavailable', reasons: ['stale'] });
    expect(adapter.state).toBe('no_signal');

    clock.advance(10_000);
    expect(samples).toHaveLength(2); // no repeated markers, no frozen values
  });

  test('stale marker is emitted even if no packet ever arrives', () => {
    adapter.start();
    clock.advance(3000);
    expect(samples).toHaveLength(1);
    expect(samples[0].reasons).toEqual(['stale']);
  });

  test('fresh packets keep the stale timer from firing', () => {
    adapter.start();
    for (let i = 0; i < 5; i++) {
      clock.advance(1000);
      source.send(HR_PACKETS.docExample75WithRr, clock);
    }
    expect(samples.every(s => s.bpm === 75)).toBe(true);
    expect(adapter.state).toBe('connected');
  });

  test('a packet after staleness returns to connected', () => {
    adapter.start();
    clock.advance(3000);
    expect(adapter.state).toBe('no_signal');
    source.send(HR_PACKETS.docExample75WithRr, clock);
    expect(adapter.state).toBe('connected');
    expect(samples[samples.length - 1].bpm).toBe(75);
  });

  test('disconnect emits one unknown gap marker and never falls back to fake values', () => {
    adapter.start();
    source.send(HR_PACKETS.docExample75WithRr, clock);
    source.setState('reconnecting');

    expect(adapter.state).toBe('reconnecting');
    const last = samples[samples.length - 1];
    expect(last).toMatchObject({ bpm: null, quality: 'unknown', reasons: ['not_connected'], source: 'ble' });

    source.setState('disconnected');
    expect(adapter.state).toBe('disconnected');
    clock.advance(30_000);
    expect(samples.filter(s => s.bpm === null)).toHaveLength(1);
    expect(samples.every(s => s.source === 'ble')).toBe(true);
  });

  test('reconnection resumes live samples', () => {
    adapter.start();
    source.setState('reconnecting');
    source.setState('connected');
    expect(adapter.state).toBe('connected');
    source.send(HR_PACKETS.docExample75WithRr, clock);
    expect(samples[samples.length - 1].bpm).toBe(75);
  });

  test('no abrupt_change comparison across a reconnect gap', () => {
    adapter.start();
    source.send('00 50', clock); // 80
    source.setState('reconnecting');
    source.setState('connected');
    clock.advance(500);
    source.send('00 A0', clock); // 160
    expect(samples[samples.length - 1].quality).toBe('consistent');
  });

  test('abrupt change within a connection is suspect but still emitted', () => {
    adapter.start();
    source.send('00 50', clock); // 80
    clock.advance(1000);
    source.send('00 A0', clock); // 160
    const last = samples[samples.length - 1];
    expect(last.bpm).toBe(160);
    expect(last.quality).toBe('suspect');
    expect(last.reasons).toContain('abrupt_change');
  });

  test('repeated 4000 ms RR is marked suspect', () => {
    adapter.start();
    source.send(HR_PACKETS.rr4000Twice, clock);
    expect(samples[0].quality).toBe('suspect');
    expect(samples[0].reasons).toContain('rr_repeated_4000');
  });

  test('battery updates are forwarded', () => {
    const battery: number[] = [];
    adapter.onBattery(p => battery.push(p));
    adapter.start();
    source.emitBattery(60);
    expect(battery).toEqual([60]);
    expect(adapter.batteryPercent).toBe(60);
  });

  test('stop unsubscribes from the source and clears the stale timer', () => {
    adapter.start();
    expect(source.listenerCount).toBe(3);
    adapter.stop();
    expect(source.listenerCount).toBe(0);
    expect(adapter.state).toBe('idle');
    const before = samples.length;
    clock.advance(10_000);
    expect(samples).toHaveLength(before);
  });

  test('starting while not connected reports disconnected', () => {
    source.connectionState = 'disconnected';
    adapter.start();
    expect(adapter.state).toBe('disconnected');
    expect(samples).toHaveLength(0);
  });
});
