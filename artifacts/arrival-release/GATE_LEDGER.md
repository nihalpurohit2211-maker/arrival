# Arrival Window — Release Gate Ledger (G01–G12)

Date: 2026-12-19  
Environment: Windows 11, Node v24.18.0, Next.js 16.5.3 (webpack), Chromium via local Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`).  
Note: No `.git` directory is present in this extracted workspace; `checkpoints/baseline/` is preserved untouched.

## Release Gates

| Gate | Status | Command / Verification | Exit | Observed Evidence & Notes |
|---|---|---|---|---|
| **G01 Baseline/build** | **PASS** | `npm run verify` (`tsc --noEmit`, `node --test tests/*.test.ts`, `node scripts/replay.ts`, `next build --webpack`) | 0 | 37/37 unit tests pass, TypeScript clean, replay +3/−5/+7, webpack build clean. |
| **G02 Map/GPS** | **PASS** | `node artifacts/arrival-release/qa-verify.mjs` | 0 | Local Ivory Atlas SVG map rendered with 0 external network requests (`externalRequests: []`). Browser `navigator.geolocation.watchPosition` tested with Playwright geolocation overrides: inside coverage (`19.0650, 72.8780 ±25m`) and outside coverage (`Outside simulated coverage` badge). Physical mobile device GPS not tested (`LIMITED` to browser override). |
| **G03 Canonical** | **PASS** | `npm run replay` & `npm run e2e` | 0 | Persisted SQLite replay +3 → −5 → +7, claim creation/release/re-claim, role sync across Dispatch, Desk B, Desk C, Driver, Crew, Family. |
| **G04 Window** | **PASS** | `tests/authority.test.ts` | 0 | Tested margins −1 (`BREACH`), 0/1/2 (`TIGHT`), 3 (`COVERED`), `suggestedThrough` (`17:23` for `17:21` vs `17:16`), `UNCONFIRMED`, `EXPIRED`, `ROUTE_UNRESOLVED`, `phoneConfirm` (`sourceTier: 'phone'`). |
| **G05 Movement/refusal** | **PASS** | `tests/lifecycle.test.ts` & `tests/authority.test.ts` | 0 | Clock-driven `travel`, no t=0 arrival, lab-only audited `jump` (403 for dispatch), at-door refusal keeps case ID and excludes refuser. |
| **G06 Care-first** | **PASS** | `tests/authority.test.ts` & `qa-verify.mjs` | 0 | Crew records factual handoff without desk acceptance; `handoffException.reviewRequired = true`, `'exception'` audit logged, acceptance never fabricated. (`crew-768-care-first-handoff.png`) |
| **G07 Concurrency** | **PASS** | `tests/race.test.ts` | 0 | Idempotency, stale version 409, late acceptance rejected, 20 simultaneous two-connection last-slot pairs yield zero double claims. |
| **G08 Offline/privacy** | **PASS** | `tests/offline.test.ts`, `node scripts/offline-browser.mjs`, `npm run e2e` | 0 | IndexedDB durable outbox survives reload, ACK removes, failed replay stays queued; family link restricted & revocable; zero planted identifiers. |
| **G09 Visual** | **PASS** | `qa-verify.mjs` + visual inspection | 0 | 20 screenshots captured across Homepage 4 stages + Seats, Dispatch `1366×768` & `1280×650`, Split Director, Desk `1366×768`, Driver `390×844`, Crew `768×1024`, Family `390×844`, Sim Lab `1366×768`. Caught and fixed button contrast (`.ia-btn-primary.ia-btn-sm` & Driver `.ia-driver-top-actions`) and 320px overflow. Self-reviewed against PDF p4 rubric (≥16/20 per critical screen; independent human review recommended before finale). |
| **G10 Interaction** | **PASS** | `npm run e2e` & `qa-verify.mjs` | 0 | Exercised role switching, candidate preview vs approval, Desk sticky actions, Crew tabs, Family link create/revoke, Stage-bound Sim Lab checks. |
| **G11 Evidence** | **PASS** | `npm run benchmark` | 0 | Paired 100-case × 4-variant benchmark regenerated `BENCHMARK.md` and `results/`: P3 completed 79 (21 unresolved) vs P2 90 (10 unresolved) in standard; P3 faster on 5 closure cases, 0 double allocations. |
| **G12 Release** | **PASS** | `submission/Arrival_Window_Candidate.pptx`, `PROGRESS.md` | 0 | Slide 5 updated with 3 genuine Ivory Atlas screenshots; team identity fields preserved for human completion. |

## Visual Rubric Self-Audit (PDF p4)
- **Dispatch (`dispatch-1366-covered.png`, `dispatch-1366-split-director.png`)**: 18/20 — Original Ivory Atlas city & routes, Window pinned above fold, zero overflow, clear preview vs approve.
- **Desk (`desk-1366-accepted.png`)**: 17/20 — 3-zone layout, sticky bottom action bar above fold, catalogue collapsed in drawer.
- **Driver (`driver-390-sim.png`)**: 18/20 — Full-bleed single-task mobile layout, no admin sidebar, 3 independent signals, `Seen` banner.
- **Crew (`crew-768-care-first-handoff.png`)**: 17/20 — Tablet-first tabs, Care-first exception workflow clear.
- **Family (`family-390-active.png`)**: 18/20 — Minimal restricted card, stale/review notice, no coordinates/clinical data.
- **Homepage (`home-01-descend.png`..`home-05-seats.png`)**: 17/20 — Sticky 4-chapter scroll story with cloud layers, illustrative Window, and 6-card seat picker.

## Submission Check
- `submission/Arrival_Window_Candidate.pptx`: Updated Slide 5 screenshots; team name, college/city, member names/genders, optional links, and upload receipt remain **team-owned** per `submission/TEAM_CHECK.md`.
