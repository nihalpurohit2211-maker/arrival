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

## Remaining Known Limitations & Team-Owned Tasks

1. **Team submission fields:** Fill team name, college/city, member names/genders, and optional verified links in `submission/Arrival_Window_Candidate.pptx`; check rendering on presenting device and submit via portal.
2. **Design intentional compatibility:** `arrive` from non-destination remains permitted by 3 baseline tests (`tests/lifecycle.test.ts:77`, `tests/api.test.ts:168`, `tests/authority.test.ts:161`); UI clearly labels the caution when arriving before reaching the destination node. Off-route adjacent checkpoints are permitted to model wrong turns.
3. **Minor P2 polish noted in `FINAL_AUDIT.md`:** `Simulation` right-rail compact `WindowBar` scrolls slightly below fold on `1366×768`; physical mobile device GPS tested via Playwright browser geolocation overrides only.
4. **Reset demo DB note:** The existing `arrival.sqlite` was NOT overwritten by automated tests; use **Simulation → Reset scenario** inside the app to reset the live demo cleanly to `17:00 IST`.
