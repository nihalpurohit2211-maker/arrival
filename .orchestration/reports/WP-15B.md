# WP-15B Report: Visual QA Pass 1 CSS, Layout & Contrast Fixes

**Status:** Complete  
**Files Modified:**
- `app/style.css`
- `.orchestration/reports/WP-15B.md`

**Verification:**
- `npm run typecheck` (`tsc --noEmit`): exited with code `0` (pass).

---

## Summary of Fixes in `app/style.css`

### 1. P0-2 — Active Subnav Tab Contrast
- **Root cause:** `button:hover:not(:disabled)` (specificity `(0, 2, 1)`) overrode `.subnav-tab.is-active` (`(0, 2, 0)`) background with `var(--slate-bg)` while preserving `color: #ffffff`, causing white-on-light/white text when a non-default tab was hovered or clicked. The same specificity issue affected `.drawer-tab.is-active` and `.btn-link.is-current`.
- **Fix:** Added explicit selectors `.subnav-tab.is-active, button.subnav-tab.is-active, button.subnav-tab.is-active:hover, button.subnav-tab.is-active:focus-visible` with `background: #0f172a; color: #ffffff; border-color: #0f172a;` (17.4:1 contrast ratio). Added `button.subnav-tab:hover:not(.is-active):not(:disabled)` for inactive hover states, and applied matching `:hover` specificity guards to `button.drawer-tab.is-active` and `.btn-link.is-current`.

### 2. P0-3 — 1366x768 Above-the-Fold & Competing Scrollbars
- **Root cause:** `.candidates-panel` had `max-height: 680px; overflow-y: auto;`, creating a competing nested vertical scrollbar, and `.main-area`, `.topbar`, `.summary-strip`, `.leaflet-map-wrap`, `.candidate-card`, and `.timeline-v2` padding/heights pushed the Arrival Window timeline below the `768px` fold. On `>=1440px`, `.leaflet-map-wrap` was locked at `380px`.
- **Fix:**
  - Changed `.candidates-panel` to `overflow: visible;` (removing `max-height: 680px; overflow-y: auto;`) so the 3-hospital view renders without a nested scrollbar.
  - Tightened `.candidate-list` (`gap: 7px`), `.candidate-card` (`padding: 8px 11px; gap: 5px`), `.timeline-v2` (`gap: 8px`), and `.tl-axis-box` (`padding: 18px 12px 6px`).
  - Under `@media (max-width: 1366px)`, compacted `.main-area` (`padding: 8px 12px 12px; gap: 8px`), `.topbar` (`min-height: 46px; padding: 6px 12px`), `.subnav-tab` (`padding: 5px 10px; font-size: 12.5px`), `.command-layout` / `.command-grid` / `.command-left` (`gap: 8px`), `.summary-strip` (`padding: 8px 12px; gap: 8px`), `.leaflet-map-wrap` (`min-height: 230px; height: clamp(230px, 31vh, 270px)`), `.candidates-panel` (`padding: 10px 12px; gap: 8px`), `.candidate-card` (`padding: 7px 10px; gap: 4px`), and `.timeline-v2` (`padding: 8px 12px; gap: 6px`) so the summary strip, 60/40 map + ranked options, primary action, and arrival window timeline fit above `768px`.
  - Under `@media (min-width: 1440px)`, updated `.leaflet-map-wrap` to `min-height: 300px; height: clamp(300px, 38vh, 460px);`.

### 3. P0-5 — Hospital Network Table Clipping at 1366x768
- **Root cause:** `.network-grid` shared `minmax(min(100%, 300px), 1fr)` with `.drawer-case-grid`/`.desk-grid`/`.sim-grid`, squeezing 3 facility cards side-by-side at `1366px` so the 6-column readiness table clipped `THROUGH (IST)` on `B · Sion` and `C · Chembur`.
- **Fix:** Split `.network-grid` into its own rule with `grid-template-columns: repeat(auto-fit, minmax(min(100%, 460px), 1fr));` (2 columns at `1366px`, 3 columns at `1920px`), tightened `.network-card .ui-table th, .network-card .ui-table td` padding to `6px 7px`, and added `-webkit-overflow-scrolling: touch` to `.ui-table-wrap`.

### 4. P1 — Incidents Input Width, Audit Checkbox Alignment & >=44px Mobile Touch Targets
- **Incidents / toolbar inputs:** `input:not([type='checkbox']), select` previously forced `width: 100%`, stretching `.row` inputs to full width. Added `.row > input:not([type='checkbox']), .row > select { width: auto; flex: 0 1 auto; min-width: 150px; }`, bounded search inputs (`flex: 1 1 220px; max-width: 340px;`), and sized `New synthetic case ID` / `New case ID` inputs to `width: 140px; min-width: 110px;`.
- **Audit checkbox alignment:** `label` (`flex-direction: column`) previously overrode `.row` due to source order. Added `label.row { display: inline-flex; flex-direction: row; align-items: center; gap: 8px; width: auto; cursor: pointer; }` and `label.row input[type='checkbox'] { width: 16px; height: 16px; margin: 0; flex-shrink: 0; }`.
- **Mobile (`<=820px`, covering `<=768px`) touch targets:** Set `min-height: 44px; padding: 6px 8px;` on `.checks label, .prep-list label, label.row`, `18px × 18px` on their checkboxes, and `44px × 44px` on `.leaflet-map-wrap .leaflet-control-zoom a`.
