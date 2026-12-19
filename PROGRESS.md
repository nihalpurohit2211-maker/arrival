# Integration checkpoint • 19 December 2026 (v2 Complete Redesign & Audit)

## Summary of Results

- **Independent Judge Score:** `5.4 / 10` (`INITIAL_AUDIT.md`) → **`7.9 / 10`** (`FINAL_AUDIT.md`, +2.5 / 10, +38.2 raw), followed by a final surgical polish pass fixing `N-01`, `N-04/D-06`, `D-17`, `N-06`, explicit green ETA band rendering, and scrolled Audit/Claims captures.
  - Biggest improvements: Map quality `2.5 → 7.8`, First impression `4.0 → 8.2`, Visual originality `5.5 → 8.5`, UX `4.5 → 7.5`, Backend correctness `8.0 → 8.8`.
- **Original Local Assets (`public/assets/`):** `mumbai-ivory-map.webp` (130 KB), `mumbai-aerial-hero.webp` (108 KB), transparent cutout `ambulance-iso.png` (84 KB). Zero external requests.
- **Verification (Final Pass):**
  - `npm run verify`: **PASS** (clean `tsc --noEmit`, **39/39 unit tests** incl. `tests/regressions.test.ts`, replay `+3 / −5 / +7`, clean webpack production build).
  - `npm run e2e` (`CHROMIUM_PATH` set to local Chrome): **PASS**.
  - `node scripts/offline-browser.mjs`: **PASS**.
  - `node artifacts/audit/qa-v2.mjs`: **PASS** (26 screenshots across `1920×1080`, `1440×900`, `1366×768`, `1280×650`, `768×1024`, `390×844`; `overflowMax: 0`; `dispatch-1366` `WindowBar` bottom `744/768`; `dispatch-1280×650` `652/650`; 0 external requests, 0 console/page errors).
- **Candidate Deck:** Slide 5 of `submission/Arrival_Window_Candidate.pptx` updated with genuine v2 screenshots (`dispatch-1366-covered.png`, `dispatch-1366-split-director.png`, `dispatch-1366-audit.png`).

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

## Final Polish Pass — 19 December 2026 (v2 → release-ready)
Surgical UI-only fixes per `FINAL_AUDIT.md`; backend (`src/**`) untouched; 0 test weakening.

| Defect | Fix | Branch/commit | Verdict |
|---|---|---|---|
| N-01 | Extension label now `Extend +7m → 17:23 · Min +5m (17:21)` against real `suggestedThrough` (was mismatched `+5m → 17:23`) | t2-sim-fixes `87839c8` | reviewer PASS |
| N-02 | Simulation `WindowBar` moved full-width non-compact below `.ia-sim-grid` (was crushed in 310px rail) | t2-sim-fixes `87839c8` | reviewer PASS |
| N-03 | Map SVG root `preserveAspectRatio` `meet` → `slice` + ResizeObserver tooltip projection; no `#DAE4E3` letterbox bands | t1-map-css `c025594` | reviewer PASS |
| N-04 | `DemoDirector` derives live stage from `v` when not stepping (`LIVE STAGE x/6`); scripted run stays in sync; cancel → "Case cancelled" | t2-sim-fixes `87839c8` | reviewer PASS |
| N-05 | `.ia-map-head` wraps/compacts at ≤480px so `AW01 · Ku` chip isn't truncated | t1-map-css `c025594` | reviewer PASS |
| N-06 | `HomeStory` B pin label derives from true `ill.stage`: reconfirm → `B · reconfirm (−5m)`, post-decline → `B · declined` | t4-home-story `14bee57` | reviewer PASS |
| N-07 | Mobile 390px nav tidy two-row wrap + fallback map preview visible at 390×844 | t4-home-story `14bee57` | reviewer PASS |
| D-17 | `.ia-crew-trio` single-column moved to ≤520px (3-up at 768px) | t1-map-css `c025594` | reviewer PASS |
| D-20 | `ReplayControls` `<small role="status">` on its own full-width line | t2-sim-fixes `87839c8` | reviewer PASS |
| D-21 | Split Desk pane shows `Committed through` / `Reply by` + slot/team readiness chips from real view state | t3-split-mobile `b3392fe` | reviewer PASS |

- `npm run verify`: **PASS exit 0** (clean `tsc --noEmit`, **39/39** unit tests, replay `+3 / −5 / +7`, clean webpack production build).
- `npm run e2e`: **PASS exit 0** (canonical demo Approve B → 17:16 → Flood → Decline → Approve C → 17:25 → family link → Revoke → Arrive → Handoff; offline checkpoint survives reload; no page errors/horizontal overflow).
- After-screenshots: `artifacts/arrival-release/after/` (12 files: 390×844 home/mobile/dispatch, 768×1024 crew, 1366×768 home/dispatch/sim, 1440×900 & 1920×1080 dispatch w/ director+split); **0 page errors**.
- Baseline screenshots: `artifacts/arrival-release/baseline/` (9 files) preserved untouched.

## Remaining Known Limitations & Team-Owned Tasks

1. **Team submission fields:** Fill team name, college/city, member names/genders, and optional verified links in `submission/Arrival_Window_Candidate.pptx`; check rendering on presenting device and submit via portal.
2. **Design intentional compatibility:** `arrive` from non-destination remains permitted by 3 baseline tests (`tests/lifecycle.test.ts:77`, `tests/api.test.ts:168`, `tests/authority.test.ts:161`); UI clearly labels the caution when arriving before reaching the destination node.
3. **Simulation right-rail:** compact `WindowBar` removed for N-02; layout verified at 1366×768 via after-screenshot `06-simulation-fresh.png`.
4. **Reset demo DB note:** The existing `arrival.sqlite` was NOT overwritten by automated tests; use **Simulation → Reset scenario** inside the app to reset the live demo cleanly to `17:00 IST`.
5. **No remote/push:** local git only (`master` at `7299a2a` + final release commit below); no publishing, external messages, or paid integrations per AGENTS.md.
