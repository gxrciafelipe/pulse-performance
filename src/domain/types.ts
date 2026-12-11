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
  | 'rr_anomaly';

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

export interface Session {
  id: string;
  sport: Sport;
  source: SampleSource;
  startedAt: number; // UTC ms
  endedAt: number | null;
  durationMs: number | null;
  status: SessionStatus;
  samples: HrSample[];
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
  /** Total eligible time in ms (excludes unknown-quality gaps) */
  totalEligibleMs: number;
}

// ─── Session statistics ───────────────────────────────────────────────────────

export interface SessionStats {
  avgBpm: number | null;
  maxBpm: number | null;
  durationMs: number;
  zones: ZoneDistribution;
  /** Fraction of samples with apparently consistent quality (0–1), by sample count */
  consistentCoverage: number;
}
