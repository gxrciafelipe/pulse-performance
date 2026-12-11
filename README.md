# Pulse Performance

Android-first, local-first, multi-sport performance monitoring prototype. It starts with simulated data, then reads standard Bluetooth Low Energy (BLE) heart rate sensors.

> **Not a medical device.** This is a personal sports research prototype. Readings may be wrong, especially with known sensor limitations documented in `CLAUDE.md`. Do not use it for medical monitoring or diagnosis.

## Status

Milestones 00–04 complete (skeleton, mock dashboard, BLE discovery/connection, heart rate decoding and signal quality). Milestone 05 (session engine and heart rate zones) in progress. See [`steps.md`](steps.md) for the full milestone roadmap.

## Scope (MVP)

- Live, Analysis, History and Settings tabs
- Sport selection before a session
- Simulated and real BLE heart rate (Bluetooth SIG Heart Rate Service)
- Configurable max HR and zones, average/max HR, estimated signal quality
- Local session history (SQLite) and CSV export

Out of MVP scope: GPS, HRV, proprietary sensor metrics, Garmin import, background recording, accounts, cloud.

## Prototype limitations

- Android only; tested on physical devices owned by the developer.
- BLE requires a development build; Expo Go cannot run it.
- Signal quality heuristics are experimental, not clinical.
- No data leaves the phone unless the user exports it.

### Heart rate decoding and quality (Milestone 04)

- Heart Rate Measurement (0x2A37) is decoded per the Bluetooth SIG layout (`src/sensors/ble/heartRateMeasurement.ts`). RR intervals are shown only when the sensor sends them; they are never derived from BPM.
- 0 BPM is treated as unavailable, never as a real value. High BPM alone is not marked as an error, and the displayed value is never clamped.
- Quality labels (`Apparently consistent`, `Suspect`, `Unavailable`, `Unknown`) come from provisional, configurable heuristics in `src/domain/signalQuality.ts`: repeated ~4000 ms RR, sustained mismatch between RR-derived HR and reported HR, abrupt changes, stale data and malformed packets. Thresholds are starting guesses; they will produce false positives and misses.
- A sensor reporting "contact detected" does not prove skin contact. Some straps keep that flag set off-body.
- If the sensor stops sending or disconnects, the gauge shows a dash. A BLE session never falls back to simulated data, and a simulated session is always labeled SIMULATED.

### Sessions and zones (Milestone 05)

- A session has a fixed sport, source (simulated or live sensor) and max HR, captured at start. Changing max HR in Settings applies to the next session.
- Max HR is entered manually (whole number, 100–220). 195 is a demo default, not a measured value.
- Zones are percentages of max HR: below 50%, Z1 50–<60, Z2 60–<70, Z3 70–<80, Z4 80–<90, Z5 ≥90. Readings above max HR stay in Z5 and are shown as observed (e.g. 104% of max).
- Average, max, time in zones and coverage are time-weighted. A reading represents the signal for at most 3 s; longer gaps count as "no data" and nothing is interpolated. Suspect readings are kept but excluded from average, max and zones. Details: [`docs/decisions/session-math.md`](docs/decisions/session-math.md).
- Experimental `rr_irregular` rule: readings are marked suspect when consecutive RR intervals repeatedly jump by more than 20%. This flags likely acquisition noise; it is not a physiological or medical finding.
- Sessions are kept in memory only. If the app process is killed, the running session is lost; local storage arrives in Milestone 06. Background recording is not supported.

## Development environment

| Tool | Version |
|---|---|
| Node.js | 24.11.0 |
| npm | 11.6.1 |
| Expo SDK | 58.1.2 |
| React Native | 0.88.2 |
| TypeScript | 6.x |

## Run commands

```bash
# Start dev server (Expo Go — UI/visual only; BLE requires a dev build from Milestone 03)
npm start

# Lint
npm run lint

# Type check
npm run typecheck

# Tests
npm test
```

For native Android build (Milestone 03+, requires Android Studio and SDK):
```bash
npm run android
```

## Development process

Work happens one milestone at a time with Claude Code. Project instructions live in `CLAUDE.md`; shared Claude Code permissions, subagents and the `/milestone` workflow live in `.claude/`. Every milestone goes through plan → approval → implement → test → review → privacy check → owner approval → PR → CI → merge.

## Privacy

Never commit secrets, signing keys, real sensor logs, health data, device identifiers or precise GPS data.
