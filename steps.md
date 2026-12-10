# Pulse Performance — implementation roadmap

Status: planning complete; implementation not started. All checkboxes require actual evidence. Work one milestone at a time; review and approve before moving on. See `CLAUDE.md` for permanent constraints and protocol evidence.

## 00 — Repository and documentation
- [ ] Create a GitHub repository `pulse-performance` (private recommended; no personal logs).
- [ ] Clone or initialize locally; add `CLAUDE.md` and `steps.md` at root, README with scope and prototype limitations, `.gitignore` for Node/Expo/builds, secrets, `.claude` local settings as appropriate, research/private logs and exports. Do not ignore shared `CLAUDE.md`.
- [ ] Confirm git identity, remote and branch; inspect staged files; owner approves initial commit.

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
- [ ] Inspect Windows environment: Node/npm, Git, Android Studio SDK, JDK compatible with Expo SDK; physical Android with USB debugging or supported wireless debugging. Verify official setup docs and record chosen versions. If PowerShell blocks npm.ps1, use `npm.cmd`/`npx.cmd` or Command Prompt instead of weakening system security.
- [ ] Bootstrap Expo TypeScript app with Router without overwriting existing docs or creating a nested git repo. Use a temporary scaffold if necessary; review merge. Install dependencies and lockfile. Set app name and owner-approved Android application ID.
- [ ] Establish theme, route placeholders for Live/Analysis/History/Settings and scripts for lint/typecheck/test. Configure CI for these commands. Confirm app opens on Android; Expo Go is okay for purely visual scaffolding only.
- [ ] Document exact run/build commands and environment in README.

Acceptance: four tabs navigate, physical device or emulator UI smoke test recorded, CI checks pass. Commit: `chore: bootstrap Android Expo app and CI`.

## 02 — Interactive visual prototype (no real BLE yet)
- [ ] Create dark theme, sport selector (football, basketball, tennis, running, walking, cycling, spinning, strength, volleyball, free training), live gauge, HR trend, summary cards, start/end controls and settings.
- [ ] Implement deterministic mock adapter with simulated normal/suspect/no-signal/disconnected states, realistic timer and sample history. Mock history clearly marked; no hardcoded mock values in live mode.
- [ ] Analysis view for zone distribution and summary; History and Settings mock flows; show unavailable metrics as N/A. Keep UI responsive, accessible, sport-specific capability-aware.
- [ ] Owner reviews screenshots and tests navigation, controls, sport switching and simulation on phone.

Acceptance: complete navigable simulated prototype; no real sensor dependency; tests for UI state changes. Commit: `feat: build interactive multisport mock dashboard`.

## 03 — BLE development build and device discovery
- [ ] Install compatible `react-native-ble-plx` and `expo-dev-client`; configure native plugin and Android permissions per SDK (Android 12+ nearby Bluetooth scan/connect; older Android location as required). Request only necessary permissions; handle denial and disabled Bluetooth.
- [ ] Generate/install Android development build; native changes require rebuild. Typical local commands after config: `npx expo run:android` then `npx expo start --dev-client`; verify actual environment. Do not use Expo Go for BLE.
- [ ] Implement connection manager, scanning, device picker, connect/discover/disconnect, subscription cleanup, bounded reconnect and explicit error states. Discover actual services; do not require advertising HR UUID for every device. Disconnect nRF Connect if it occupies the sensor connection.
- [ ] Read battery characteristic if present; optional device info. No proprietary writes.

Acceptance: owner confirms physical Android discovers/connects/disconnects HRB1, permissions and failure states work. CI alone cannot prove hardware. Commit: `feat: add BLE discovery and connection lifecycle`.

## 04 — Real heart rate parsing and display
- [ ] Implement pure SIG HR parser, tests for 8/16-bit values, energy field, contact flags, multiple RR, missing RR, malformed data and zero. Use synthetic fixtures based on documented examples.
- [ ] Subscribe to 2A37; connect live data to gauge and chart; distinguish simulated and real mode. Show real RR only when present. Track source, timestamps, staleness and sample quality.
- [ ] Implement provisional quality heuristics, no clinical thresholds or guaranteed artifact detection. Mark invalid/suspect samples; show coverage. Never treat zero as real BPM or high HR alone as false.
- [ ] Physical test with strap fitted and independent Garmin wrist HR/manual pulse; test sitting, walking, removal, reconnection; record actual observations. Stop exercise if symptomatic; do not use prototype for medical monitoring.

Acceptance: live BPM visibly updates, source is labeled, no fake values on disconnect, quality behavior tested; actual accuracy limitations documented. Commit: `feat: decode BLE heart rate and signal quality`.

## 05 — Session engine and sports analytics
- [ ] Start/end session with sport and source fixed; elapsed time from monotonic clock, timestamps UTC; handle disconnect and app interruption without inventing values.
- [ ] Configure max HR manually (195 only a demo value, not user's measured max). Define zone boundaries as percentages: below 50% separate; Z1 50–<60, Z2 60–<70, Z3 70–<80, Z4 80–<90, Z5 >=90. Show percent above max as observed; never clamp actual HR.
- [ ] Compute average, max, time in zones and valid coverage with documented weighting/staleness. No unsupported sport metrics. Test exact boundaries, empty sessions, missing and suspect data, irregular sample intervals.
- [ ] Implement summary screen from real or simulated session data, with source labels.

Acceptance: deterministic unit tests and owner verifies a short session on Android. Commit: `feat: implement session tracking and heart rate zones`.

## 06 — SQLite history and CSV
- [ ] Create migrations, repositories and schema per CLAUDE.md; use parameterized statements, timestamps, quality/source fields and transaction/batch writes.
- [ ] Save sessions, restore history after restart, view detail and delete with confirmation. Handle interrupted sessions and storage errors. Keep mock and real sessions separate.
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
