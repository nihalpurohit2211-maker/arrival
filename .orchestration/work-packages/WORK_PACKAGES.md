# Work Packages (WP-03 through WP-17) — Arrival Window

All work packages respect strict file ownership so Phase B & Phase C agents can execute in parallel without merge conflicts. Integration Owner merges `package.json`, `src/domain.ts`, `src/view.ts`, `src/api.ts`, and `app/page.tsx`.

## Dependency Graph
- **Phase A (Complete)**: `T-01` (Spec/Contracts), `T-02` (Reuse/Provenance), `T-03` (Baseline Verification).
- **Phase B (Parallel Core)**:
  - `WP-03` (Dependencies & Design Tokens/Icons) ──► unlocks `WP-04`, `WP-05`, `WP-06`, `WP-07`, `WP-08`, `WP-09`.
  - `WP-04` (Geographic Mumbai Map: Leaflet + Offline Fallback) [parallel after WP-03].
  - `WP-05` (Command Centre, Incidents, Network, Fleet & Audit UI) [parallel after WP-03/04].
  - `WP-06` (Receiving Desk Workstation) [parallel after WP-03].
  - `WP-07` (Clinical Crew, Driver & Family Views) [parallel after WP-03/04].
  - `WP-08` (Simulation Lab & Performance Lab UI) [parallel after WP-03/04].
  - `WP-09` (Engine Escalation & Benchmark P4 Investigation) [independent backend/scripts].
  - `WP-10` (Offline Recovery & Conflict Inspector Hardening) [independent `src/offline.ts`].
- **Phase C (Integration, QA & Handover)**:
  - `WP-11` (Integration Merge & Shell Wiring in `app/page.tsx`) [depends on WP-03..10].
  - `WP-12` (Functional & Regression Test Expansion) [depends on WP-11].
  - `WP-13` (Browser E2E & Offline Conflict Verification) [depends on WP-11].
  - `WP-14` (Visual Review Loop Pass 1 — 5 Viewports + Scoring) [depends on WP-11].
  - `WP-15` (Visual Defect Fixes & Review Loop Pass 2) [depends on WP-14].
  - `WP-16` (Full Gate Verification: typecheck, test, replay, build, benchmark, e2e, offline) [depends on WP-15].
  - `WP-17` (Morning Handover & Evidence Packaging) [depends on WP-16].

---

## Detailed Work Packages

### WP-03: Package Dependencies, Design System & Lucide Icons
- **Owner**: Integration Owner + Design System Agent
- **Files Owned**: `package.json`, `package-lock.json`, `components/ui.tsx`, `components/shared.tsx`, `app/style.css`, `DESIGN.md`
- **Scope**: Install `leaflet`, `@types/leaflet`, and `lucide-react` (verify local npm install). Replace raw inline SVG nav icons in `shared.tsx` and Unicode status glyphs in `ui.tsx` with `lucide-react`. Refine `app/style.css` tokens (`#F4F6F8`, `#142335`, `#087F82`, `tabular-nums`, 56px header, 208–224px rail, >=44px mobile touch targets).
- **Acceptance Criteria**: `npm run typecheck` passes; no remote font/CSS CDNs; contrast >=4.5:1; zero horizontal overflow.

### WP-04: Geographic Mumbai Map (Leaflet + Offline Schematic Fallback)
- **Owner**: Map & GIS Agent
- **Files Owned**: `components/RouteMap.tsx`, `components/RouteMap.module.css`, `components/mapGeometry.ts` (new)
- **Scope**: Implement Leaflet geographic basemap centered on Kurla / BKC / Sion / Chembur / LBS Marg with lawful attribution, zoom/fit controls, ambulance marker, hospital markers, selected route, alternative route, and closed/flooded edges keyed strictly to `src/roads.ts` edge/node IDs. Include multi-vehicle marker support for Fleet (`casesSummary`) and an explicit labelled SVG schematic fallback when offline/tiles unavailable.
- **Acceptance Criteria**: Map renders >=300px height on desktop, full-height option on Driver; clicking candidate previews route without mutating assignment; offline fallback works with zero network.

### WP-05: Command Centre, Incidents, Hospital Network, Fleet & Audit UI
- **Owner**: Dispatch & Ops Agent
- **Files Owned**: `components/DispatchWorkspace.tsx`, `components/resources.ts`
- **Scope**:
  - **Command Centre**: 70–100px case summary, ~60/40 map/ranked options split, single primary context action, integrated `Timeline` with prior-ETA ghost band and `+3 / -5 / +7` labels, contextual `DetailDrawer` (Audit, Claims, Requirements, Case Controls, Family Link).
  - **Incidents**: Searchable case table, completed/cancelled filter, synthetic case creation with server validation.
  - **Hospital Network**: Capability/freshness/eligibility filters, gross vs reserved vs effective vs unknown matrix, facility detail drawer, operator-logged call-to-verify cue.
  - **Fleet**: Multi-vehicle table + map focus from actual `casesSummary` records.
  - **Audit & Evidence**: Chronological filterable event table, conflict/rejection visibility, sanitized synthetic JSON export.
- **Acceptance Criteria**: All 1366x768 elements visible above fold; candidate click previews; explicit approval persists; no fake counts.

### WP-06: Receiving Desk Workstation
- **Owner**: Hospital Desk Agent
- **Files Owned**: `components/DeskWorkspace.tsx`
- **Scope**: Facility header (readiness + queue count), left incoming queue / empty-state readiness overview, center active alert card (ETA band, coded needs, receipt status, local-only prep checklist with explicit disclaimer, IST deadline, ack/accept/extend/decline/withdraw/refuse), right readiness summary + focused edit drawer. Surface 409 conflicts clearly without auto-retry.
- **Acceptance Criteria**: Scoped strictly to own facility; receipt never implies acceptance; simultaneous last-slot conflict surfaces clearly.

### WP-07: Clinical Crew, Driver & Family Views
- **Owner**: Mobile Roles Agent
- **Files Owned**: `components/MobileWorkspaces.tsx`, `components/FamilyView.tsx`
- **Scope**:
  - **Clinical Crew**: Mobile-first assignment & destination first, hospital response & ETA next, selected requirements summary + collapsible/searchable 20-code editor (not permanently showing all 20 checkboxes), contextual position/arrive/handoff actions, `OfflineInspector`. Sensible max-width on desktop preview.
  - **Driver**: Full-height navigation-style `RouteMap`, prominent approved destination, next simulated segment, ETA, closure warning, large (>=44px) stationary controls, "Simulated — not live navigation" label, zero clinical/ranking/audit fields.
  - **Family**: Standalone token-only mobile view consuming strictly `{ destination, eta, status, updatedAt }`, clear milestones, destination-change/under-review explanation, graceful expiry/revocation/offline state.
- **Acceptance Criteria**: Zero horizontal scroll at 390x844 and 320x568; family payload verified to contain only 4 fields.

### WP-08: Simulation Lab & Performance Lab UI
- **Owner**: Labs Agent
- **Files Owned**: `components/SimulationLab.tsx`, `components/ReplayControls.tsx`
- **Scope**:
  - **Simulation Lab**: Scenario library covering normal, nearest ready, missing feeds, blocked roads, race, peak, waterlogging, withdrawal, refusal, silence/timeout, stale observation, extension, offline; guided canonical replay + 6s play/pause `ReplayControls`; expected vs observed outcomes; confirmation on destructive reset.
  - **Performance Lab**: Reads `/api?benchmark=1` (`results/benchmark.json`); policy comparison table (P0–P3 + optional P4), paired trace drilldown, sensitivity variants, honest methodology/limitations, zero fabricated numbers.
- **Acceptance Criteria**: Guided steps invoke real API; no fake client-only success.

### WP-09: Engine Escalation & Benchmark P4 Investigation
- **Owner**: Engine & Benchmark Agent
- **Files Owned**: `src/engine.ts`, `src/lifecycle.ts`, `scripts/benchmark.ts`, `tests/engine.test.ts`, `tests/lifecycle.test.ts`
- **Scope**: Preserve P0–P3 and all 33 baseline tests. Investigate separately named `P4` policy in `scripts/benchmark.ts` (proactive verification, explicit manual resolution, current-position backup) under identical seeds/tapes/privileges. Report tradeoffs honestly in `BENCHMARK.md` and `results/benchmark.{json,csv}`.
- **Acceptance Criteria**: `npm test` and `npm run benchmark` pass; P0–P3 numbers preserved; no lives-saved claims.

### WP-10: Offline Recovery & Conflict Hardening
- **Owner**: Offline Agent
- **Files Owned**: `src/offline.ts`, `public/sw.js`, `public/offline.html`, `tests/offline.test.ts`
- **Scope**: Preserve IndexedDB FIFO queue, `inspectPending()`, `cacheView()` allowlist (no clinical/family data), and SW read-only fallback. Ensure stale head blocks replay with clear expected vs server version reason and no silent discard.
- **Acceptance Criteria**: `tests/offline.test.ts` passes; `node scripts/offline-browser.mjs` and `scripts/offline-conflict.mjs` pass.

### WP-11: Integration Merge & Shell Wiring
- **Owner**: Integration Owner
- **Files Owned**: `app/page.tsx`, `app/layout.tsx`, `src/api.ts`, `src/domain.ts`, `src/view.ts`
- **Scope**: Wire all updated components into `app/page.tsx`, verify role projections and `Panels.tsx` compatibility, resolve any prop/type mismatches, run `npm run typecheck` and `npm run build`.

### WP-12 & WP-13: Regression Tests, E2E & Offline Browser Verification
- **Owner**: QA Agent
- **Files Owned**: `tests/api.test.ts`, `tests/race.test.ts`, `scripts/browser.mjs`, `scripts/qa-night.mjs`
- **Scope**: Update selectors if UI labels changed (never weaken assertions); verify `+3 / -5 / +7`, B extension, nearest-ready, all-unknown, blocked, refusal at door, late acceptance, 20-pair race, family revocation, offline reload/replay/conflict.

### WP-14 & WP-15: Mandatory Visual Review Loop (Pass 1 & Pass 2)
- **Owner**: QA Agent + Design/UI Owners
- **Files Owned**: `evidence/night/*.png` (never overwrite `evidence/*.png`), defect fixes in respective `components/*.tsx` / `app/style.css`
- **Scope**: Capture Chromium screenshots at `1366x768`, `1440x900`, `1920x1080`, `390x844`, `320x568` across initial, accepted, breached, recovered, empty, offline, and error states. Score each P0 page 0–2 across 8 criteria (require >=13/16, no zeros). Fix defects and re-capture Pass 2.

### WP-16 & WP-17: Final Verification Gates & Morning Handover
- **Owner**: Integration Owner + Documentation Agent
- **Files Owned**: `NIGHT_LOG.md`, `MORNING.md`, `PROGRESS.md`, `NEXT_ACTION.md`, `API.md`, `ARCHITECTURE.md`
- **Scope**: Run full gate suite (`npm run verify`, `npm run benchmark`, `npm run e2e`, `node scripts/offline-browser.mjs`, `node scripts/offline-conflict.mjs`, `node scripts/qa-night.mjs`) on isolated DBs. Stop all test servers cleanly. Write `MORNING.md` with 3-minute judge walkthrough, completion matrix, exact commands/exit codes, and launch instructions.
