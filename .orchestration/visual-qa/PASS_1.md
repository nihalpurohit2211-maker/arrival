# Visual QA Pass 1 Report

**Run Timestamp:** 2026-12-18T00:17Z  
**Server:** Isolated Next.js production server (`next start -H 127.0.0.1 -p 3199`)  
**Database:** Isolated temp SQLite (`<tmpdir>/aw-vis-p1-*/aw_visual_p1.sqlite`; `arrival.sqlite` untouched)  
**Browser:** Headless Chromium (Playwright)  
**Evidence Directory:** `evidence/night/p1-*.png` (23 screenshots)  
**Metrics JSON:** `.orchestration/visual-qa/pass1_metrics.json`

---

## 1. Executive Summary & Gate Status

**OVERALL PASS 1 VERDICT: FAIL (Requires Pass 2 after P0 fixes)**

While the application shell, typography, zero-horizontal-overflow responsiveness (`0px` overflow even at `320x568`), Receiving Desk workflow, Family view, and Simulation/Performance Lab data structures are strong, **4 of 7 P0 pages fail the mandatory `>=13/16` and `no 0` gate** due to:
1. **Basemap & Map Overlay Failure (P0 Blocker):** CARTO tile URLs render `API KEY REQUIRED carto.com/basemaps/apikey` watermarks across all geographic maps, AND the Leaflet SVG route/node overlay fails to render (blank map canvas) on `1920x1080` Command Centre, `1366x768` Fleet, `1366x768` Simulation Lab, `390x844` Clinical Crew, and `390x844` Driver.
2. **Active Subnav Tab Contrast Failure (P0):** On non-default tabs (`Incidents`, `Hospital network`, `Fleet`, `Audit & evidence`, `Performance & Benchmark Lab`), the active tab renders **white text on a white background**, making the active tab label nearly invisible.
3. **1366x768 Above-the-Fold & Scroll Defect (P0):** On `1366x768` Command Centre, the flagship **Arrival Window commitment timeline** is pushed below the fold, and two competing vertical scrollbars (`html` and `section.candidates-panel`) are active.
4. **Hospital Network Table Clipping at 1366x768 (P0):** The 3-column facility matrix clips the `THROUGH (IST)` column on `B · Sion` and `C · Chembur`.

---

## 2. Page-by-Page Scorecard (0–2 per criterion, >=13/16 & no 0 required for P0)

| Page | Tier | Hierarchy | Map / Data | Density | Consistency | A11y | Responsive | State Clarity | Actions | Total | Gate |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **01 Command centre** | P0 | 1 | **0** | 1 | 2 | 2 | 1 | 2 | 2 | **11/16** | **FAIL** |
| **02 Incidents** | P0 | 2 | 2 | 1 | 1 | 1 | 2 | 2 | 2 | **13/16** | PASS (fix tab) |
| **03 Hospital network** | P0 | 2 | 1 | 1 | 1 | 1 | 2 | 2 | 2 | **12/16** | **FAIL** |
| **04 Receiving desk** | P0 | 2 | 2 | 2 | 2 | 1 | 2 | 1 | 2 | **14/16** | PASS |
| **06 Clinical crew** | P0 | 2 | **0** | 2 | 2 | 1 | 2 | 2 | 2 | **13/16** | **FAIL (0)** |
| **07 Driver** | P0 | 2 | **0** | 1 | 2 | 1 | 2 | 2 | 2 | **12/16** | **FAIL** |
| **09 Simulation lab** | P0 | 2 | **0** | 1 | 2 | 2 | 2 | 2 | 2 | **13/16** | **FAIL (0)** |
| **05 Fleet** | P1 | 2 | **0** | 2 | 1 | 1 | 2 | 2 | 2 | **12/16** | — |
| **08 Family** | P1 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | **16/16** | PASS |
| **10 Performance lab** | P1 | 2 | 1 | 2 | 1 | 1 | 2 | 2 | 2 | **13/16** | — |
| **11 Audit & evidence** | P1 | 2 | 2 | 2 | 1 | 1 | 2 | 2 | 2 | **14/16** | — |

---

## 3. Actionable Defect Log

### P0-1: CARTO Tile Watermark (`API KEY REQUIRED`) & Missing Leaflet SVG Overlay
- **Evidence:** `p1-command-1920x1080-initial.png`, `p1-command-1366x768-initial.png`, `p1-fleet-1366x768.png`, `p1-simulation-1366x768.png`, `p1-crew-390x844.png`, `p1-driver-390x844.png`
- **Observed:**
  1. CARTO tile URLs render `API KEY REQUIRED carto.com/basemaps/apikey` across every tile.
  2. On `1920x1080` Command Centre, `1366x768` Fleet, `1366x768` Simulation Lab, `390x844` Crew, and `390x844` Driver, the Leaflet map shows only the watermarked tiles and `+`/`−` zoom buttons—the route lines, ambulance marker, and hospital markers are completely missing (likely `fitBounds` / SVG pane sizing race on mount or viewport change).
- **Fix (`components/RouteMap.tsx`):**
  - Replace the CARTO tile URL with a lawful, keyless tile provider (e.g., standard OpenStreetMap `https://tile.openstreetmap.org/{z}/{x}/{y}.png` with proper attribution, or a local offline Mumbai GeoJSON/vector basemap layer so canonical/offline demos never show `API KEY REQUIRED`).
  - Fix Leaflet `invalidateSize()` + `fitBounds()` timing on mount and resize so routes/markers always render across all viewports (`1920x1080`, `1366x768`, `390x844`, `320x568`).

### P0-2: Active Subnav Tab White-on-White Contrast Failure
- **Evidence:** `p1-incidents-1366x768.png`, `p1-network-1366x768.png`, `p1-fleet-1366x768.png`, `p1-audit-1366x768.png`, `p1-performance-1366x768.png`
- **Observed:** When any tab other than the first tab (`Command centre` / `Simulation Lab`) is selected, `.subnav-tab.is-active` renders white text on a white/light background, making the active tab unreadable.
- **Fix (`app/style.css`):** Ensure `.subnav-tab.is-active` (and `:focus-visible`) explicitly sets `background: var(--ink); color: #ffffff;` with higher specificity than generic `button` styles.

### P0-3: Command Centre `1366x768` Flagship Timeline Below Fold & Competing Scrollbars
- **Evidence:** `p1-command-1366x768-initial.png`, `p1-command-1366x768-accepted.png`, `p1-command-1440x900-initial.png`, `pass1_metrics.json` (`scrollHeight=1057` at `768px`, `scrollContainerCount=2`)
- **Observed:** At `1366x768`, the Arrival Window timeline is pushed below the 768px fold (only its title peeks at the bottom), while `html` and `section.candidates-panel` create two competing vertical scrollbars. At `1920x1080`, `mapHeight` stays fixed at `340px` instead of using available height.
- **Fix (`app/style.css`, `components/DispatchWorkspace.tsx`):**
  - Compact vertical padding/gaps in `.topbar`, `.subnav`, `.summary-strip`, and candidate cards so the case summary, map + ranked options, AND Arrival Window commitment timeline fit cleanly within `1366x768` without hiding the flagship timeline below the fold.
  - Scale map height flexibly (`clamp(300px, 42vh, 520px)`) so `1920x1080` gains useful map area.
  - Remove redundant `• slot × 1 · simulated` lines from candidate cards when the human-readable resource pills already show `1 eff (1 gross) simulated · 0m ago`.

### P0-4: Map Label Overlaps & `320px` Marker Clipping
- **Evidence:** `p1-command-1366x768-breached.png`, `p1-command-1366x768-recovered.png`, `p1-driver-320x568.png`
- **Observed:** `+ AMB` marker overlaps `Kurla` and `A · BKC` labels in `1366x768`; on `320x568` Driver, `A · BKC` and `C · Chembur` pills clip at the left/right edges of the map container.
- **Fix (`components/RouteMap.tsx`, `components/RouteMap.module.css`):** Increase `fitBounds` padding (e.g., `padding: [36, 48]`) and offset the `+ AMB` badge slightly above/right of the node label so markers do not collide.

### P0-5: Hospital Network `THROUGH (IST)` Column Clipped at `1366x768`
- **Evidence:** `p1-network-1366x768.png`
- **Observed:** The 3-column facility grid at `1366x768` squeezes each table so `THROUGH (IST)` (`17:30`) is clipped on the right edge of `B · Sion` and `C · Chembur`.
- **Fix (`app/style.css`, `components/DispatchWorkspace.tsx`):** Use responsive grid columns (`repeat(auto-fit, minmax(360px, 1fr))`) or horizontal table scroll wrapper (`overflow-x: auto`) inside each facility card so no column is ever clipped.

### P1-1: Receiving Desk Shows `"Empty-state readiness overview"` When Queue Is Active
- **Evidence:** `p1-desk-active-1366x768.png`
- **Observed:** Under `Incoming queue (1 ACTIVE)`, the `"Empty-state readiness overview"` card still renders below `Case aw01`.
- **Fix (`components/DeskWorkspace.tsx`):** Conditionally render `"Empty-state readiness overview"` only when the active incoming queue is empty (`alerts.length === 0`).

### P1-2: Mobile Touch Targets (`<44px`) on Map Zoom & Desk Checkboxes
- **Evidence:** `pass1_metrics.json` (`p1-crew-390x844`, `p1-driver-390x844`, `p1-desk-mobile-390x844`)
- **Observed:** Leaflet `+`/`−` zoom buttons measure `30x30px` and Desk preparation checklist checkboxes measure `13x13px` on `390x844`.
- **Fix (`app/style.css`, `components/RouteMap.module.css`):** Style `.leaflet-control-zoom a` to `44px × 44px` on touch/mobile viewports (`@media (max-width: 768px)`) and wrap checklist checkboxes in `min-height: 44px` clickable `<label>` rows.

### P1-3: Minor Layout & Copy Polish (Incidents, Audit, Driver, Performance Lab)
- **Incidents (`p1-incidents-1366x768.png`):** `aw03` input stretches 100% full width above `Create synthetic case`; place inline in a compact toolbar row.
- **Audit (`p1-audit-1366x768.png`):** `Conflicts & rejections only` checkbox is centered in a wide block above its label; align inline (`display: inline-flex; align-items: center; gap: 8px`).
- **Driver (`p1-driver-390x844.png`, `p1-driver-offline-390x844.png`):** `Next: Eastern corridor · Kurla Jct → C · Chembur` is duplicated in both the top summary card and the map card; offline FIFO retry labels `NETWORK_UNAVAILABLE` with a red `CONFLICT` badge instead of `RETRYING`.
- **Performance Lab (`p1-performance-1366x768.png`):** `Paired trace drilldown (standard)` shows `No records` for default `closure-0` even though summary text above says `Standard pair closure-0: P2 = 28m · P3 = 18m · Delta = -10m`.

---

## 4. Automated Checks Summary
- **Horizontal Overflow (`scrollWidth <= innerWidth`):** `0px` across all 23 captures (`1920x1080`, `1440x900`, `1366x768`, `390x844`, `320x568`).
- **Page Errors:** `0`
- **Unexpected Failed Requests:** `0` (only `net::ERR_INTERNET_DISCONNECTED` during intentional offline test on Driver).
- **Clipped Buttons/Headings:** `0` detected by `scrollWidth > clientWidth` (table column clipping in Hospital Network caught visually).
