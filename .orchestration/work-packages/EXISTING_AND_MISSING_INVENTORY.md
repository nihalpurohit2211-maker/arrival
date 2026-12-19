# Existing vs Missing / Gap Inventory — Arrival Window

Inspected on 2026-12-18 against `ARRIVAL_WINDOW_FINAL_EXECUTION.txt`, `package.json`, `src/`, `app/`, `components/`, `migrations/`, `scripts/`, and `tests/`.

## 1. Existing & Verified Baseline (MUST PRESERVE)
1. **Backend & Data Contracts (`src/domain.ts`, `src/view.ts`, `src/api.ts`, `src/store.ts`, `src/lifecycle.ts`, `src/engine.ts`, `src/roads.ts`, `src/seed.ts`, `migrations/001.sql`)**:
   - Node 24 built-in SQLite (`Store`) with `migrations/001.sql`, WAL mode, `BEGIN IMMEDIATE` serialization, idempotency `receipts`, `claims` unique active index, `events` audit log, HMAC-SHA256 `links` for family tokens.
   - Pure `decide()` and `arrivalWindow()` in `src/engine.ts` with hard capability/freshness gates, gross/net capacity accounting, `max(latest, preparedAt) + handover` ranking, and `+3 / -5 / +7` arithmetic.
   - `apply()` in `src/lifecycle.ts` supporting all 22 command types (`create`, `approve`, `ack`, `accept`, `decline`, `withdraw`, `reconfirm`, `arrive`, `refuse`, `handoff`, `cancel`, `needs`, `position`, `readiness`, `travel`, `advance`, `flood`, `road`, `peak`, `reset`, `share`, `revoke`).
   - `src/api.ts` role projections (`dispatch`, `desk`, `crew`, `driver`, `simulation`, plus 4-field `Family` token endpoint and `?benchmark=1`).
   - `npm run typecheck` and `npm test` (33/33 tests passing, including 20 two-connection SQLite races, rollback, lifecycle, API, offline, and ReplayControls).
2. **Offline Queue & Service Worker (`src/offline.ts`, `public/sw.js`, `public/offline.html`)**:
   - IndexedDB `arrival-window-mobile-v1` FIFO queue for `crew`/`driver` `position` and `arrive` commands, `inspectPending()`, `cacheView()` allowlist, `readCache()`, `replay()`, and read-only SW fallback.
3. **Existing UI Components (`app/page.tsx`, `components/*.tsx`)**:
   - `app/page.tsx`: URL query parsing, 2s polling, `send()` command envelope, offline/sync tracking, role routing.
   - `components/DispatchWorkspace.tsx`: Command, Incidents, Network, Fleet sub-tabs, `NeedsPanel` with 20 grouped/searchable codes (`components/resources.ts`), `DetailDrawer` for Audit/Claims/Requirements/Controls.
   - `components/DeskWorkspace.tsx`: Scoped facility selector (A/B/C), incoming alert card, ack/accept/extend/decline/withdraw/refuse, local prep checklist, readiness editor.
   - `components/MobileWorkspaces.tsx`: Driver & Crew mobile views + `OfflineInspector`.
   - `components/FamilyView.tsx`: 4-field token-only tracking view.
   - `components/SimulationLab.tsx` & `components/ReplayControls.tsx`: Scenario presets, 6s play/pause rehearsal, road/clock/flood controls, Performance Lab reading `/api?benchmark=1`.
   - `components/ui.tsx`: `Status`, `SourceAge`, `Metric`, `ActionBar`, `DataTable`, `EmptyState`, `ErrorState`, `Timeline`, `MapLegend`, `DetailDrawer`.

## 2. Missing, Broken, or Incomplete vs V3 Delivery Order

### A. Package & Dependency Gaps (`package.json`)
- **Missing `leaflet` + `@types/leaflet` (or `maplibre-gl`)**: Required by V3 ("Mapping is a hard gate, not cosmetic: Use Leaflet or MapLibre and a lawful geographic basemap with attribution"). Currently `RouteMap.tsx` is an inline SVG schematic only.
- **Missing `lucide-react`**: Required by V3 ("Use Lucide icons"). Currently `shared.tsx` uses inline SVG paths and `ui.tsx` uses Unicode glyphs (`✓ ● ▲ ✕ ○`).
- **Chromium binary**: `playwright` (`^1.66.0`) is in `devDependencies`, but local Chromium availability (`CHROMIUM_PATH` or `npx playwright install chromium`) must be verified for Gate B/G visual QA.

### B. Mapping & GIS Gaps (`components/RouteMap.tsx`, `src/roads.ts`)
- **GAP-MAP-01**: Primary map is an abstract SVG schematic (`MUMBAI_NODES` in `RouteMap.tsx`), not a Leaflet/MapLibre geographic Mumbai basemap (Kurla / BKC / Sion / Chembur / LBS Marg) with lawful attribution, zoom/pan/fit-bounds, and offline schematic fallback toggle.
- **GAP-MAP-02**: Driver view needs a full-height navigation-style geographic map with prominent next simulated segment, remaining ETA, closure warning, and offline age.
- **GAP-MAP-03**: Fleet view needs multi-vehicle markers on the geographic map (from actual `casesSummary` records, e.g., `race` scenario with `aw01` / `aw02`) and click-to-focus.

### C. UI, Visual Hierarchy & Page-Specific Gaps
- **GAP-UI-01 (Lucide & Design Polish)**: Replace Unicode status glyphs and raw nav SVG paths with `lucide-react` icons; audit `1366x768`, `1440x900`, `1920x1080`, `390x844`, `320x568` against V3 layout contract (56px header, 208–224px rail, >=300px map height, zero competing scrollbars, zero horizontal overflow).
- **GAP-UI-02 (Command Centre)**: Ensure single primary context action, candidate click-to-preview route without mutating assignment, prior-ETA ghost overlay on `Timeline` after flood/detour, and clean separation of primary decision vs drawers.
- **GAP-UI-03 (Incident Management & Audit)**: Verify searchable case table, completed/cancelled filter, synthetic case creation validation, and dedicated read-only **Audit & Evidence** view/drawer with event-type filter, rejected/conflict visibility, and sanitized synthetic JSON export.
- **GAP-UI-04 (Hospital Network)**: Ensure capability/freshness/eligibility filters, explicit gross vs reserved vs effective vs unknown matrix, facility detail drawer with observation history/claims, and call-to-verify action (explicitly operator-logged, not real telephony).
- **GAP-UI-05 (Receiving Desk)**: Ensure left-queue / center-case / right-readiness-drawer layout, explicit local-only checklist disclaimer, and clear empty-queue readiness overview.
- **GAP-UI-06 (Clinical Crew & Driver)**: Crew must not show all 20 checkboxes permanently (collapsible/searchable drawer or toggleable requirement editor while keeping selected summary prominent); Driver must have full-height map + large stationary controls.
- **GAP-UI-07 (Simulation Lab)**: Expand scenario library UI to compose all V3 scenarios (including waterlogging, withdrawal, refusal, silence/timeout, stale/unknown feeds, extension, offline) via real API events/resets, with expected-vs-observed comparison.

### D. Engine, Benchmark & Verification Gaps
- **GAP-ENG-01 (Proactive Verification / Escalation)**: Evaluate explicit operator-reported manual call verification / escalation workflow (`call` or structured verification) if safely implementable without breaking P0–P3 contracts or 33 existing tests.
- **GAP-BEN-01 (Optional P4 Policy)**: `scripts/benchmark.ts` currently benchmarks P0–P3 (P2 90/100, P3 79/100). V3 asks to investigate a separately named `P4` policy (proactive verification, explicit manual resolution, current-position backup) under identical tapes/privileges, reporting tradeoffs honestly.
- **GAP-QA-01 (Visual Review Loop & Handover)**: Must capture fresh Chromium screenshots in `evidence/night/` across all 5 viewports and states, score >=13/16 on P0 pages, and update `NIGHT_LOG.md`, `DESIGN.md`, `NEXT_ACTION.md`, `MORNING.md`, `PROGRESS.md`.
