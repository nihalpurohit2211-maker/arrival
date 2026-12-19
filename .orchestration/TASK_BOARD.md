# TASK_BOARD.md — Arrival Window

| Task ID | Priority | Dependencies | Assigned Agent | Status | Verification Requirement |
|---|---|---|---|---|---|
| T-01 | P0 | None | Agent 01 (spec-architect) | DONE | Work packages + contracts saved to `.orchestration/work-packages/` and report in `.orchestration/reports/T-01.md` |
| T-02 | P0 | None | Agent 02 (repo-researcher) | DONE | `REUSE_MATRIX.md`, `PROVENANCE.md` updated, report in `.orchestration/reports/T-02.md` |
| T-03 | P0 | None | Agent 15 (self) | DONE | Baseline test suite & build status recorded in `.orchestration/reports/T-03.md` |
| WP-03 | P0 | T-01 | Agent 03 (self) | DONE | `leaflet`/`lucide-react` installed, `ui.tsx`/`shared.tsx`/`style.css`/`DESIGN.md` updated, `typecheck` passes |
| WP-09 | P1 | T-01 | Agent 11 (self) | DONE | `P4` benchmark & escalation tests pass (38/38), `BENCHMARK.md` & `results/benchmark.*` updated |
| WP-10 | P1 | T-01 | Agent 14 (self) | DONE | `tests/offline.test.ts` & `typecheck` pass (34/34), `sw.js`/`offline.html` hardened |
| WP-04 | P0 | WP-03 | Agent 04 (self) | DONE | Leaflet Mumbai map + offline SVG fallback, `typecheck` passes |
| WP-05 | P0 | WP-03 | Agent 05 (self) | DONE | Command Centre, Incidents, Network, Fleet, Audit UI, `typecheck` passes |
| WP-06 | P0 | WP-03 | Agent 06 (self) | DONE | Receiving Desk 3-zone workstation + 409 handling, `typecheck` passes |
| WP-07 | P0 | WP-03 | Agent 07 (self) | DONE | Crew, Driver full-height map, Family 4-field view, `MobileWorkspaces` & `FamilyView` 0 TS errors |
| WP-08 | P1 | WP-03 | Agent 08 (self) | DONE | Simulation Lab + Performance Lab reading real API/benchmark, `typecheck` & replay-controls pass |
| WP-11 | P0 | WP-03..WP-10 | Integration Owner (self) | DONE | `app/page.tsx` & shell wired, `typecheck`, `npm test`, `npm run replay`, `npm run build` all pass |
| WP-12-13 | P0 | WP-11 | Agent 15 Functional QA (self) | DONE | `e2e`, `offline-browser`, `qa-night`, `npm test` (38/38), `replay` pass; `offline-conflict.mjs` selector update split to `WP-12-13B` |
| WP-12-13B | P0 | WP-12-13 | Agent 15 (self) | DONE | `scripts/offline-conflict.mjs` updated & passed |
| WP-15E | P0 | WP-15A..D | Integration Owner (self) | DONE | `typecheck`, `npm test` (38/38), `npm run build` pass + `CP-02-VISUAL-FIXES` |
| WP-15F | P0 | WP-15E | Agent 16 Visual QA (self) | DONE | Pass 2 PASS: all P0 pages 15-16/16, 0 overflow, 0 page errors, 23 screenshots in `evidence/night/p2-*.png` |
| WP-16 | P0 | WP-15F | Integration & QA Gate Owner (self) | DONE | 8/9 gates passed; caught Leaflet `_leaflet_pos` unmount/resize error in `offline-conflict.mjs` |
| WP-16B | P0 | WP-16 | Agent 04 Map Fix (self) | DONE | Leaflet `_leaflet_pos` fixed in `RouteMap.tsx`; `typecheck`, `build`, `offline-conflict.mjs`, `e2e`, `npm test` (38/38) pass |
| WP-17 | P0 | WP-16B | Agent 17 Documentation & Demo (self) | DONE | `MORNING.md`, `PROGRESS.md`, `NIGHT_LOG.md`, `NEXT_ACTION.md`, `CP-04-FINAL-HANDOVER.md` written from verified evidence |
| WP-14 | P0 | WP-11 | Agent 16 Visual QA (self) | DONE | Pass 1 complete: 23 screenshots in `evidence/night/`, 5 P0 + 5 P1 defects logged in `.orchestration/visual-qa/PASS_1.md` |
| WP-15A | P0 | WP-14 | Agent 04 (self) | DONE | OSM + Mumbai vector basemap, `mapReady`/`ResizeObserver` overlay fix, label padding, `>=44px` zoom, `typecheck` passes |
| WP-15B | P0 | WP-14 | Agent 03 (self) | DONE | Subnav contrast, `1366x768` above-the-fold, `.network-grid`, form/checkbox/touch fixes in `app/style.css` |
| WP-15C | P1 | WP-14 | Agent 06 (self) | DONE | Desk empty-state text & checklist touch targets fixed in `DeskWorkspace.tsx`, `typecheck` passes |
| WP-15D | P1 | WP-14 | Agent 07/08 (self) | DONE | `closure-0` trace & `NETWORK_UNAVAILABLE` offline badge fixed, `typecheck` passes |
