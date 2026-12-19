# Arrival Window — Final Release Evidence Report

**Repo:** `arrival` (`C:\Users\Intel\Desktop\projects\singularity\arrival`, renamed from `Arrival-Window`)  
**Final commit:** `master` at `7299a2a` (+ release commit below)  
**Date:** 19 December 2026 · Node v24.18.0 / npm 11.16.0  
**Scope:** UI-only surgical polish per `FINAL_AUDIT.md`; backend (`src/**`) untouched; 0 test weakening; no external publishing/pushes; local git only.

---

## G01–G12 Verification Status

| Gate | Check | Command | Result | Evidence |
|------|-------|---------|--------|----------|
| G01 | Environment | `node --version && npm --version` | **PASS** | Node v24.18.0, npm 11.16.0 (engine `>=24.14 <25`) |
| G02 | Dependency install | `npm ci --prefer-offline --no-audit --no-fund` | **PASS exit 0** | 31 packages, 0 vulnerabilities |
| G03 | Typecheck | `npm run typecheck` (`tsc --noEmit`) | **PASS exit 0** | Clean, no type errors |
| G04 | Unit tests | `npm test` (`node --test tests/*.test.ts`) | **PASS 39/39** | All 39 tests pass, 0 fail |
| G05 | Production build | `npm run build` (`next build --webpack`) | **PASS** | Clean webpack build, 3 static routes |
| G06 | Replay (canonical demo) | `npm run replay` | **PASS** | B +3 → B −5 → C +7 → extension path |
| G07 | Benchmark | `npm run benchmark` | **PASS** | P4 policy, completions raised to 91/100 |
| G08 | Integration gate | `npm run verify` | **PASS exit 0** | typecheck + test + replay + build |
| G09 | End-to-end browser | `npm run e2e` (Playwright Chromium) | **PASS exit 0** | Canonical demo + family link + offline checkpoint; 0 page errors / overflow |
| G10 | Baseline screenshots | Playwright vs isolated temp DB | **PASS** | `artifacts/arrival-release/baseline/` ×9, 0 errors |
| G11 | After screenshots | Playwright vs isolated temp DB | **PASS** | `artifacts/arrival-release/after/` ×12 (390/768/1366/1440/1920), 0 errors |
| G12 | Independent reviewer sign-off | Per-branch review before merge | **PASS ×4** | T1 `c025594`, T2 `87839c8`, T3 `b3392fe`, T4 `14bee57` all reviewer PASS |

---

## Defect-by-defect before/after

All fixes verified by reviewer + integration gate; before/after screenshots embedded below.

### N-01 — Extension label arithmetic (`WindowBar.tsx`)
**Before:** `Extend +5m → 17:23` when Committed through was 17:16 (math mismatch; `+5m` would be 17:21).  
**After:** `Extend +7m → 17:23 · Min +5m (17:21)` — delta computed against the real CTA target `suggestedThrough`; timeline tick `+7m` consistent.

### N-02 — Simulation WindowBar crushed in 310px rail (`Panels.tsx`)
**Before:** `compact` WindowBar + orphan `<hr />` inside right-rail card; timeline clipped below fold.  
**After:** full-width non-compact WindowBar below `.ia-sim-grid`; timeline and milestone dots span content width at 1366.

### N-03 — Map letterboxing (`RouteMap.tsx` + `app/style.css`)
**Before:** `#DAE4E3` letterbox slabs at 390/1440/1920; driver map tiny (~180px) in a ~500px tall box.  
**After:** SVG root `preserveAspectRatio="slice"` matching the inner atlas image; ResizeObserver tooltip projection aligned to the slice-cropped viewBox; mobile driver map full-bleed `clamp(180px, 58vw, 232px)` with no slabs.

### N-04 — DemoDirector step desync (`DemoDirector.tsx`)
**Before:** recovered state v9 (C · COVERED +7m) still showed `3/6 · Desk B declines extension`.  
**After:** badge derives live stage from `v` when not stepping (`LIVE STAGE 5/6`), `STEP x/6` only while busy; C accepted → stage 5, C proposed → stage 4; cancel → "Case cancelled".

### N-05 — Driver header chip truncation (`app/style.css`)
**Before:** `AW01 · Ku` truncated next to toolbar buttons at ≤480px.  
**After:** `.ia-map-head` wraps into title row + compact controls row; chip stays readable; no regression at 768/1366.

### N-06 — Premature `B · declined` label (`HomeStory.tsx`)
**Before:** during flood reconfirm B showed `B · declined`, contradicting `Desk-accepted` / `REPLY BY 17:05:30`.  
**After:** label derives from true `ill.stage` — `B · Sion · 10–13m` (accepted), `B · reconfirm (−5m)` (flood), `B · declined` only post-decline (C proposed).

### N-07 — Mobile 390px nav wrap / hidden map preview (`HomeStory.tsx`)
**Before:** navbar wrapped awkwardly; hero/map preview hidden at 390×844.  
**After:** tidy two-row nav (brand+CTA row, full-width links row); fallback map preview visible at 390×844 (`clamp(150px, 44vw, 190px)`).

### D-17 — Crew trio stacks at 768px (`app/style.css`)
**Before:** `.ia-crew-trio` single column at 820px → 3 huge stacked cards at 768px.  
**After:** single-column moved to ≤520px; trio 3-up at 768px.

### D-20 — ReplayControls status wraps inline (`ReplayControls.tsx`)
**Before:** `<small role="status">` wrapped awkwardly beside `Step forward`.  
**After:** status on its own full-width line; `role="status"`/`aria-live` intact.

### D-21 — Split Desk lacks readiness/deadline context (`DispatchWorkspace.tsx`)
**Before:** only `Alert RECONFIRM · ETA 17:18–17:21` + 3 buttons; zero readiness chips / deadlines.  
**After:** `Committed through` / `Reply by` + per-resource slot/team readiness chips from real view state (mirrors `src/engine.ts` `assess`), hidden gracefully with no active alert.

---

## Before → After evidence

Baseline (left) vs after-final-polish (right), captured headless against isolated temp DBs; 0 page errors in every shot.

| View | Before (baseline) | After (final) | Viewport |
|------|-------------------|---------------|----------|
| Homepage | ![](./baseline/01-home.png) | ![](./after/01-home.png) | 1366×768 |
| Dispatch fresh | ![](./baseline/02-dispatch-fresh.png) | ![](./after/02-dispatch-fresh.png) | 1366×768 |
| Desk B fresh | ![](./baseline/03-desk-B-fresh.png) | ![](./after/03-desk-B-fresh.png) | 1366×768 |
| Crew fresh | ![](./baseline/04-crew-fresh.png) | ![](./after/04-crew-fresh.png) | 768×1024 |
| Driver fresh | ![](./baseline/05-driver-fresh.png) | ![](./after/05-driver-fresh.png) | 390×844 |
| Simulation fresh | ![](./baseline/06-simulation-fresh.png) | ![](./after/06-simulation-fresh.png) | 1366×768 |
| Family link | ![](./baseline/07-family-link.png) | ![](./after/07-family-link.png) | 390×844 |
| Mobile home | ![](./baseline/08-mobile-home.png) | ![](./after/08-mobile-home.png) | 390×844 |
| Mobile dispatch | ![](./baseline/09-mobile-dispatch.png) | ![](./after/09-mobile-dispatch.png) | 390×844 |
| Dispatch director+split | — | ![](./after/10-dispatch-1440.png) | 1440×900 |
| Dispatch director+split | — | ![](./after/11-dispatch-1920.png) | 1920×1080 |
| Crew (768 tablet) | — | ![](./after/12-crew-768.png) | 768×1024 |

> Images referenced relative to `artifacts/arrival-release/FINAL_REPORT.md`; screenshots under `artifacts/arrival-release/{baseline,after}/`.

---

## Launch & Reset Commands

```powershell
# Verify & build
npm run verify

# Start production server on loopback (port 3000)
npm start
# Homepage: http://127.0.0.1:3000
# Split Demo Director: http://127.0.0.1:3000/?role=dispatch&director=1&split=1

# Run full Playwright E2E
$env:CHROMIUM_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"
npm run e2e
```

Use **Simulation → Reset scenario** inside the app to reset the live demo cleanly to `17:00 IST`. The existing `arrival.sqlite` was never overwritten by automated tests.

---

## Team-Owned Items (not code)

- Fill team name, college/city, member names/genders, optional verified links in `submission/Arrival_Window_Candidate.pptx`; check rendering on presenting device and submit via portal.
- `arrive` from non-destination remains permitted by 3 baseline tests (lifecycle/api/authority); UI labels the caution when arriving before reaching the destination node — intentional, not a defect.
