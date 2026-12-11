/**
 * Sensor adapter contracts.
 * Screens depend only on this interface, never on a concrete adapter.
 */

import type { HrSample, SampleSource, SensorState } from '../domain/types';

export interface SensorCapabilities {
  heartRate: boolean;
  battery: boolean;
  rrIntervals: boolean;
}

export type SensorStateListener = (state: SensorState) => void;
export type HrSampleListener = (sample: HrSample) => void;
export type BatteryListener = (percent: number) => void;

export interface SensorAdapter {
  readonly id: string;
  readonly displayName: string;
  readonly source: SampleSource;
  readonly capabilities: SensorCapabilities;

  /** Current connection/signal state */
  readonly state: SensorState;

  /** Battery level 0–100, or null if not available */
  readonly batteryPercent: number | null;

  /** Start emitting samples */
  start(): void;

  /** Stop emitting samples and clean up */
  stop(): void;

  onStateChange(listener: SensorStateListener): () => void;
  onSample(listener: HrSampleListener): () => void;
  onBattery(listener: BatteryListener): () => void;
}
