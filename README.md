# Pulse Performance

Android-first, local-first, multi-sport performance monitoring prototype. It starts with simulated data, then reads standard Bluetooth Low Energy (BLE) heart rate sensors.

> **Not a medical device.** This is a personal sports research prototype. Readings may be wrong, especially with known sensor limitations documented in `CLAUDE.md`. Do not use it for medical monitoring or diagnosis.

## Status

Milestone 01 complete: Expo skeleton with four tabs, dark theme, TypeScript strict, lint/typecheck/test CI all passing. See [`steps.md`](steps.md) for the full milestone roadmap.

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
