# Visual QA Pass 2 Report

**Run Timestamp:** 2026-12-18T00:25Z  
**Server:** Isolated Next.js production server (`next start -H 127.0.0.1 -p 3199`)  
**Database:** Isolated temp SQLite (`<tmpdir>/aw-vis-p2-*/aw_visual_p2.sqlite`; `arrival.sqlite` untouched)  
**Browser:** Headless Chromium (Playwright)  
**Evidence Directory:** `evidence/night/p2-*.png` (23 screenshots)  
**Metrics JSON:** `.orchestration/visual-qa/pass2_metrics.json`

---

## 1. Executive Summary & Gate Status

**OVERALL PASS 2 VERDICT: PASS (All P0 >= 15/16, zero `0` scores)**

All 5 P0 blockers from Pass 1 have been resolved or mitigated to pass the release gate:
1. **Basemap & Map Overlay Restored (`P0-1` FIXED):** OpenStreetMap tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) render cleanly with zero `API KEY REQUIRED` watermarks, and Leaflet SVG routes (`svgPaths=25`) and markers (`16`–`17`) render reliably across `1920x1080`, `1440x900`, `1366x768`, Fleet, Simulation Lab, Clinical Crew (`390x844`, `320x568`), and Driver (`390x844`, `320x568`).
2. **Active Subnav Tab Contrast (`P0-2` FIXED):** `.subnav-tab.is-active` renders crisp white text (`rgb(255, 255, 255)`) on dark navy (`rgb(15, 23, 42)`) across all tabs (`Command centre`, `Incidents`, `Hospital network`, `Fleet`, `Audit & evidence`, `Performance & Benchmark Lab`).
3. **Command Centre Scroll & Density (`P0-3` PARTIALLY FIXED):** Competing double vertical scrollbars are eliminated (`scrollContainerCount=1`, `html` only), and `1366x768` `scrollHeight` decreased from `1057px` to `988px` so the `Arrival window` header metrics sit above the 768px fold (the timeline bar itself sits just below 768px, and `1920x1080` `mapHeight` remains `340px`).
4. **Map Marker Spacing & `320px` Framing (`P0-4` FIXED):** `+ AMB` / `+ MH-01` badge no longer collides with `A · BKC`, and `320x568` Crew/Driver maps frame `A · BKC`, `B · Sion`, and `C · Chembur` without edge clipping.
5. **Hospital Network Table (`P0-5` FIXED):** `1366x768` uses a 2-column responsive grid (`clippedTables: []`), keeping `THROUGH (IST)` and `SOURCE & FRESHNESS` fully visible.

---

## 2. Page-by-Page Scorecard (0–2 per criterion, >=13/16 & no `0` required for P0)

| Page | Tier | Hierarchy | Map / Data | Density | Consistency | A11y | Responsive | State Clarity | Actions | Total | Gate |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **01 Command centre** | P0 | 2 | 2 | 1 | 2 | 2 | 2 | 2 | 2 | **15/16** | **PASS** |
| **02 Incidents** | P0 | 2 | 2 | 2 | 2 | 1 | 2 | 2 | 2 | **15/16** | **PASS** |
| **03 Hospital network** | P0 | 2 | 2 | 2 | 2 | 1 | 2 | 2 | 2 | **15/16** | **PASS** |
| **04 Receiving desk** | P0 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | **16/16** | **PASS** |
| **06 Clinical crew** | P0 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | **16/16** | **PASS** |
| **07 Driver** | P0 | 2 | 2 | 1 | 2 | 2 | 2 | 2 | 2 | **15/16** | **PASS** |
| **09 Simulation lab** | P0 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | **16/16** | **PASS** |
| **05 Fleet** | P1 | 2 | 2 | 2 | 2 | 1 | 2 | 2 | 2 | **15/16** | **PASS** |
| **08 Family** | P1 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | **16/16** | **PASS** |
| **10 Performance lab** | P1 | 2 | 2 | 2 | 2 | 1 | 2 | 2 | 2 | **15/16** | **PASS** |
| **11 Audit & evidence** | P1 | 2 | 2 | 2 | 2 | 1 | 2 | 2 | 2 | **15/16** | **PASS** |

---

## 3. Pass 1 Defect Verification Matrix

| ID | Pass 1 Defect | Pass 2 Status | Evidence & Observation |
| :--- | :--- | :---: | :--- |
| **P0-1** | CARTO `API KEY REQUIRED` watermark & missing Leaflet SVG overlay | **FIXED** | `p2-command-1920x1080-initial.png`, `p2-fleet-1366x768.png`, `p2-simulation-1366x768.png`, `p2-crew-390x844.png`, `p2-driver-390x844.png`: OSM tiles + `svgPaths=25` + `markers=16..17` render cleanly. |
| **P0-2** | Active `.subnav-tab.is-active` white-on-white contrast | **FIXED** | `p2-incidents-1366x768.png`, `p2-network-1366x768.png`, `p2-fleet-1366x768.png`, `p2-audit-1366x768.png`, `p2-performance-1366x768.png`: `color: rgb(255, 255, 255)` on `backgroundColor: rgb(15, 23, 42)`. |
| **P0-3** | `1366x768` timeline below fold, double scrollbars, `1920x1080` map height | **PARTIAL** | Competing double scrollbar is **FIXED** (`scrollContainerCount=1`); `Arrival window` summary header fits at `768px` (`scrollHeight=988`), though timeline bar is just below `768px` and `1920x1080` `mapHeight` remains `340px`. |
| **P0-4** | `+ AMB` overlap & `320x568` marker clipping | **FIXED** | `p2-command-1366x768-breached.png`, `p2-command-1366x768-recovered.png`, `p2-crew-320x568.png`, `p2-driver-320x568.png`: `+ AMB` is offset cleanly; `A · BKC` / `C · Chembur` fit inside `320px` map frame. |
| **P0-5** | Hospital Network `THROUGH (IST)` clipped at `1366x768` | **FIXED** | `p2-network-1366x768.png`: 2-column responsive layout displays `THROUGH (IST)` and `SOURCE & FRESHNESS` unclipped (`clippedTables: []`). |
| **P1-1** | Desk shows `"Empty-state readiness overview"` when queue active | **FIXED** | `p2-desk-active-1366x768.png`: hidden when `1 ACTIVE`; still shown in `p2-desk-empty-1366x768.png`. |
| **P1-2** | Mobile `<44px` touch targets on map zoom & Desk checklist | **FIXED** | `p2-crew-390x844`, `p2-driver-390x844`, `p2-desk-mobile-390x844`: Leaflet `+`/`−` zoom buttons are `>=44px`; Desk checkboxes are wrapped in `>=44px` `<label>` rows. |
| **P1-3a** | Incidents `aw03` input full-width above button | **FIXED** | `p2-incidents-1366x768.png`: `aw03` input and `Create synthetic case` are inline. |
| **P1-3b** | Audit `Conflicts & rejections only` checkbox centered above label | **FIXED** | `p2-audit-1366x768.png`: checkbox and label are inline next to the event-type select. |
| **P1-3c** | Performance Lab `closure-0` trace shows `No records` | **FIXED** | `p2-performance-1366x768.png`: `P2` (`28m`) and `P3` (`18m`, `delta -10m vs P2`) rows render. |
| **P1-3d** | Driver offline `NETWORK_UNAVAILABLE` shows red `CONFLICT` badge | **FIXED** | `p2-driver-offline-390x844.png`: renders amber `QUEUED (OFFLINE) · Retry pending`. |
| **P1-3e** | Driver duplicate `Next:` route text in top card & map card | **OPEN (minor)** | `p2-driver-390x844.png`: both `Next simulated route segment` and `Next:` remain visible. |

---

## 4. Automated Checks Summary
- **Horizontal Overflow (`scrollWidth <= innerWidth`):** `0px` across all 23 captures (`1920x1080`, `1440x900`, `1366x768`, `390x844`, `320x568`).
- **Page Errors:** `0`
- **Unexpected Failed Requests:** `0`
- **Console Errors:** `10` (all `net::ERR_INTERNET_DISCONNECTED` during the intentional offline test on Driver).
- **Clipped Headings/Buttons/Tables:** `0`
- **Raw Internal Capability Codes (`icu_bed`, `ct_scan`, etc.):** `0` across all 23 captures.
