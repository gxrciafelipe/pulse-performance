# Milestone 04 — Heart rate decoding: manual test evidence

Status: **owner test completed (2026-12-11)**. Observations below are as reported by the owner, summarized and sanitized.

> Safety: this is a sports research prototype, not a medical device. Stop exercising if you feel any symptom. Do not use the app for medical monitoring.

## Privacy rules for this file
- Record phone model and Android version only. No MAC addresses, serial numbers or device IDs.
- Do not paste raw packet logs here. Keep raw nRF Connect or app logs on your own computer.
- Times may be written as "T+mm:ss" from session start instead of wall-clock times.

## Setup
| Item | Value |
|---|---|
| Phone model / Android version | Not reported |
| App build | Development build from `feat/04-hr-parsing` |
| HR sensor | Chest strap (standard BLE Heart Rate service); second-hand unit of unknown history, one electrode slightly creased from long storage |
| Reference | Garmin wrist HR |
| Electrodes moistened | Yes |
| nRF Connect disconnected from the strap | Yes (during app tests) |

## Protocol and observations

### 1. Connect and start
- LIVE SENSOR label shown, BPM appeared: confirmed by owner.

### 2–3. Sitting and walking
Large deviation between the strap and the reference:

| Moment | Strap BPM (app) | Reference BPM (Garmin) |
|---|---|---|
| Sitting, T+0:30 | 144 | 78 |
| After walking | 190 | 88 |

Cross-check with nRF Connect (app closed, ~86 s sitting, analysed locally, raw log not stored in the repo):
- The strap itself reported ~100–110 BPM while the reference read 75–85. The app decodes the same values nRF Connect shows; the deviation originates in the strap's measurement, not in decoding.
- RR intervals varied widely beat to beat at rest (roughly 380–1060 ms; mean ≈ 633 ms ≈ 95 bpm), disagreeing with the strap's own BPM field.
- Some packets set the RR flag with no RR bytes (handled as missing RR plus anomaly).
- The contact flag reports "detected" at all times, including off-body, so it is not usable on this unit.

Interpretation (hypothesis, not a diagnosis): noisy acquisition — missed and false beat detections — consistent with poor electrode contact or a damaged electrode. Hardware cause not isolated.

**Known app limitation:** with this pattern the quality heuristics would still show "Apparently consistent" (RR-vs-BPM gap ≈ 12 bpm is below the max(15 bpm, 15%) threshold; beat-to-beat RR variability is not assessed). A sensor that is consistently wrong cannot be detected without an external reference. Proposed follow-up (M05 or later): an RR successive-difference heuristic.

### 4. Strap removed, still connected (1 min)
- Owner confirmed the expected removal behaviour was observed.

### 5. Strap put back on (2 min)
- Returned to "Apparently consistent" after about 10 s.

### 6. Phone Bluetooth off for 10 s, then on
- First run: dash shown, state changed to Reconnecting, then ended in Disconnected; no simulated value appeared. Cause: reconnect attempts were spent while the radio was off.
- Fixed in `connectionManager.ts` (pause while Bluetooth is off, resume with a full budget when it powers on). Second run on a rebuilt app: **reconnected automatically**, confirmed by owner.

### 7. Session without a sensor
- SIMULATED label shown, RR shows N/A: confirmed by owner.

## Things to verify on device (not provable in CI)
- Notification cadence: roughly one packet every 0.6–1.3 s in the nRF Connect capture, so the 3 s stale timeout is adequate.
- Battery level reported by the strap fluctuated (e.g. 55 → 50 → 63 %). The app shows the value the sensor sends; this is likely the strap's own voltage-based estimate. Smoothing the display is a possible later improvement.
- `performance.now()` monotonic behaviour in release runtime: not specifically checked.

## Summary of deviations
Strap vs reference: +66 bpm sitting, +102 bpm after walking (app session); +20 to +35 bpm in the nRF Connect check. No accuracy claim. The strap unit is not a trustworthy reference; app validation should be repeated with another standard BLE HR sensor.
