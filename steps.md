# Pulse Performance — implementation roadmap

Status: Milestone 00 complete (2026-12-09). Milestone 01 complete (2026-12-09, owner Android smoke test confirmed). Milestone 02 complete (2026-12-10, owner Android smoke test confirmed). Milestone 03 complete (2026-12-10, owner Android BLE test confirmed). Milestone 04 complete (2026-12-11, merged in PR #5; owner Android test done; strap accuracy issue documented as hardware limitation). Milestone 05 complete pending merge (2026-12-12, owner Android test confirmed; PR #6). All checkboxes require actual evidence. Work one milestone at a time; review and approve before moving on. See `CLAUDE.md` for permanent constraints and protocol evidence.

## 00 — Repository and documentation
- [x] Created GitHub repository `pulse-performance` at https://github.com/gxrciafelipe/pulse-performance.
- [x] Initialized locally; added `CLAUDE.md`, `steps.md`, `README.md`, `.gitignore`, `.claude/` and `.github/` at root. Commit: `docs: initialize Pulse Performance project` (b8ae602).
- [x] Git identity confirmed, remote set, branch main. Owner approved commit and push.

For an empty GitHub repository, run in PowerShell from the local project folder (replace URL; skip init/remote if already cloned):
```powershell
git init
git branch -M main
git add CLAUDE.md steps.md README.md .gitignore
git diff --cached
git commit -m "docs: initialize Pulse Performance project"
git remote add origin https://github.com/YOUR_USERNAME/pulse-performance.git
git push -u origin main
```
If GitHub already has a README or commits, clone first and copy the files there; do not force push. No credentials in the repository.

Acceptance: documentation visible on GitHub; clean git status; no private sensor identifiers or logs. Commit: `docs: initialize Pulse Performance project`.

## 01 — Environment and app skeleton
- [x] Inspected environment: Node 24.11.0, npm 11.6.1, Git 2.56.1, JDK 21.0.9 LTS — all compatible with Expo SDK 58. Android Studio not in PATH (Expo Go sufficient for this milestone). Documented in README.
- [x] Bootstrapped Expo TypeScript app with Router via manual file creation (no nested git repo). npm install + npx expo install. package-lock.json committed. applicationId: `com.pulseperformance.app`. Expo SDK 58, React 19.3.0, React Native 0.88.2, TypeScript 6.x.
- [x] Dark theme tokens in `src/components/theme.ts`. Route placeholders (Live, Analysis, History, Settings) in `app/(tabs)/`. Tab icons via `@expo/vector-icons` Ionicons. `npm run lint` ✅ `npm run typecheck` ✅ `npm test` ✅ (9 tests). CI in `.github/workflows/ci.yml`. Android Expo Go smoke test: ✅ owner confirmed 4 tabs visible and navigable (2026-12-09).
- [x] README updated with run/build commands and environment version table.

Acceptance: four tabs navigate, physical device or emulator UI smoke test recorded, CI checks pass. Commit: `chore: bootstrap Android Expo app and CI`.

## 02 — Interactive visual prototype (no real BLE yet)
- [x] Created dark theme tokens (already in M01). Sport selector modal (10 sports). Live screen: BPM gauge (SVG arc), status badge with SIMULATED label, avg/max/time cards, trend chart (SVG line), start/end button. All in `app/(tabs)/index.tsx` + reusable components in `src/components/`.
- [x] Deterministic mock adapter (`src/sensors/mock.ts`) with 6 scripted phases: warmup (good), steady (good), no_signal (null BPM), reconnecting, suspect (erratic), cooldown (good). `LiveSessionContext` shares session state across tabs. Mock history clearly labeled; no hardcoded values in real mode path.
- [x] Analysis: zone distribution bars (Z1–Z5) + summary cards, reads from shared context. History: 5 mock sessions with MOCK DATA banner, export shows Milestone 06 message. Settings: maxHR input with validation, default sport selector, devices placeholder. Null BPM always shown as "—".
- [x] **OWNER CONFIRMED** (2026-12-10): Android phone test — all 4 tabs functional, navigation, controls, sport switching and simulation working. Evidence: `npm run lint` ✅ `npm run typecheck` ✅ `npm test` ✅ (58 tests, 4 suites).

Commit: `feat: build interactive multisport mock dashboard` on branch `feat/02-mock-dashboard`.

Acceptance: complete navigable simulated prototype; no real sensor dependency; tests for UI state changes. Commit: `feat: build interactive multisport mock dashboard`.

## 03 — BLE development build and device discovery
- [x] Install compatible `react-native-ble-plx@3.5.1` and `expo-dev-client@58.0.22`; configure native plugin in `app.json` with `isBackgroundEnabled: false`, `neverForLocation: false`. Android permissions: `BLUETOOTH_SCAN` + `BLUETOOTH_CONNECT` for API 31+, `ACCESS_FINE_LOCATION` for older. Handles granted/denied/blocked and Bluetooth off. Evidence: 10 permission tests + 17 connection manager tests pass. `expo-sqlite` temporarily removed (runtime crash with New Architecture on RN 0.88; will re-add in M06). Added `react-native-safe-area-context`, `react-native-screens`, `expo-linking` (required by expo-router at runtime). Updated `react-native-svg` to 15.16.2 (RN 0.88 compatibility).
- [x] Android development build generated via `npx expo run:android` from `D:\pulse` (short path required for Windows CMake 260-char limit). Not Expo Go. Owner confirmed app installs and runs on physical Android (2026-12-10).
- [x] Connection manager (`src/sensors/ble/connectionManager.ts`): scan with 15s timeout, no UUID filter, dedup, connect with MTU 185/10s timeout, service discovery, bounded reconnect (3 attempts, exponential backoff 2s/4s/8s), explicit error states (idle/scanning/connecting/discovering_services/connected/reconnecting/disconnected/bluetooth_off/unauthorized). Device picker (`src/components/DevicePicker.tsx`): scan button, device list with RSSI, per-device connecting indicator, connected state with capability badges, disconnect, error card, reconnecting banner. BLE context (`src/sensors/ble/BleContext.tsx`) wraps singleton manager. Privacy: device IDs masked (last 5 chars). Owner confirmed scan/connect/disconnect with HRB1 on physical Android (2026-12-10).
- [x] Battery level read via `batteryReader.ts` (0x2A19 uint8, base64 decode). Subscribe to notifications. Service discovery identifies HR 180D, Battery 180F, Device Info 180A, proprietary Beyond Pulse 99db3000. No proprietary writes. Battery icon (`BatteryIcon.tsx`) with SVG fill level. Owner confirmed battery reading on HRB1 (2026-12-10).

Acceptance: owner confirms physical Android discovers/connects/disconnects HRB1, permissions and failure states work. CI alone cannot prove hardware. Commit: `feat: add BLE discovery and connection lifecycle`.

## 04 — Real heart rate parsing and display
- [x] Implement pure SIG HR parser, tests for 8/16-bit values, energy field, contact flags, multiple RR, missing RR, malformed data and zero. Use synthetic fixtures based on documented examples. Evidence: `src/sensors/ble/heartRateMeasurement.ts` (no BLE imports); 25 parser tests incl. exact asserts for 16-4B-34-03 (75 bpm, 800.78125 ms), 16-00 (bpm null, zero_bpm + rr_flag_without_data), 16-4B-F9-02-E7-02 (two RR); synthetic fixtures in `src/testing/hrPackets.ts`.
- [x] Subscribe to 2A37; connect live data to gauge and chart; distinguish simulated and real mode. Show real RR only when present. Track source, timestamps, staleness and sample quality. Evidence: `heartRateMonitor.ts` (CCCD only, disconnect error codes ignored), `connectionManager.ts` emits raw packets with UTC + monotonic time and unsubscribes on disconnect/drop/BT off/destroy; `bleHrAdapter.ts` (source 'ble', single stale/disconnect gap marker, no mock fallback, RR N/A until observed). Session source fixed at start; SIMULATED / LIVE SENSOR label follows session source (bug from M03 fixed). Trend breaks at non-consistent samples. Strings centralized in `src/strings/` for Live and Analysis. Also: reconnect fix (bounded 3 attempts, in-flight attempt abandoned on user disconnect, drop during setup consumes one attempt) in separate `fix:` commit.
- [x] Implement provisional quality heuristics, no clinical thresholds or guaranteed artifact detection. Mark invalid/suspect samples; show coverage. Never treat zero as real BPM or high HR alone as false. Evidence: `src/domain/signalQuality.ts`, configurable `DEFAULT_QUALITY_THRESHOLDS` (repeated ~4000 ms RR, sustained RR/BPM mismatch ≥5 samples, abrupt change >30 bpm/2 s, no upper limit by default, no_contact → suspect with value kept); tests for boundaries, 210 bpm coherent → consistent, zero → unavailable. Coverage by sample count shown with icon + text (`QualityIndicator`). `npm run lint` ✅ `npm run typecheck` ✅ `npm test` ✅ (203 tests, 13 suites).
- [x] Physical test with strap fitted and independent Garmin wrist HR/manual pulse; test sitting, walking, removal, reconnection; record actual observations. Stop exercise if symptomatic; do not use prototype for medical monitoring. Evidence (owner, 2026-12-11): `docs/test-evidence/m04-hr.md`. App decoding matches nRF Connect; the test strap read far above the Garmin reference (noisy acquisition, unit-specific). Bluetooth off/on reconnect failed on first run, fixed and confirmed on device.

Acceptance: live BPM visibly updates, source is labeled, no fake values on disconnect, quality behavior tested; actual accuracy limitations documented. Commit: `feat: decode BLE heart rate and signal quality`.

## 05 — Session engine and sports analytics
- [x] Start/end session with sport and source fixed; elapsed time from monotonic clock, timestamps UTC; handle disconnect and app interruption without inventing values. Evidence: pure `src/domain/sessionEngine.ts` (start/end only, source guard counts rejected samples, backwards timestamps rejected, max HR snapshot, `SessionSink` seam for M06, wall-clock duration recorded and >5 s discrepancy flagged in Analysis); `LiveSessionContext` delegates to it, keeps all samples (500-sample cap removed), records AppState background periods without synthesizing samples; mock adapter uses the injectable monotonic clock and plateaus at ~80 bpm (previously reached 0/negative after ~4 min). Tests: `sessionEngine.test.ts`, `sessionFlow.test.tsx`, `mock.test.ts`. **Owner confirmed (2026-12-12, Android dev build):** simulated session OK; BLE session with Bluetooth off/on OK; screen locked ~1 min: timer matched the clock and the interruption note appeared.
- [x] Configure max HR manually (195 only a demo value, not user's measured max). Define zone boundaries as percentages: below 50% separate; Z1 50–<60, Z2 60–<70, Z3 70–<80, Z4 80–<90, Z5 >=90. Show percent above max as observed; never clamp actual HR. Evidence: `src/domain/settings.ts` (default 195, integers 100–220 only), in-memory `SettingsProvider`, Settings input strips non-digits and saves only valid values; `src/domain/zones.ts` integer-percentage boundaries (117 bpm at 195 = Z2), 0/negative BPM never zoned, Z5 unbounded, "% of max HR" unclamped. Tests: `zones.test.ts` (every integer bpm at 5 max HR values), `settings.test.ts`, `settingsScreen.test.tsx`. Owner test (2026-12-12): 99 was rejected and not saved, but leaving Settings was still possible; per owner request, leaving Settings (tab change or Android back) is now blocked with an explanation while the field is invalid. Owner re-test (2026-12-12): leaving with 99 blocked; 150 accepted and shown as "Max HR used: 150" in Analysis.
- [x] Compute average, max, time in zones and valid coverage with documented weighting/staleness. No unsupported sport metrics. Test exact boundaries, empty sessions, missing and suspect data, irregular sample intervals. Evidence: `src/domain/sessionMath.ts` (per-sample windows capped at 3000 ms freshness, buckets consistent/suspect/unavailable/unknown/noData sum to duration, time-weighted average, max from consistent samples only, no interpolation); methodology in `docs/decisions/session-math.md`; `sessionMath.test.ts`.
- [x] Implement summary screen from real or simulated session data, with source labels. Evidence: `app/(tabs)/analysis.tsx` + `src/components/ZoneDistribution.tsx` (sport, SIMULATED/LIVE SENSOR, max HR used, avg/max with dash for missing, % of max, time coverage, zone rows with BPM ranges incl. below-Z1, "Not in zones" time, interruption and clock-discrepancy notes); running session takes precedence. Owner confirmed Analysis labels on device (2026-12-12).
- [x] Add an experimental RR successive-difference quality rule: mark samples `suspect` (new reason, e.g. `rr_irregular`) when consecutive RR intervals jump more than a configurable fraction (start around 20–25%) repeatedly within a short window, excluding known artifact RR. Motivated by M04 evidence (strap BPM far above reference, RR alternating ~380–1060 ms at rest, still shown as "Apparently consistent"). Configurable heuristic, synthetic fixtures only, no medical interpretation (do not label as arrhythmia). Evidence: `hasIrregularRr` in `src/domain/signalQuality.ts` (owner chose 20%, strict; ≥3 jumps in last 10 valid RR, min 6; artifact RR excluded; must involve current packet; `null` disables); synthetic `src/testing/rrFixtures.ts`; `rrIrregular.test.ts`. UI text "RR intervals vary irregularly (experimental)". Owner confirmed (2026-12-12): the rr_irregular note appeared during the HRB1 strap session, consistent with the noisy RR documented in M04.

Evidence (2026-12-11, automated): `npm run lint` ✅ `npm run typecheck` ✅ `npm test` ✅ (298 tests, 18 suites). QA verifier: all items met in code. Code review: 1 critical (mock reaching 0/negative BPM) and 3 important findings fixed; minor items listed in the handoff.

Acceptance: deterministic unit tests and owner verifies a short session on Android. Commit: `feat: implement session tracking and heart rate zones`.

## 06 — SQLite history and CSV
- [ ] Create migrations, repositories and schema per CLAUDE.md; use parameterized statements, timestamps, quality/source fields and transaction/batch writes.
- [ ] Save sessions, restore history after restart, view detail and delete with confirmation. Handle interrupted sessions and storage errors. Keep mock and real sessions separate.
- [ ] Crash-safe recording (owner requirement, 2026-12-11): write samples incrementally in batches during the session (not only at end) via the `SessionSink` seam from M05, and on next launch recover a session left `running` as ended/interrupted with its recorded data, never fabricating the missing tail.
- [ ] Export session CSV via Android share sheet, with units and quality/source. Test empty data, escaping, ordering, export/delete; keep personal data local by default.

Acceptance: owner completes a session, restarts app, opens history and verifies exported file; migrations and repository tests pass. Commit: `feat: persist sessions locally and export CSV`.

## 07 — MVP validation and release candidate
- [ ] Test fresh install, permission denial, Bluetooth off, reconnect, battery absent, no HR, malformed RR, high readings, app background/foreground, history, CSV. Record pass/fail with device/model/OS and limitations; no real logs in public repo.
- [ ] Validate against independent reference across rest/walk; record timestamp alignment and absolute deviations without asserting medical accuracy. Verify HRB1 off-body behavior remains a known limitation.
- [ ] Run CI, build installable Android APK using documented local or approved EAS workflow; verify installation. Keep signing keys private. Update README and changelog with scope and limitations. Background recording is not supported unless separately validated.

Acceptance: owner approves working Android MVP and known limitations; all automated checks pass. Commit: `chore: validate Android MVP release candidate`; optional approved tag `v0.1.0`.

## 08 — Optional phone GPS (post-MVP)
- [ ] Add `expo-location` and permission UX only for outdoor GPS sports. Save coordinates, accuracy, speed and timestamps; track gaps and poor accuracy; compute distance/pace with documented filtering; use local-only storage and deletion.
- [ ] Show route and summary only from actual valid location points; compare known route outdoors. No indoor positioning claims, no map heatmap unless source resolution is adequate; do not assume background capture works.

Acceptance: outdoor test with phone carried, GPS permission denial handled, distance uncertainty documented. Commit: `feat: add optional outdoor phone GPS tracking`.

## 09 — Python research and HRB1 movement (independent branch)
- [ ] Create `research/` parser for nRF Connect logs, timestamp alignment, raw 3006 byte decoding and CSV output. Use sanitized/synthetic fixtures. Optionally build Bleak collector on Windows; do not write proprietary commands.
- [ ] Repeat controlled tests with recorded exact stage timestamps (rest, 20 steps, rest, 40 steps, rest), multiple repetitions and different speeds. Compare changes in b1–2/b3–4 and b5–6 with ground truth; test carry/wrap, reset and missing packets. Document confidence and counterexamples.
- [ ] Add raw 3006 adapter only after passive collection tests; expose raw data as experimental. Promote steps/intensity/speed/distance only after independent validation of meaning and units. No GPS assumption.

Acceptance: reproducible parser and evidence report; unknown fields remain unknown. Commit: `feat: add passive HRB1 research tooling` (split further as needed).

## 10 — Garmin and additional sensors (post-MVP)
- [ ] Identify exact Garmin model. Use wrist HR as reference; if Forerunner 45, manual documents ANT+ broadcast, so do not promise BLE HR. Check phone radio/support before considering ANT+ integration.
- [ ] Test generic BLE optical armband if one becomes available; reuse standard HR adapter, compare data quality. Optional Polar SDK later after reviewing licensing/platform compatibility.
- [ ] Investigate local user-exported Garmin FIT/GPX import with explicit provenance and timestamp alignment. Do not assume live GPS access, cloud API or direct Bluetooth transfer. Separate imported sessions from live data until merge validated.

Acceptance: verified model capabilities, repeatable import or connection tests if supported, unsupported pathways documented. Commit: `feat: add verified sensor or activity import integration`.

## 11 — Future research, not approved for automatic implementation
- [ ] HRV (RMSSD/SDNN) from validated RR intervals and controlled rest measurements; document artifact handling and minimum recording duration. No diagnostic claims.
- [ ] Offline HRB1 recording and downloads: investigate read-only state/metadata first; obtain owner approval before any proprietary write, and establish safe recovery. No guesswork commands.
- [ ] Background recording with Android foreground service, explicit notification, lifecycle/battery tests; separate privacy review.
- [ ] Validated sport-specific metrics, GPS hardware, indoor positioning, multiple athletes, localization, optional custom hardware. No cloud or purchase without approval.

## Model guide (token budget vs. quality)
Main session model is set by the owner with `/model` (Claude cannot switch it). Subagents use the model fixed in their frontmatter: `milestone-planner` and `code-reviewer` = opus, `qa-verifier` = sonnet, `privacy-guard` = haiku.

| Milestone | Main session | Why |
|---|---|---|
| 00 Repository and docs | sonnet | Docs and git setup only |
| 01 Environment and skeleton | sonnet | Scaffolding, configs, CI |
| 02 Mock dashboard | sonnet | UI work; architecture already defined |
| 03 BLE discovery and connection | **opus** | Native permissions, lifecycle and cleanup bugs are costly |
| 04 HR parsing and signal quality | **opus** | Binary parsing and data-honesty rules |
| 05 Session engine and zones | **opus** | Time-weighted math and edge cases |
| 06 SQLite and CSV | sonnet | Standard persistence; reviewer on opus catches issues |
| 07 MVP validation and release | sonnet | Running checks and documenting results |
| 08 Phone GPS | sonnet | Switch to opus for distance/pace filtering logic |
| 09 HRB1 research | **opus** | Reverse-engineering hypotheses need careful reasoning |
| 10 Garmin and sensors | sonnet | Mostly verification and docs |
| 11 Future research | opus, planning only | Not approved for implementation |

Rules of thumb: use opus whenever a fix attempt on sonnet fails twice, or for any change touching sensor parsing, quality rules or session math. Use `/clear` after each milestone and `/compact` inside long ones. Skip `code-reviewer` for docs-only changes.

## Git workflow for each milestone
```powershell
git switch main
git pull --ff-only
git switch -c feat/02-mock-dashboard
# Implement and test only the milestone; inspect changes.
git status
git diff
# Stage reviewed files explicitly (replace paths with actual changed files).
git add app src steps.md
git diff --cached
# After owner approval:
git commit -m "feat: build interactive multisport mock dashboard"
git push -u origin feat/02-mock-dashboard
```
Use branch/commit names appropriate to each milestone; docs/chore/test prefixes when appropriate. Open a GitHub pull request, check CI and merge only after review. For solo development, small reviewed commits on main are acceptable if owner chooses. Never push secrets, health data, precise GPS, raw personal logs, APK signing keys, node_modules or generated build caches. Never claim a commit/push happened unless commands succeeded. If tests fail, fix or document the blocker before milestone closure.

## Milestone handoff template
- Milestone / status:
- Changes and files:
- Commands and actual results:
- Manual hardware evidence (owner confirmed or pending):
- Limitations / decisions:
- Proposed commit and branch:
- Next milestone (not started until approved):

## First prompt for Claude Code
> Read CLAUDE.md and steps.md. Inspect the repository and current git status. We are starting Pulse Performance, an Android-first sports sensor app. Work on milestone 00 only. Explain what is already present, propose the minimal missing files and steps, and wait for approval before committing or pushing. Do not implement the app or modify the hardware yet. Explain in Brazilian Portuguese; keep code and commits in English.
