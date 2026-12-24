# Arrival Window — Agent Transfer File

**Last updated:** 2026-12-20  
**Project:** Arrival Window — Singularity 2.0 PS-01 (*Golden-Hour Ambulance Routing & Hospital Pre-Alert, Mumbai*)  
**Workspace path:** `C:\Users\Intel\Desktop\projects\singularity\arrival` *(renamed from `Arrival-Window` — always use `arrival`)*  
**GitHub:** `https://github.com/nihalpurohit2211-maker/arrival` (`master`, last pushed commit `114ffd1`)  
**Stack:** Node 24 LTS (`node:sqlite` + native TS stripping), Next.js 16.5.3 (webpack), React 19.3.1, TypeScript, Playwright

---

## 1. Current State (Exact)

### Committed & Pushed (`origin/master` @ `114ffd1`)
- **Waves 3–5:**
  - Calm Ivory Atlas map + `Schematic` 16-edge directed view, fixed `LBS Marg`/`D · Parel` clipping & Simulation Lab `0px` map collapse (`components/RouteMap.tsx`, `components/mapCorridor.ts`).
  - Dispatch `BREACH` `409` fix, honest `phoneConfirm` copy + resync, risk-sorted multi-case watchlist (`cases` scoped strictly to `dispatch` in `src/api.ts`), `Desk D` scenario guard, Desk `resource` clamping + embedded `WindowBar` (`components/DispatchWorkspace.tsx`, `components/DeskWorkspace.tsx`).
  - `/api/benchmark` read-only summary endpoint (`app/api/benchmark/route.ts`) + `BenchmarkPanel.tsx` (`Controls | Evidence & Benchmark`, 2×2 P0–P3 charts, executive verdict banner, honest P2/P3 trade-offs) + 5 always-on live safety invariants (`components/Panels.tsx`).
  - Deep-forest `#0F2F2E` topbar with pulsing live dot & amber `Simulated · Local` pill (`app/style.css`), 4-pill provenance micro-strip, 10-second Desk `− / +` steppers & `ON / OFF` capability toggles.
  - Stopped infinite 404 polling on invalid family tokens (`app/page.tsx`), humanized audit/invariant copy (`components/AuditTimeline.tsx`), dynamic `DemoDirector` deadlines + `Alt branch: B extends to 17:23` (`components/DemoDirector.tsx`).
- **Wave 6 (`fb1e5c3`):**
  - Read-only ODbL-attributed OSM/BMC civic context layer (`src/mumbaiContext.ts` — 10 real OSM Mumbai hospital locations + 4 static BMC chronic waterlogging hotspots, `OSM` map toggle, `© OpenStreetMap contributors`, zero live capacity claims).
  - Full Care-First Emergency Handoff Summary Card (`components/MobileWorkspaces.tsx`), live `⚡ 2 units contending for B` claim contention banner + amber `MH-02` unit marker, and standalone offline `docs/architecture.html`.
- **Wave 7 (`114ffd1`):**
  - Stable 5-role left sidebar (`ALL_ROLES` pinned in `components/shared.tsx` so icons never disappear or jump on role switch).
  - Restored full-bleed aerial Mumbai opening + zoom-descent + upgraded ambulance scene in `components/HomeStory.tsx` (`▶ Watch 12s scene` auto-play).

### Local Uncommitted Changes (Ivory Atlas v2 UI Upgrade — Ready for Review/Commit)
Do **not** discard these uncommitted files — they are verified locally and documented in `UI_UPGRADE_REPORT.md`:
- **Modified (10):** `app/style.css`, `components/DemoDirector.tsx`, `components/DeskWorkspace.tsx`, `components/DispatchWorkspace.tsx`, `components/HomeStory.tsx`, `components/RouteMap.tsx`, `components/WindowBar.tsx`, `components/mapCorridor.ts`, `components/shared.tsx`, `src/mumbaiContext.ts`.
- **Added (17):** `UI_UPGRADE_REPORT.md` + 16 local WebP assets in `public/assets/` (`635.1 KB` total: `hero-aerial-v2.webp`, `mumbai-ivory-map-v2.webp`, `amb-ne/se/sw/nw.webp`, `hosp-a/b/c/d.webp`, `cloud-left/right/wisp.webp`, `flood-wash.webp`, `empty-desk.webp`, `family-plate.webp`).
- **Scratch/local dirs (do NOT commit):** `artifacts/claude-pack/`, `artifacts/crawl-fix/`, `artifacts/ui-upgrade/`, `arrival.sqlite*`, `node_modules/`, `.next/`.

### Key Reference Files Created Earlier
- `UI_UPGRADE_REPORT.md` — concise summary of Ivory Atlas v2 edits, assets, and exact verification numbers.
- `docs/architecture.html` — standalone offline interactive architecture brief for judges.
- `C:\Users\Intel\Desktop\projects\singularity\arrival-claude-review-pack.zip` — `17.43 MB` CRC-verified Claude review bundle (90 files).

---

## 2. Verified Baseline Output (Latest Run — Ivory Atlas v2)

| Check | Result |
|---|---|
| `npm run verify` | **EXIT 0** — **42/42** unit tests (incl. 20 concurrent race tests & `tests/wave3.test.ts`), replay `+3 / −5 / +7`, clean `tsc --noEmit` & webpack build |
| `npm run replay` (run twice) | **EXIT 0** both times — identical `K → J → B` (`+3`), `J → L → B` (`−5`), `J → C` (`+7`) |
| `npm run e2e` (`scripts/browser.mjs`) | **EXIT 0** — full canonical flow, family link revocation, offline reload replay |
| `node scripts/offline-browser.mjs` | **EXIT 0** |
| `node artifacts/crawl-fix/full-crawl.mjs` | **EXIT 0** — 43/43 screenshots, `pageErrors: 0`, `failedRequests: 0`, `externalRequests: 0`, `overflows: []`, `brokenImages: []`, `duplicateH1: []`, `clippedButtons: []`, `svgOutOfBounds: []`, `collapsedMaps: []`, `functionalChecks: 9/9`, `consoleErrors: 2` (only intentional 404 probes: `deskD` in 3-facility mode + 1 non-polling invalid family token) |

*(Note: Live server may or may not still be running on `http://127.0.0.1:3000`; check before starting a new one.)*

---

## 3. Exact Commands

```powershell
# Run from C:\Users\Intel\Desktop\projects\singularity\arrival
npm run verify
npm run replay

# Browser E2E & offline check (Windows Chrome path)
$env:CHROMIUM_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npm run e2e
node scripts/offline-browser.mjs

# Full 43-state Playwright crawl (uses temp AW_DB, never overwrites arrival.sqlite)
node artifacts/crawl-fix/full-crawl.mjs

# Start production server on localhost:3000
npm start
# Open http://127.0.0.1:3000/  (or /?role=dispatch&director=1&split=1)
```

---

## 4. Non-Negotiable Guardrails

1. **Preserve backend & strict projections:** Do not alter `src/engine.ts`, `src/lifecycle.ts`, `src/store.ts`, `src/api.ts`, `src/roads.ts`, or `migrations/001.sql` unless fixing a real bug with tests. Strict role allow-lists:
   - `desk`: NO `position/route/history/claims/roads/decision/caseIds/cases`
   - `driver`: NO `needs/decision/alert/history/claims/facilities/cases`
   - `crew`: NO `history/cases`
   - `family`: exact `{ destination, eta, status, updatedAt }`
2. **Preserve `scripts/browser.mjs` selectors/labels:** `'Approve B'`, `'Acknowledge'`, `'Accept through 17:16'`, `'Flood at 17:04'`, `'Decline'`, `'Approve C'`, `'Accept through 17:25'`, `'Create family link'`, `'Revoke links'`, `/Report at C/`, `'Arrive'`, `'Handoff'`, `'+3 min'`, `'−5 min'`, `'+7 min'`, `'17:15–17:18'`, `'Tracking link invalid or expired.'`, `'Pending updates · 1'`, header `v<N>$`, `a[href^="?token="]`.
3. **Honesty & provenance:** Synthetic data only; zero real patient PII or live hospital capacity claims; `© OpenStreetMap contributors` attribution stays visible when the `OSM` layer is active; zero external map tiles, fonts, or CDNs required offline.
4. **Repository hygiene:** Never commit `arrival.sqlite*`, `*.family-secret`, `node_modules/`, `.next/`, or raw scratch dirs (`artifacts/crawl-fix/`, `artifacts/claude-pack/`, `artifacts/ui-upgrade/`).
5. **Do not push without user confirmation.**

---

## 5. Known Remaining Items (Next Steps)

1. **Minor `WindowBar` fold polish (optional, 5–43px deltas in `full-crawl.mjs`):**
   - `08-dispatch-start-1366` (`773` vs `768`, `+5px`)
   - `13-dispatch-1280x650` (`658` vs `650`, `+8px`)
   - `40-dispatch-stroke-facD-1366` (`795` vs `768`, `+27px`)
   - `24-dispatch-split-director-1366` (`811` vs `768`, `+43px` with Director strip open)
   - `14-dispatch-1920x1080`, `18-dispatch-covered-1366`, and `22-dispatch-breach-1366` already fit above the fold.
2. **Commit & push Ivory Atlas v2** (once user approves) — stage only the 10 modified files, `UI_UPGRADE_REPORT.md`, and the 16 new `public/assets/*.webp` files (never `artifacts/` scratch dirs or `arrival.sqlite*`).
3. **Pitch / submission polish (optional):** Refresh `submission/Arrival_Window_Candidate.pptx` with the latest Ivory Atlas v2 screenshots (keep team identity fields editable for humans), optionally record a short `demo.webm` of Demo Director running `+3 → −5 → +7`.
4. **Read-only competitor reference:** `C:\Users\Intel\Desktop\projects\singularity\readyroute` (do NOT modify).
