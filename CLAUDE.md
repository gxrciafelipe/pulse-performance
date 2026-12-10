# Pulse Performance — project instructions

## Mission
Build an Android-first, local-first, multi-sport mobile application for personal sports performance monitoring. Start with a working prototype using simulated data, then integrate real Bluetooth Low Energy (BLE) sensors. Keep the app independent of any single hardware vendor. This is a sports research prototype, not a medical device.

## Working agreement
- Read `steps.md` at the beginning of each session. Implement only the current approved milestone; do not build the entire roadmap at once.
- Inspect the repository and git status before edits. Explain the plan, files affected and acceptance criteria in Portuguese; code, identifiers, commit messages and technical documentation in English. UI initially in English, with strings centralized for future pt-BR localization.
- Prefer small, testable changes. Ask before major architecture changes, installing unrelated dependencies, modifying native configuration unexpectedly, or spending money. Never claim hardware tests passed without the owner's confirmation.
- At each milestone run relevant tests, lint and type checks; report actual results and blockers. Update `steps.md` with completed items and evidence. Stop for owner review before advancing or committing/pushing. Never force-push, rewrite history, or commit secrets or personal sensor logs.
- Use official documentation for current dependency compatibility. Do not invent APIs or pin guessed versions. Commit the package lockfile. Use npm consistently.

## Product scope
Four main tabs: Live, Analysis, History, Settings. Sport selection before starting a session: football/soccer, basketball, tennis, running, walking, cycling, indoor cycling/spinning, strength training, volleyball, free training. Allow sport-specific cards only when the required source is available.

MVP: simulated and real BLE HR, device selection, connect/disconnect/reconnect, battery when available, BPM trend, configurable max HR and zones, session timer, average/max HR, estimated signal quality, local session history, CSV export. Android phone GPS is a later milestone, not required for the first BLE prototype. RR/HRV, proprietary movement metrics, Garmin imports, offline sensor recording and multiple simultaneous athletes are separate milestones. No accounts, cloud, subscriptions or backend in MVP.

## Proposed stack (verify compatibility during setup)
- React Native + TypeScript (strict) + Expo; Expo Router for navigation.
- `react-native-ble-plx` for BLE, `expo-dev-client` for native development build. Expo Go does NOT support this native BLE library. Test on a physical Android phone. Prefer local Android Studio/SDK/JDK build on Windows; EAS is optional, not assumed free/unlimited.
- `expo-sqlite` for local persistence; `expo-location` for optional GPS later; compatible SVG/chart library (prefer react-native-svg for simple custom chart/gauge).
- Python 3 with Bleak and standard library/optional pandas for separate offline research tooling, not required on mobile.
- Jest/jest-expo and React Native Testing Library (verify supported versions), ESLint, TypeScript, GitHub Actions for reproducible checks. No backend unless a future requirement justifies it.

## Design
Dark, athletic, clean; background #090E16, cards #111925, mint accent #42E8B4, HR coral #FF5468, secondary text #94A3B8. Large BPM gauge, status and battery, average/max/time/RR cards, trend chart, prominent start/end button. Analysis shows zone distribution and summary; History shows saved sessions and export; Settings shows devices, sport and max HR. Use accessible contrast, scalable text, labeled controls and non-color-only quality indicators. Simulated mode clearly labeled everywhere; unavailable metrics show N/A rather than fabricated numbers. No fake ECG waveform: trend is BPM over time.

## Architecture
Keep screens independent of sensor transport and calculations. Suggested layout (adapt to generated Expo template):
```
app/                  # routes and navigation only
src/components/       # reusable UI and theme
src/features/         # live, analysis, history, settings, sports
src/domain/           # types, zones, session math, quality rules
src/sensors/          # contracts, mock, generic BLE HR, HRB1 adapter
src/storage/          # SQLite migrations/repositories
src/location/         # optional GPS adapter
src/testing/          # synthetic fixtures
research/             # Python scripts, sanitized protocol notes
docs/                # decisions, test evidence, protocol docs (no private logs)
```
Use one connection manager with explicit lifecycle and cleanup. Sensor adapters advertise capabilities (HR, RR, battery, movementRaw, GPS, offline sync); never assume all sensors support all features. One active HR source per session initially. Record source and provenance on samples; mock and live sessions cannot silently mix. Separate raw acquisition, parsing, quality assessment, aggregation, persistence and UI. Use monotonic elapsed time for live duration and UTC timestamps for stored events; keep timestamp units explicit. Handle Android foreground lifecycle, permission denial, Bluetooth disabled, reconnect and stale data. Background recording is not promised until a separate validated implementation.

## Hardware evidence and protocol
### Standard BLE
Device: Beyond Pulse HRB1. Observed Generic Access 1800, Generic Attribute 1801, Battery 180F/2A19 (read/notify), Device Information 180A, Heart Rate 180D/2A37 (notify), Body Sensor Location 2A38. Full Bluetooth base UUID is `0000xxxx-0000-1000-8000-00805f9b34fb`. Device IDs vary; never hardcode the owner's MAC or serial. Battery reported 67% during a test, not a constant.

Decode Heart Rate Measurement according to Bluetooth SIG: first byte flags; bit 0 determines uint8 vs little-endian uint16 BPM; bits 1/2 are contact status/support; bit 3 indicates uint16 energy expended; bit 4 indicates RR fields, each uint16 little-endian in 1/1024 s. Parse all complete RR pairs after optional fields; reject truncated mandatory fields, flag malformed packets, tolerate observed flag set with no RR bytes as missing RR and log anomaly. Convert RR to ms with `raw * 1000 / 1024`. Do not derive measured RR from BPM. `16-4B-34-03` = 75 BPM and 800.78125 ms. `16-00` means invalid/unavailable HR for this prototype. `16-4B-F9-02-E7-02` contains two RR values. Use raw bytes not localized nRF Connect summaries.

### Observed reliability limitations
Tests showed 0 BPM while BLE stayed connected; repeated 4000 ms RR around signal loss; HR above 200 while sensor was removed (owner reported); contact flag stayed 0x16 even off-body. In another test at 21:27:19 the owner put the strap back on and reported BPM declined toward 60. These suggest acquisition artifacts and/or firmware behavior, not proof of a hardware cause. Wet electrodes improved readings in one test, but causality was not isolated. Do not diagnose medical conditions or claim accuracy. Compare with an independent reference (Garmin wrist HR/manual pulse) before trusting metrics.

Quality states: unavailable, suspect, apparently consistent, unknown. Track freshness, parse validity, contact support/status, RR anomalies and sustained mismatch between recent RR-derived HR and reported HR. Thresholds are configurable experimental heuristics, not clinical limits. A high BPM alone is not proof of error; do not silently discard it. Preserve raw observations privately; mark suspect values and exclude from default trusted summaries with coverage shown; no interpolation across gaps. Show missing data as dash, not zero. HRV only from validated contiguous RR segments, later; no medical claims. Do not equate BLE connection with skin contact.

### Proprietary Beyond Pulse service (experimental, passive only)
Base `99dbXXXX-ac2d-11e3-a5e2-0800200c9a66`, service XXXX=3000.
| Characteristic | Observed properties | Device description |
|---|---|---|
| 3001 | R/W | Time Date |
| 3002 | R/W | Set Up (Test Data) |
| 3003 | R/W | Mode (Test Mode) |
| 3005 | Notify | File download |
| 3006 | R/Notify | Sensor data |
| 3010 | R/Notify | Recording state |
| 3011 | W | Data recording |
| 3012 | W | Start download |

3006 emits 9-byte packets, sometimes only during movement. Candidate grouping (zero-based): b0 unknown; b1–2 and b3–4 little-endian accumulating fields; b5–6 candidate movement intensity; b7 and b8 unknown. Example `DE-B6-00-3E-00-1A-04-0C-53` -> 222,182,62,1050,12,83. These are hypotheses, not validated steps, speed, distance or acceleration units. A prior test suggested +41 in a possible 40-step period, but exact movement timing was not confirmed. No verified GPS coordinates or integrated GPS. Offline recording/download implied by names only. Never write proprietary characteristics, reset controls, flash firmware or issue recording commands without a separately approved, documented experiment. Standard notification subscription via CCCD is allowed. Capture timestamped raw packets in research mode with explicit user consent; store locally, never commit real logs.

### Garmin and other devices
Garmin is an independent reference first. If it is a Forerunner 45, official manual documents ANT+ HR broadcasting, not guaranteed BLE HR broadcasting. Verify exact model and capabilities; do not assume Android can receive ANT+ or access Garmin live GPS. Later import user-exported FIT/GPX files locally after validating format; no Garmin cloud scraping or credentials. Standard BLE HR sensors (e.g. optical armbands) use generic adapter; Polar SDK integration optional. Phone GPS separate capability; outdoor only initially, no fabricated indoor heatmaps. Movement/position metrics require verified sources and accuracy tests.

## Data model and session semantics
Suggested entities: settings (maxHR, zone thresholds, units); devices (local ID, label, capabilities); sessions (id, sport, source, startedAt, endedAt, duration, status); hr_samples (sessionId, timestamp, elapsedMs, bpm nullable, quality, reason, source); rr_samples (sampleId, index, rrMs, quality); optional later gps_samples and raw_sensor_samples. Use migrations, parameterized queries, batch writes, foreign keys and indexes. Define start/stop/pause behavior before adding pause; MVP start/end only. Session statistics: time-weighted zones using elapsed intervals capped at freshness timeout; average methodology documented; max from eligible samples; unknown duration separate, not allocated to a zone. Handle empty sessions and app interruption. CSV includes timestamps, units, source and quality; escape cells; no real logs in git. Allow local deletion and export via Android share sheet. Do not request location before GPS feature or permissions unrelated to current task.

## Quality gates and git
Each milestone: `npm run lint`, `npm run typecheck`, `npm test` (configure scripts during bootstrap); native smoke test where relevant. Test parsing, missing RR, multiple RR, 16-bit HR, energy, contact, zero, malformed, stale, disconnect, zones boundaries, storage and export. Use mocks in CI; hardware verification stays manual. Report test commands and actual results. Use conventional commits (`docs:`, `chore:`, `feat:`, `fix:`, `test:`). Stage explicit files; review diff; commit/push only with approval. Keep main stable; milestone branches recommended after initial docs. No force push. Keep README and steps current.

## References
- Claude Code: https://code.claude.com/docs/en/memory
- Expo BLE: https://expo.dev/blog/how-to-build-a-bluetooth-low-energy-powered-expo-app
- BLE library: https://github.com/dotintent/react-native-ble-plx
- Expo development builds: https://docs.expo.dev/develop/development-builds/introduction/
- SQLite: https://docs.expo.dev/versions/latest/sdk/sqlite/
- Bluetooth specifications: https://www.bluetooth.com/specifications/specs/heart-rate-service-1-0/
- Garmin Forerunner 45 HR broadcast: https://www8.garmin.com/manuals/webhelp/forerunner45/EN-GB/GUID-D8D363C2-0690-48D4-95E2-A3557E7D53C2.html
