# Decision: session statistics methodology (Milestone 05)

Status: accepted for the MVP prototype (2026-12-11). Experimental. These rules are not clinical and the thresholds are configurable starting points.

Code: `src/domain/sessionMath.ts`, `src/domain/zones.ts`, `src/domain/sessionEngine.ts`, `src/domain/signalQuality.ts` (`hasIrregularRr`).

## Session lifecycle
- The MVP has start and end only. There is no pause.
- Sport, source (`mock` or `ble`) and max HR are snapshotted at start. A Settings change applies to the next session, so a stored summary can always be reproduced from its samples and its max HR.
- Samples whose source differs from the session source are rejected and counted in `rejectedSourceCount`. Mock and live data never mix.
- Samples whose `elapsedMs` goes backwards (or is invalid) are rejected and counted in `rejectedOrderCount`. Equal `elapsedMs` is accepted, because coarse clocks can stamp two notifications with the same millisecond.
- **Time:**
  - Duration is measured with the monotonic clock (`performance.now()`, injectable `Clock`). Stored times are UTC ms, and `endedAt = startedAt + durationMs`.
  - Sample `elapsedMs` is relative to the adapter start. The adapter is started immediately after the session start, so the two origins differ by a negligible amount.
- **App interruptions:** when the app leaves the foreground, the period is recorded as `interruptions[]` for information only. No samples are synthesized. Freshness turns the gap into "no data".
- **Suspended clock:** `performance.now()` may pause while an Android phone is in deep sleep. The session therefore also records `wallClockDurationMs` (UTC end − UTC start). When the two durations differ by more than 5 s (`CLOCK_DISCREPANCY_THRESHOLD_MS`), Analysis shows a warning. The duration shown still uses the monotonic timer, and nothing is corrected silently. Whether this happens on the owner's phone is an on-device check.
- **Interruption wording:** on Android the JS thread may keep running for a while in the background, so samples can still arrive during a recorded interruption. The UI therefore says data *may* be missing for those periods.
- **Persistence:** sessions are in memory only until Milestone 06 (`SessionSink` seam). If the process is killed, the running session is lost. Milestone 06 must write incrementally and recover interrupted sessions.

## Windows and freshness
Each accepted sample *i* owns the window:

```
[t_i, min(t_{i+1}, t_i + freshnessMs, durationMs))
```

- `freshnessMs = 3000` (`DEFAULT_FRESHNESS_MS`); an invalid value (NaN, ≤ 0) falls back to the default. It is shared with the BLE adapter's stale timeout, so "no fresh data" in the UI and in the statistics agree. Observed HRB1 cadence is about 0.6–1.3 s.
- Nothing is interpolated, and no value is carried beyond freshness.
- Window time goes to exactly one bucket:

| Sample | Bucket |
|---|---|
| `consistent` with a BPM | `consistent`, zone time, average |
| `consistent` without a positive BPM (null, 0 or negative), or `unavailable` | `unavailable` |
| `suspect` | `suspect` |
| `unknown` (e.g. not connected) | `unknown` |
| no sample owns the time (before the first sample, beyond freshness, after the last sample) | `noData` |

- **Invariant:** `consistent + suspect + unavailable + unknown + noData = durationMs`. This is tested.
- The UI shows `unknown + noData` together as "No data".
- **Known inconsistency (accepted for M05):** the BLE adapter's stale gap marker (`unavailable`, reason `stale`) is emitted 3 s after the last packet and owns up to 3 s of "unavailable" time before the rest of the gap becomes `noData`. The same gap is therefore split across two buckets. Both are excluded from zones, and nothing is fabricated.

## Zones
- Zones are integer percentages of the session max HR:
  - below: <50
  - Z1: 50–<60
  - Z2: 60–<70
  - Z3: 70–<80
  - Z4: 80–<90
  - Z5: ≥90, no upper bound
- Comparisons use integers (`bpm * 100 >= pct * maxHr`), so exact boundaries such as 117 bpm at max HR 195 (60%) do not depend on floating-point rounding.
- 0 or negative BPM never maps to a zone (0 BPM is never a real value).
- BPM above max HR is never clamped. It stays in Z5 and the UI shows the observed percent (for example 115%).
- Time in zones comes only from `consistent` windows. Zone percentages are shares of zone-eligible time; suspect, unavailable and no-data time is shown separately as "Not in zones".

## Average, max and coverage
- **Average:** time-weighted, `Σ bpm·dt / Σ dt` over `consistent` windows.
  - BLE notifications arrive at irregular intervals, and a simple per-sample mean would over-weight bursts.
  - With regular intervals the two methods give the same result.
  - The value is stored unrounded and rounded only for display.
- **Max:** the highest `consistent` BPM within the session, never clamped. Suspect readings are kept on record but excluded from max and average, so an artifact such as an off-body reading cannot become "Max HR". The share of suspect time is shown instead.
- **Coverage:** the fraction of the duration in each bucket.
- **Empty sessions:** an empty or fully suspect session gives `null` for average and max, shown as "—", never 0.

## Experimental `rr_irregular` rule
This rule was motivated by the M04 evidence. At rest, the test strap reported BPM far above the reference, and its RR alternated between about 380 and 1060 ms while still being labeled "Apparently consistent".

- **Window:**
  - The last `rrIrregularWindowIntervals = 10` valid RR values, taken from the quality history plus the current packet.
  - Artifact values (~4000 ms) and non-positive RR are excluded.
  - The history resets on stale data or reconnect, so pairs never span a gap.
- **Jump:** `|rr_i − rr_{i−1}| / rr_{i−1} > rrIrregularFraction` (0.20, strict comparison).
- **Suspect:** at least `rrIrregularMinJumps = 3` jumps, at least `rrIrregularMinIntervals = 6` values, and at least one jump involving an RR from the current packet. A single isolated jump is not flagged, and packets without RR are not evaluated.
- **Disabling:** `rrIrregularFraction: null` turns the rule off.
- **Limits:**
  - It flags data for doubt; it does not delete it.
  - It is not a physiological or medical interpretation, and the UI never mentions arrhythmia.
  - It can fire on natural high variability at rest (false positives).
  - With the current test strap, most sessions are expected to be largely suspect.
- **Simulated sessions:** the mock source has no RR, so the rule never fires there.
