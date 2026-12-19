# Morning Handover — Arrival Window (V3 Release)

## 1. Executive Summary
Arrival Window completed its V3 overnight engineering, visual QA, and verification cycle on Node `v24.18.0` (`npm 11.16.0`). All core transactional contracts, 5 role views, DPDP-aligned 4-field family projection, offline IndexedDB outbox, and SQLite write-lock concurrency remain intact, while adding:
- A geographical **Mumbai corridor Leaflet map** with OpenStreetMap tiles, a built-in Leaflet vector basemap (`basemapPane`), and automatic/manual **offline SVG schematic fallback** (`components/RouteMap.tsx`, `components/mapGeometry.ts`).
- **Design System V3** (`DESIGN.md`, `components/ui.tsx`, `app/style.css`) using local `leaflet/dist/leaflet.css` and `lucide-react` iconography, tabular numerals, left navy rail (`#142335`, `216px`), 58/42 map-first Command Centre, and the **Arrival Window** timeline.
- **P4 Escalation Policy** (`src/engine.ts`, `src/lifecycle.ts`, `scripts/benchmark.ts`), raising `standard` benchmark completions from **79** (P3) to **91** (P4) out of 100 paired cases without relaxing capability, reservation, or route gates.
- **Full Functional & Visual QA Sign-off**: Visual QA Pass 2 achieved **15–16/16** across all 11 screens (`0` horizontal overflow, `0` page errors, `23` captures in `evidence/night/p2-*.png`), and after `WP-16B` fixed a Leaflet `_leaflet_pos` unmount/resize race in `components/RouteMap.tsx`, all verification gates (`typecheck`, `npm test` 38/38, `replay`, `build`, `benchmark`, `e2e`, `offline-browser`, `offline-conflict`, `qa-night`) passed.

---

## 2. Completed Features (with Verification Evidence)
1. **Geographical Mumbai Corridor Map + Offline Schematic Fallback** (`components/RouteMap.tsx`, `components/mapGeometry.ts`, `components/RouteMap.module.css`):
   - Maps all 6 `src/roads.ts` nodes (`A` BKC, `K` Kurla W, `J` Kurla Jct, `L` LBS Marg, `B` Sion, `C` Chembur) and 12 directed edges to Mumbai WGS84 coordinates and polylines.
   - Renders OpenStreetMap tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) over a built-in Leaflet vector basemap (`MUMBAI_WATER_FEATURES`, `MUMBAI_NEIGHBORHOODS`, `MUMBAI_ARTERIALS`), with `Geographic` / `Schematic` toggle and automatic fallback on `offline` or tile failure.
   - *Evidence:* `PASS_2.md` (`svgPaths=25`, `markers=16..17`, zero `API KEY REQUIRED` watermarks); `WP-16B.md` (`offline-conflict.mjs`, `e2e`, `typecheck`, `build` pass after `_leaflet_pos` fix).
2. **Design System V3 & Shared UI Primitives** (`DESIGN.md`, `components/ui.tsx`, `components/shared.tsx`, `app/style.css`):
   - Bundled `leaflet/dist/leaflet.css` locally and replaced inline/Unicode status icons with `lucide-react` (`CheckCircle2`, `Info`, `AlertTriangle`, `XCircle`, `CircleDashed`, `LayoutGrid`, `Building2`, `Stethoscope`, `Navigation`, `SlidersHorizontal`).
   - Enforced `tabular-nums`, `>=4.5:1` contrast (including `.subnav-tab.is-active` white on `#0f172a`), single-scroll-container Command Centre (`scrollContainerCount=1`), and `>=44px` mobile touch targets.
   - *Evidence:* `WP-03.md`, `WP-15B.md`, `PASS_2.md`.
3. **Preserved 5-Role Workspaces & 4-Field Family Privacy** (`components/DispatchWorkspace.tsx`, `components/DeskWorkspace.tsx`, `components/MobileWorkspaces.tsx`, `components/SimulationLab.tsx`, `components/FamilyView.tsx`):
   - **Dispatch / Command Centre** (Command centre, Incidents, Hospital network 2-column responsive matrix, Fleet, Audit & evidence), **Receiving Desk** (3-zone workstation + `409` conflict handling), **Clinical Crew & Driver** (full-height map + offline queue inspector), **Simulation & Performance Lab** (`GET /api?benchmark=1`), and **Family** (revocable 4-field allowlist).
   - *Evidence:* `WP-05.md`–`WP-08.md`, `WP-11.md`, `PASS_2.md`, `npm run e2e`, `node scripts/qa-night.mjs`.
4. **P4 Escalation Policy & Readiness Validation** (`src/engine.ts`, `src/lifecycle.ts`, `scripts/benchmark.ts`):
   - Added `escalationCandidates(d)` for capability/capacity/route-eligible `unverified` or short-horizon candidates, tight-margin (`0–2 min`) proactive reconfirmation guidance, and `INVALID_DEADLINE` validation on explicit `readiness` `until` horizons.
   - *Evidence:* `WP-09.md`, `BENCHMARK.md`, `npm test` (38/38 passing).
5. **Offline Queue & Service Worker Hardening** (`src/offline.ts`, `public/sw.js`, `public/offline.html`, `tests/offline.test.ts`):
   - Strict `cacheView()` allowlist (excluding `needs`, `history`, `claims`, `allClaims`, `casesSummary`, `facilities`, `decision`, `alert`, `caseIds`), explicit `VERSION_CONFLICT` / `EPOCH_CONFLICT` inspection reasons, and `activate` cache cleanup in `sw.js`.
   - *Evidence:* `WP-10.md`, `node scripts/offline-browser.mjs`, `node scripts/offline-conflict.mjs`.

---

## 3. Partially Implemented Features
Honest inventory of remaining minor visual/UX items from Visual QA Pass 2 (`.orchestration/visual-qa/PASS_2.md`):
- **Command Centre `1366x768` Timeline Fold & `1920x1080` Map Height (`P0-3` PARTIAL):** Competing double vertical scrollbars are fixed (`scrollContainerCount=1`) and `scrollHeight` dropped from `1057px` to `988px` so the `Arrival window` header metrics sit above the `768px` fold, but the timeline bar itself still sits just below `768px` and `1920x1080` `mapHeight` remains `340px`.
- **Driver Duplicate `Next:` Route Text (`P1-3e` OPEN minor):** In `p2-driver-390x844.png`, both `Next simulated route segment` and `Next:` remain visible across the top card and map card.

---

## 4. Blocked Features
- **Official Singularity 2.0 `.pptx` Slide Deck:** The official competition `.pptx` template is not present in the workspace, so the final submission deck could not be generated here.

---

## 5. Agent Contributions (Agents 01–17 / T-01–T-03 & WP-03–WP-17)
| Task ID | Agent / Role | Contribution Summary |
|---|---|---|
| `T-01` | Agent 01 (spec-architect) | Defined work packages, file ownership, and shared contracts (`.orchestration/reports/T-01.md`). |
| `T-02` | Agent 02 (repo-researcher) | Audited 7 pinned reference repos; updated `REUSE_MATRIX.md` & `PROVENANCE.md` (`.orchestration/reports/T-02.md`). |
| `T-03` | Agent 15 (baseline QA) | Recorded baseline test suite and build status (`.orchestration/reports/T-03.md`). |
| `WP-03` | Agent 03 | Installed `leaflet`, `@types/leaflet`, `lucide-react`; updated `DESIGN.md`, `ui.tsx`, `shared.tsx`, `app/style.css`. |
| `WP-04` | Agent 04 | Built geographical Mumbai Leaflet map + `mapGeometry.ts` + offline SVG schematic fallback in `RouteMap.tsx`. |
| `WP-05` | Agent 05 | Implemented Dispatch Command Centre, Incidents, Hospital Network, Fleet, and Audit workspaces. |
| `WP-06` | Agent 06 | Implemented Receiving Desk 3-zone workstation and `409` conflict handling (`DeskWorkspace.tsx`). |
| `WP-07` | Agent 07 | Implemented Clinical Crew, full-height Driver map, and 4-field Family view (`MobileWorkspaces.tsx`, `FamilyView.tsx`). |
| `WP-08` | Agent 08 | Implemented Simulation Lab & Performance Lab reading live API/benchmark data (`SimulationLab.tsx`). |
| `WP-09` | Agent 11 | Investigated P3 losses (`faster: 5, lost: 11`), added `P4` escalation policy, updated `BENCHMARK.md` & 4 unit tests. |
| `WP-10` | Agent 14 | Hardened `src/offline.ts`, `public/sw.js`, `public/offline.html`, and `tests/offline.test.ts`. |
| `WP-11` | Integration Owner | Wired `app/page.tsx` & `app/layout.tsx`, fixed CSS Modules purity in `RouteMap.module.css`, verified `CP-01-INTEGRATION`. |
| `WP-12-13` / `WP-12-13B` | Agent 15 (Functional QA) | Ran functional E2E, offline browser, and night QA suites; updated `scripts/offline-conflict.mjs` selectors. |
| `WP-14` | Agent 16 (Visual QA) | Executed Pass 1 across 23 captures; logged 5 P0 and 5 P1 defects in `PASS_1.md`. |
| `WP-15A`–`WP-15D` | Agents 04, 03, 06, 07/08 | Fixed OSM + vector basemap & `mapReady` race (`WP-15A`), subnav contrast & `1366x768` density (`WP-15B`), Desk empty-state/touch targets (`WP-15C`), and Performance Lab `closure-0` & Driver offline badge (`WP-15D`). |
| `WP-15E` | Integration Owner | Verified clean `typecheck`, `npm test` (38/38), and `npm run build` (`CP-02-VISUAL-FIXES`). |
| `WP-15F` | Agent 16 (Visual QA) | Executed Pass 2 across 23 captures (`evidence/night/p2-*.png`); all 11 screens scored `15–16/16` (`PASS_2.md`). |
| `WP-16` | Integration & QA Gate Owner | Ran all 9 sequential gates (`CP-03-FINAL-GATES.md`); 8/9 passed, surfaced Leaflet `_leaflet_pos` error in `offline-conflict.mjs`. |
| `WP-16B` | Agent 04 (Map Fix) | Fixed `_leaflet_pos` unmount/resize race in `components/RouteMap.tsx`; re-verified `typecheck`, `build`, `offline-conflict.mjs`, `e2e`, `npm test` (38/38). |
| `WP-17` | Agent 17 (Documentation & Demo) | Produced final verified handover (`MORNING.md`, `PROGRESS.md`, `NIGHT_LOG.md`, `NEXT_ACTION.md`, `CP-04-FINAL-HANDOVER.md`, `WP-17.md`). |

---

## 6. Repository Reuse and Licensing
Summary from `REUSE_MATRIX.md` and `PROVENANCE.md`:
- **Own Codebase (`private: true`):** Core matching engine (`src/engine.ts`), transactional lifecycle (`src/lifecycle.ts`), SQLite store (`src/store.ts`), API (`src/api.ts`), offline outbox (`src/offline.ts`), Mumbai road graph (`src/roads.ts`), and map (`components/RouteMap.tsx`) are original TypeScript/React implementations.
- **Third-Party Packages (`package.json`):** `next@^16.5.3`, `react@^19.3.1`, `react-dom@^19.3.1`, `leaflet@^1.9.4`, `lucide-react@^1.94.0`, `fake-indexeddb@^6.2.9`, `playwright@^1.66.0`, plus Node 24 built-ins (`node:sqlite`, `node:test`). Zero external routing APIs or LLMs on the live demo path; OSM tiles are attributed (`© OpenStreetMap contributors`) with an offline SVG schematic fallback.
- **7 Audited Reference Repositories:** `AMBUROUTE` (MIT), `SANKET`, `readyroute`, `Golden-Hour--Ambulance-Routing-Application`, `ambulance-dispatch-system`, `green-alert`, and `Hospito` were audited from pinned GitHub commit snapshots in `context/02-PS01-research.md` and **not cloned to disk**. Because 6 of 7 lack a verified project-wide license grant, all patterns were implemented independently in TypeScript with zero copied code or assets.

---

## 7. Architecture Changes
- **Geographical Mumbai Map + Vector Basemap + Offline Fallback:** Replaced the abstract node schematic with Leaflet + OSM tiles layered over a built-in `basemapPane` vector map (`MUMBAI_WATER_FEATURES`, `MUMBAI_NEIGHBORHOODS`, `MUMBAI_ARTERIALS`), with automatic fallback to an explicit labelled SVG schematic when offline or on tile failure, and hardened unmount/resize guards (`disposed`, `isConnected`, `requestAnimationFrame`, `{ animate: false }`).
- **Design System V3:** Added `DESIGN.md`, `components/ui.tsx`, local `leaflet/dist/leaflet.css` import, and `lucide-react` icons; split `components/Panels.tsx` into modular role workspaces (`DispatchWorkspace.tsx`, `DeskWorkspace.tsx`, `MobileWorkspaces.tsx`, `SimulationLab.tsx`, `FamilyView.tsx`).
- **P4 Benchmark Escalation:** Added `escalationCandidates()` in `src/engine.ts` and `INVALID_DEADLINE` validation in `src/lifecycle.ts`, plus `P4` simulation policy in `scripts/benchmark.ts` (`p4Results` / `p4Pairs` in `results/benchmark.json`).
- **5-Role Preservation & Privacy:** Preserved Command/Dispatch, Receiving Desk, Clinical Crew, Driver, and revocable 4-field Family projections (`omitting category`) and human-approved diversion rules.
- **Offline Hardening:** Expanded `src/offline.ts` `cacheView()` allowlist tests, added explicit `VERSION_CONFLICT` / `EPOCH_CONFLICT` inspection reasons, and hardened `public/sw.js` cache cleanup and `public/offline.html` conflict surfacing.

---

## 8. Test Results
All browser gates ran against isolated temporary SQLite databases (leaving `arrival.sqlite` untouched) with `$env:CHROMIUM_PATH = "C:\Users\Intel\AppData\Local\ms-playwright\chromium_headless_shell-1248\chrome-headless-shell-win64\chrome-headless-shell.exe"`.

### WP-16 Sequential 9-Gate Suite (`.orchestration/reports/WP-16.md`)
| # | Command | Exit | Key Observed Output / Counts |
|---|---|---:|---|
| 1 | `npm run typecheck` (`tsc --noEmit`) | `0` | Passed (`3751ms`, 0 errors) |
| 2 | `npm test` (`node --test tests/*.test.ts`) | `0` | **38/38 passed**, 0 failed, 0 skipped (`duration_ms 2228.434`) |
| 3 | `npm run replay` (`node scripts/replay.ts`) | `0` | Passed (`1162ms`); `K → J → B` (`+3`), `J → L → B` (`-5`), `J → C` (`+7`), full `share → ... → handoff` chain |
| 4 | `npm run build` (`next build --webpack`) | `0` | Passed (`15672ms`); Next.js `16.5.3 (webpack)`, `3/3` static pages (`/`, `/_not-found`, `/api`) |
| 5 | `npm run benchmark` (`node scripts/benchmark.ts`) | `0` | Passed (`1947ms`); 20 variant/policy rows, `doubleAllocations: 0`, offline `100` events / `113` attempts / `0` pending / `0` lost |
| 6 | `npm run e2e` (`node scripts/browser.mjs`) | `0` | Passed (`21995ms`); all 11 `OK` steps, offline reload + single delivery, link revoked, 0 page errors, 0 overflow |
| 7 | `node scripts/offline-browser.mjs` | `0` | Passed (`2217ms`); offline shell, route, pending count, reconnect replay verified |
| 8 | `node scripts/offline-conflict.mjs` | `1` | Failed in WP-16 at line 93 (`_leaflet_pos` pageerror) — **fixed and re-verified in WP-16B below** |
| 9 | `node scripts/qa-night.mjs` | `0` | Passed (`34167ms`); all 7 checks passed (`ALL NIGHT QA CHECKS PASSED`) |

### WP-16B Post-Fix Verification (`.orchestration/reports/WP-16B.md`, after final edit to `components/RouteMap.tsx`)
| Command | Exit | Key Observed Output |
|---|---:|---|
| `npm run typecheck` | `0` | Clean (`tsc --noEmit`) |
| `npm run build` | `0` | Clean (`next build --webpack`) |
| `node scripts/offline-conflict.mjs` | `0` | `Offline conflict scenario passed: VERSION_CONFLICT surfaced and 1 pending retained.` |
| `npm run e2e` | `0` | `Browser replay passed. Link revoked, no page errors or horizontal overflow.` |
| `npm test` | `0` | **38/38 passed**, 0 failed, 0 skipped |

---

## 9. Benchmark Results (`WP-09` & `BENCHMARK.md`)
All figures are from `BENCHMARK.md` (100 paired synthetic cases per variant × 5 policies = 2,000 runs). **Zero lives-saved claims are made**; manual call duration is unmodelled.

### Standard Variant (100 paired cases)
| Policy | Handoffs | Unresolved | First Refusal / Reached | Rate | Median min | p90 min | Changes | False Green | Double | Rechecks | p95 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **P0** | 100 | 0 | 17 / 100 | 17% | 18 | 22 | 137 | 4 | 0 | 0 | 0.0741 |
| **P1** | 100 | 0 | 17 / 100 | 17% | 18 | 22 | 92 | 4 | 0 | 0 | 0.0736 |
| **P2** | 90 | 10 | 15 / 90 | 16.67% | 18 | 22 | 35 | 2 | 0 | 0 | 0.3835 |
| **P3** | 79 | 21 | 13 / 80 | 16.25% | 18 | 21 | 37 | 3 | 0 | 10 | 0.1001 |
| **P4** | 91 | 9 | 13 / 92 | 14.13% | 18 | 21 | 58 | 3 | 0 | 64 | 0.0922 |

### Sensitivity Variants (100 paired cases each)
- **`unreliable` (34% hidden loss):** P0 `87` handoffs (`27%` refusal), P1 `87` (`27%`), P2 `79` (`27.78%`), P3 `68` (`27.5%`, `16` false greens), **P4 `77`** (`28.26%` refusal, `18` false greens, `65` rechecks).
- **`short` (−4 min horizon):** P0 `100` (`17%`), P1 `100` (`17%`), P2 `90` (`16.67%`), P3 `80` (`0%` refusal, `0` false greens), **P4 `92`** (`0%` refusal, `0` false greens, `53` rechecks).
- **`long` (+6 min horizon):** P0 `100` (`17%`), P1 `100` (`17%`), P2 `90` (`16.67%`), P3 `90` (`16.67%`), **P4 `97`** (`15.46%` refusal, `5` false greens, `55` rechecks).

### Key Tradeoffs
- **P3 vs P2 (`standard`):** P3 was faster in 5 (`closure-0/3/4/5/7`), tied in 74, slower in 0, and lost 11 (`peak-0..9` + `closure-8`).
- **P4 vs P3 (`standard`):** P4 gained 12 completions (`feed loss-0/1/2/4/5/6/7`, `peak-2/3/4/6/7`), lost 0, and left 9 unresolved (`feed loss-3/8/9`, `peak-0/1/5/8/9`, `closure-8` where both B and C declined extension under the 35% keyed draw).
- **Overhead & Negative Results:** P4 increases coordination overhead (`64` rechecks and `58` proposal changes vs `10` and `37` for P3 in `standard`). Under `unreliable`, P4's refusal rate (`28.26%`) and false greens (`18`) are slightly higher than P3 (`27.5%`, `16`) because P4 attempts `feed loss` cases where hidden admissions occur.

---

## 10. Desktop and Mobile Screenshots (`evidence/night/p2-*.png`)
Visual QA Pass 2 (`.orchestration/visual-qa/PASS_2.md`) captured **23 screenshots** across `1920x1080`, `1440x900`, `1366x768`, `390x844`, and `320x568` with **0 horizontal overflow**, **0 page errors**, **0 clipped tables/headings**, and **all P0/P1 screens scoring 15–16/16**:
- **Desktop Command Centre (`15/16`):** `p2-command-1920x1080-initial.png`, `p2-command-1440x900-initial.png`, `p2-command-1366x768-initial.png`, `p2-command-1366x768-accepted.png`, `p2-command-1366x768-breached.png`, `p2-command-1366x768-recovered.png`, `p2-command-1366x768-schematic.png`.
- **Desktop Ops & Labs (`1366x768`):** `p2-incidents-1366x768.png` (`15/16`), `p2-network-1366x768.png` (`15/16`), `p2-fleet-1366x768.png` (`15/16`), `p2-audit-1366x768.png` (`15/16`), `p2-simulation-1366x768.png` (`16/16`), `p2-performance-1366x768.png` (`15/16`).
- **Receiving Desk:** `p2-desk-active-1366x768.png` (`16/16`), `p2-desk-empty-1366x768.png`, `p2-desk-mobile-390x844.png`.
- **Mobile Crew, Driver & Family (`390x844` & `320x568`):** `p2-crew-390x844.png` (`16/16`), `p2-crew-320x568.png`, `p2-driver-390x844.png` (`15/16`), `p2-driver-320x568.png`, `p2-driver-offline-390x844.png`, `p2-family-390x844.png` (`16/16`), `p2-family-320x568.png`.

---

## 11. Known Limitations
- **Simulated Positions & Clocks:** Road speeds, Mumbai corridor positions, and the simulation clock are synthetic (`src/roads.ts`, `src/seed.ts`); there is no live GPS, live hospital feed, or real-world travel-time calibration.
- **Demo Role Switching & Auth:** All 5 roles are caller-selectable URL/UI views for local demonstration with no real authentication or partner messaging.
- **Headless Browser Path:** Automated browser suites used local Playwright headless shell 1248 via `$env:CHROMIUM_PATH` (`C:\Users\Intel\AppData\Local\ms-playwright\chromium_headless_shell-1248\chrome-headless-shell-win64\chrome-headless-shell.exe`) rather than downloading a new browser binary.
- **Offline Conflict Resolution:** Conflicting offline heads (`VERSION_CONFLICT` / `EPOCH_CONFLICT`) are intentionally surfaced read-only and retained for manual dispatch coordination (no silent discard or auto-rebase).
- **Missing `.pptx` Template:** Official Singularity 2.0 `.pptx` template is not in the workspace.

---

## 12. Exact Launch Commands (Node 24)
For production build & local demo:
```powershell
npm run build
npm start
```
Or for local development:
```powershell
npm run dev
```
Open in browser (`127.0.0.1:3000`):
- Command Centre (Dispatch): `http://127.0.0.1:3000/`
- Receiving Desk (Hospital B): `http://127.0.0.1:3000/?role=desk&facility=B`
- Clinical Crew: `http://127.0.0.1:3000/?role=crew`
- Driver: `http://127.0.0.1:3000/?role=driver`
- Simulation & Performance Lab: `http://127.0.0.1:3000/?role=simulation`

---

## 13. Three-Minute Judge Demonstration Walkthrough
1. **Dispatch & `+3` Acceptance (0:00–0:45):** Open Command Centre (`/`). Show the Mumbai corridor Leaflet map, `A · BKC` / `B · Sion` / `C · Chembur` readiness, and **Approve & Pre-Alert (B)** (`+3 min` margin on `K → J → B`, latest `13` vs coverage `16`). Open Receiving Desk (`?role=desk&facility=B`) to show desk acceptance and local prep checklist.
2. **Breach `−5` & Human-Approved `+7` Diversion (0:45–1:30):** Advance/trigger the flood closure on `J → B` (`J → L → B`, latest `21`, margin `−5` breach). Show the Arrival Window timeline breach marker, then approve the human-confirmed diversion to `C · Chembur` (`J → C`, latest `18`, margin `+7`).
3. **Crew Offline Recovery (1:30–2:05):** Open Driver/Crew (`?role=driver` or `?role=crew`), toggle offline mode to demonstrate the labelled Mumbai SVG schematic fallback, queue a position update (`QUEUED (OFFLINE)`), and reconnect to show single-delivery replay without duplicate claims.
4. **Family 4-Field Privacy (2:05–2:30):** Share and open the revocable Family link (`?token=...`), highlighting the strict 4-field projection (omitting clinical category/requirements), then revoke the token to show immediate access denial.
5. **Simulation & Performance Lab (2:30–3:00):** Open `?role=simulation` → Performance & Benchmark Lab to show live `results/benchmark.json` data comparing `P0`–`P4` (`P3: 79`, `P4: 91`, `0` double allocations, `100` offline events / `0` lost).

---

## 14. Next Recommended Improvements
1. Assemble the official Singularity 2.0 `.pptx` deck using `MORNING.md` metrics and `evidence/night/p2-*.png` captures once the template is provided.
2. Tighten `1366x768` Command Centre vertical spacing slightly so the Arrival Window timeline bar sits cleanly above the `768px` fold (`P0-3`), and deduplicate the `Next:` route label on mobile Driver (`P1-3e`).
3. If moving beyond Round Zero to a live pilot, swap `src/roads.ts` / `src/seed.ts` for a frozen external route provider behind `src/store.ts` while preserving DPDP 4-field allowlists and human-approved diversion gates.
