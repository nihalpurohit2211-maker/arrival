# Test record • 18 December 2026 IST

Clean installation in a separate directory containing the source, migrations, manifest and lockfile. Node v24.24.0, npm 11.21.3, Next 16.5.3, Linux. The full captured console record is in evidence/verification.txt. No real patients, external bookings or clinical outcomes.

| Executed command | Observed result |
|---|---|
| npm ci --no-audit --no-fund | Clean installation added 32 packages. |
| npm run verify | Passed all four commands below in sequence. |
| npm run typecheck | Strict TypeScript, no diagnostics. |
| npm test | 28 passed, 0 failed, 0 skipped. The ten original decisions are assertions within one test. |
| npm run replay | B via K–J–B at +3, B via J–L–B at −5, C via J–C at +7. Late B response rejected. Travel, arrival and handoff committed. |
| npm run build | Production webpack build passed with static / and dynamic /api. |
| npm run benchmark | 1,600 runs. 100 matched inputs × four policies × four conditions. CSV matched the previous run byte for byte. Timing samples vary. |
| npm run e2e | Passed twice on the clean build with CHROMIUM_PATH set to a temporary Chromium executable. |
| node scripts/offline-browser.mjs | Passed in Chromium with an isolated HTTP fixture. Node emitted an experimental type-stripping warning. |
| node node_modules/next/dist/bin/next dev --webpack -H 127.0.0.1 -p 33979 | Temporary in-memory DB. GET / and GET /api?role=dispatch both returned 200. Initial best was B. |

Use npm ci and npm run verify in a fresh extraction. For browser tests install Chromium via npx playwright install chromium or set CHROMIUM_PATH to a compatible binary. The runner starts its own server, so use a completed production build. AW_SHOTS can point to an existing scratch directory for screenshots. The tests do not clear the default arrival.sqlite.

## What the browser actually did

Independent desk and dispatch pages exchanged real persisted events through the production server. Buttons approved B, acknowledged and accepted, flooded the low road, declined, approved and accepted C. The test waited for visible margins on the dispatch screen and checked the family ETA and revocation. It measured horizontal overflow on dispatch, two desks, simulation, driver and crew at widths 390, 320 and 1440 pixels with height 844. The first desktop screenshots use 1440×900. This checks layout width and page exceptions, not every visual or accessible interaction.

The driver reported the C checkpoint while Chromium was offline. Reload showed one pending item in the read-only shell. Reconnection replayed once against SQLite, crew recorded arrival and handoff, and dispatch history contained exactly one position event. The separate shell test uses a stub receipt. Unit tests with fake IndexedDB also cover an ambiguous lost acknowledgement and version conflict. No physical phone or field network was tested.

## Failure analysis

- The first integrated run exposed a 14–18 minute route for C. A separate K–C express edge restored 14–17 and retained J–C at 11–14. Engine and replay tests now check both.
- Initial reconnect could reload the offline shell before network recovery. The shell now probes access and repeats while connected. Two clean production browser replays passed after this change.
- Two SQLite worker connections raced 20 times. Each round produced one complete two-resource winner, no double claim and an unchanged loser. A forced final receipt failure proved rollback of events, holds and case version. This guarantee applies only to writers sharing Store.
- The production browser test uses Chromium. The installed system wrapper lacked a browser executable, so a temporary external Chromium binary was supplied to Playwright. Browser binaries and node_modules are excluded from the archive.
