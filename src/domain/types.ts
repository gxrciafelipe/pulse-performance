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

/** Quality states from CLAUDE.local.md */
export type SignalQuality = 'good' | 'suspect' | 'unavailable' | 'unknown';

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
  /** Monotonic elapsed ms from session start */
  elapsedMs: number;
  /** UTC timestamp (ms since epoch) */
  timestampMs: number;
  /** BPM value; null means unavailable — never fabricate */
  bpm: number | null;
  quality: SignalQuality;
  /** 'mock' | 'ble' | future sources */
  source: 'mock' | 'ble';
}

// ─── Session ─────────────────────────────────────────────────────────────────

export type SessionStatus = 'idle' | 'running' | 'ended';

export interface Session {
  id: string;
  sport: Sport;
  source: 'mock' | 'ble';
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
  /** Fraction of samples with good quality (0–1) */
  goodCoverage: number;
}
