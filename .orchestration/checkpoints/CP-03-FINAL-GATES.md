# CP-03-FINAL-GATES — Final Verification Gate Suite

## Status
**PARTIAL / 1 GATE FAILED** (8/9 gates passed; `node scripts/offline-conflict.mjs` failed at `scripts/offline-conflict.mjs:93:10` due to a page error `Cannot read properties of undefined (reading '_leaflet_pos')`).

## Environment & Isolation
- **Browser binary (`$env:CHROMIUM_PATH`):** `C:\Users\Intel\AppData\Local\ms-playwright\chromium_headless_shell-1248\chrome-headless-shell-win64\chrome-headless-shell.exe`
- **Database isolation:** All browser and test suites used isolated temporary SQLite databases. `arrival.sqlite` remained untouched (`Length: 4096`, `LastWriteTime: 18-12-2026 04:43:46`).
- **Process cleanup:** Verified no `chrome-headless-shell` processes remain and all spawned test servers (`127.0.0.1:49558`, `127.0.0.1:49583`, `127.0.0.1:51353`) exited cleanly. (Pre-existing `next start -H 127.0.0.1` PID `588` on port `3000` created at `05:20:48` was not spawned by this suite and was left untouched.)

## Sequential Verification Gates

| # | Command | Exit Code | Duration | Result | Key Output / Counts |
|---|---------|-----------|----------|--------|---------------------|
| 1 | `npm run typecheck` | `0` | `3751ms` | PASS | `tsc --noEmit` completed with 0 errors |
| 2 | `npm test` | `0` | `3136ms` | PASS | `38/38` passed, `0` failed, `0` skipped (`node:test` `duration_ms 2228.434`) |
| 3 | `npm run replay` | `0` | `1162ms` | PASS | 3-step table (`K → J → B` margin `3`, `J → L → B` margin `-5`, `J → C` margin `7`); `share → proposal → ... → arrive → handoff` |
| 4 | `npm run build` | `0` | `15672ms` | PASS | Next.js `16.5.3 (webpack)` compiled in `2.3s`, TypeScript in `3.6s`, static pages `3/3` in `787ms` (`/`, `/_not-found`, `/api`) |
| 5 | `npm run benchmark` | `0` | `1947ms` | PASS | 20 variant/policy rows (`standard`, `unreliable`, `short`, `long` × `P0`–`P4`); `offline: { events: 100, attempts: 113, pending: 0, lost: 0 }`; `doubleAllocations: 0` across all 20 rows |
| 6 | `npm run e2e` | `0` | `21995ms` | PASS | Server `127.0.0.1:49558`; all 11 `OK` checkpoints (`Approve & Pre-Alert (B)` through `Complete handoff`); `Browser replay passed. Link revoked, no page errors or horizontal overflow.` |
| 7 | `node scripts/offline-browser.mjs` | `0` | `2217ms` | PASS | `Chromium passed offline shell, route, pending count, automatic reconnect and replay to HTTP fixture` |
| 8 | `node scripts/offline-conflict.mjs` | `1` | `5336ms` | FAIL | Server `127.0.0.1:49583`; `AssertionError [ERR_ASSERTION]` at `scripts/offline-conflict.mjs:93:10` — `errors` was `["Cannot read properties of undefined (reading '_leaflet_pos')"]` instead of `[]` |
| 9 | `node scripts/qa-night.mjs` | `0` | `34167ms` | PASS | Server `127.0.0.1:51353`; `PASS 1. Nearest-ready` through `PASS 7. Responsive viewports and keyboard operation`; `ALL NIGHT QA CHECKS PASSED` |

## Untouched Protected Files
- `src/*`, `app/*`, `components/*`, `scripts/*`, `tests/*`, `arrival.sqlite`, `package.json` were not modified.
