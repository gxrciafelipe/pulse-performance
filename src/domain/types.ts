/**
 * Core domain types for Pulse Performance.
 * Keep this file free of React imports and side effects.
 */

// ─── Sports ─────────────────────────────────────────────────────────────────

export type Sport =
  | 'football'
  | 'basketball'
  | 'tennis'
  | 'running'
  | 'walking'
  | 'cycling'
  | 'spinning'
  | 'strength'
  | 'volleyball'
  | 'free';

export const SPORTS: { value: Sport; label: string }[] = [
  { value: 'football', label: 'Football / Soccer' },
  { value: 'basketball', label: 'Basketball' },
  { value: 'tennis', label: 'Tennis' },
  { value: 'running', label: 'Running' },
  { value: 'walking', label: 'Walking' },
  { value: 'cycling', label: 'Cycling' },
  { value: 'spinning', label: 'Indoor Cycling / Spinning' },
  { value: 'strength', label: 'Strength Training' },
  { value: 'volleyball', label: 'Volleyball' },
  { value: 'free', label: 'Free Training' },
];

// ─── Signal quality ──────────────────────────────────────────────────────────

/**
 * Quality states from CLAUDE.local.md. 'consistent' means "apparently
 * consistent": no provisional heuristic fired. It is not a claim of accuracy.
 */
export type SignalQuality = 'consistent' | 'suspect' | 'unavailable' | 'unknown';

/**
 * Why a sample received its quality. Experimental heuristics, not clinical rules.
 * - malformed: packet could not be decoded
 * - zero_bpm: sensor reported 0 BPM (treated as unavailable, never as a real value)
 * - null_bpm: no BPM value for another reason
 * - stale: no fresh packet within the freshness timeout (gap marker)
 * - not_connected: sensor not connected (gap marker)
 * - no_contact: sensor reports contact supported but not detected (value kept, suspect)
 * - rr_repeated_4000: repeated ~4000 ms RR values (observed near signal loss)
 * - rr_bpm_mismatch: sustained mismatch between RR-derived HR and reported HR
 * - abrupt_change: BPM jumped more than the configured limit in a short time
 * - above_configured_limit: BPM above an optional, owner-configured limit
 * - no_cross_check: no RR and no contact support, nothing to cross-check against
 * - rr_anomaly: RR field present but irregular (flag without data, odd byte, zero RR)
 * - rr_irregular: consecutive RR intervals repeatedly jump by more than a configured
 *   fraction (experimental acquisition-noise heuristic; not a physiological finding)
 */
export type QualityReason =
  | 'malformed'
  | 'zero_bpm'
  | 'null_bpm'
  | 'stale'
  | 'not_connected'
  | 'no_contact'
  | 'rr_repeated_4000'
  | 'rr_bpm_mismatch'
  | 'abrupt_change'
  | 'above_configured_limit'
  | 'no_cross_check'
  | 'rr_anomaly'
  | 'rr_irregular';

/** Contact status per Bluetooth SIG Heart Rate Measurement flags bits 1–2. */
export type HrContactStatus = 'unsupported' | 'not_detected' | 'detected';

/** Origin of samples. Mock and BLE data must never silently mix. */
export type SampleSource = 'mock' | 'ble';

// ─── Sensor state ────────────────────────────────────────────────────────────

export type SensorState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'no_signal';

// ─── BLE ─────────────────────────────────────────────────────────────────────

export type BleAdapterState =
  | 'unknown'
  | 'resetting'
  | 'unsupported'
  | 'unauthorized'
  | 'powered_off'
  | 'powered_on';

export type BleConnectionState =
  | 'idle'
  | 'scanning'
  | 'connecting'
  | 'discovering_services'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'bluetooth_off'
  | 'unauthorized';

export interface BleDeviceInfo {
  id: string;
  name: string | null;
  rssi: number | null;
}

export interface BleServiceInfo {
  uuid: string;
  characteristics: BleCharacteristicInfo[];
}

export interface BleCharacteristicInfo {
  uuid: string;
  isReadable: boolean;
  isNotifiable: boolean;
  isWritable: boolean;
}

export interface ConnectedDeviceInfo {
  device: BleDeviceInfo;
  services: BleServiceInfo[];
  batteryPercent: number | null;
  hasHeartRate: boolean;
  hasProprietaryService: boolean;
}

// ─── Samples ─────────────────────────────────────────────────────────────────

export interface HrSample {
  /** Monotonic elapsed ms from adapter start */
  elapsedMs: number;
  /** UTC timestamp (ms since epoch) when the sample was received */
  timestampMs: number;
  /** BPM value; null means unavailable — never fabricate */
  bpm: number | null;
  quality: SignalQuality;
  /** Reasons behind the quality; empty when nothing notable */
  reasons: QualityReason[];
  /**
   * Measured RR intervals in ms from this packet.
   * null = the source does not provide RR; [] = source may provide RR but none in this sample.
   * Never derived from BPM.
   */
  rrMs: number[] | null;
  /** Contact status reported by the sensor; null when not applicable (mock, gap markers) */
  contact: HrContactStatus | null;
  source: SampleSource;
}

// ─── Session ─────────────────────────────────────────────────────────────────

export type SessionStatus = 'idle' | 'running' | 'ended';

/**
 * Period in which the app was not in the foreground, in session elapsed ms.
 * Informational only: no samples are synthesized for it.
 */
export interface SessionInterruption {
  fromElapsedMs: number;
  /** null while the interruption is still ongoing */
  toElapsedMs: number | null;
}

export interface Session {
  id: string;
  sport: Sport;
  source: SampleSource;
  /** UTC ms at start */
  startedAt: number;
  /** UTC ms at end, derived as startedAt + durationMs (monotonic) */
  endedAt: number | null;
  /** Monotonic duration in ms; null while running */
  durationMs: number | null;
  status: SessionStatus;
  /** Max HR snapshot used for zones; fixed at session start */
  maxHr: number;
  /**
   * Wall-clock (UTC) duration recorded at end, for comparison with the
   * monotonic durationMs; null while running or when not recorded.
   */
  wallClockDurationMs: number | null;
  /** Accepted samples, non-decreasing elapsedMs, single source */
  samples: HrSample[];
  interruptions: SessionInterruption[];
  /** Samples rejected because their source differs from the session source */
  rejectedSourceCount: number;
  /** Samples rejected because elapsedMs went backwards or was invalid */
  rejectedOrderCount: number;
}

// ─── Zones ───────────────────────────────────────────────────────────────────

/**
 * Zone labels per CLAUDE.md:
 * below 50% = 'below'
 * Z1 50–<60, Z2 60–<70, Z3 70–<80, Z4 80–<90, Z5 >=90
 */
export type ZoneLabel = 'below' | 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5';

export interface ZoneDistribution {
  /** Time in ms for each zone, keyed by label */
  timeMs: Record<ZoneLabel, number>;
  /** Sum of all zone times: consistent time with a usable BPM and valid max HR */
  totalEligibleMs: number;
}

// ─── Session statistics ───────────────────────────────────────────────────────

/**
 * Time-weighted coverage. Buckets partition the whole duration:
 * consistent + suspect + unavailable + unknown + noData = durationMs.
 */
export interface TimeCoverage {
  durationMs: number;
  ms: Record<CoverageBucket, number>;
  /** Fractions 0–1 of durationMs; all 0 when durationMs is 0 */
  fractions: Record<CoverageBucket, number>;
}

/** Quality buckets plus 'noData' (before first sample, beyond freshness, after last sample). */
export type CoverageBucket = SignalQuality | 'noData';

export interface SessionStats {
  durationMs: number;
  /** Time-weighted mean over consistent windows; unrounded; null if none */
  avgBpm: number | null;
  /** Highest consistent BPM; never clamped; null if none */
  maxBpm: number | null;
  /** maxBpm as percent of the session max HR; may exceed 100; null if unknown */
  maxPercentOfMaxHr: number | null;
  zones: ZoneDistribution;
  coverage: TimeCoverage;
}
