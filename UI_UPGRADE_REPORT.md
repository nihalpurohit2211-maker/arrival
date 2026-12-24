# UI Upgrade Report — Ivory Atlas v2

Applied `Arrival_Window_UI_Upgrade` to the existing **Arrival Window** Next.js 16 application while preserving all backend logic, SQLite schemas, strict role projections, deterministic routing, and simulation behavior.

## Installed Assets (`public/assets/`, 16 WebP files, 635.1 KB total)

| Asset | Bytes | Role |
|---|---:|---|
| `hero-aerial-v2.webp` | 209,204 | Light-first inland Mumbai aerial hero backdrop |
| `mumbai-ivory-map-v2.webp` | 169,856 | Architectural relief map with 6 quiet zones (no baked labels) |
| `cloud-left.webp` | 40,786 | Left alpha cloud cutout (parting descent transition) |
| `cloud-wisp.webp` | 36,752 | Atmospheric alpha cloud wisp cutout |
| `cloud-right.webp` | 36,674 | Right alpha cloud cutout |
| `empty-desk.webp` | 21,714 | Idle Hospital Desk placeholder illustration |
| `hosp-c.webp` | 19,976 | Facility C · Chembur isometric miniature |
| `hosp-b.webp` | 17,700 | Facility B · Sion isometric miniature |
| `hosp-a.webp` | 16,580 | Facility A · BKC isometric miniature |
| `flood-wash.webp` | 15,458 | Active flood closure texture (under red hatch only) |
| `hosp-d.webp` | 14,458 | Facility D · Parel isometric miniature |
| `amb-ne.webp` | 10,862 | Heading-matched ambulance sprite (NE) |
| `amb-nw.webp` | 10,590 | Heading-matched ambulance sprite (NW) |
| `amb-sw.webp` | 10,100 | Heading-matched ambulance sprite (SW) |
| `family-plate.webp` | 10,012 | Abstract non-positional Family tracker backdrop |
| `amb-se.webp` | 9,670 | Heading-matched ambulance sprite (SE) |

## Key Changes by File

- **`components/mapCorridor.ts`** — Switched `MAP_ASSET_URL` to `/assets/mumbai-ivory-map-v2.webp`; aligned `CORRIDOR_NORM` / `CORRIDOR_NODES` to the 6 quiet zones from `MAP_ALIGNMENT.md` (`K`, `J`, `L`, `A`, `B`, `C`, `D`); exported `AMBULANCE_SPRITES`, `HOSPITAL_SPRITES`, `FLOOD_WASH_URL`, `headingFromVector`.
- **`components/RouteMap.tsx`** — Clean relief rendering, `HOSPITAL_SPRITES` miniatures in Atlas mode (live status strictly in SVG rings/pills), 4-direction heading-matched ambulance sprites (no mirroring), active-only `flood-wash.webp` clipped under the closure hatch, flex/fill viewport sizing across screen heights.
- **`src/mumbaiContext.ts`** — Nudged `MUM_013`, `MUM_029`, and `MUM_FZ_ANDHERI_SUBWAY` outside quiet zones and label pills.
- **`app/style.css`** — Integrated all 17 Ivory Atlas v2 tokens from `starter/ivory-atlas.css`; tightened command grid rails so map column clears ≥55% width; flex/fill height budgets across `1280×650`, `1366×768`, and `1920×1080`; big tabular `.ia-margin-val` (`clamp(26px, 2.5vw, 40px)`); quiet-ON / stronger amber-OFF capability pills.
- **`components/WindowBar.tsx`** — Added `data-coverage` attributes; preserved `No stroke`/`No neuro` vs `No slot`, `Now HH:MM` x-tick, accessible `Hide/Show`, inline semantic colors, and un-animated true signed margin rendering.
- **`components/HomeStory.tsx`** — Light-first inland Mumbai aerial hero (`hero-aerial-v2.webp` + airy ivory scrim), real alpha cloud cutouts, shared quiet-zone geometry on `mumbai-ivory-map-v2.webp`, `hosp-a/b/c.webp` miniatures, heading-matched 4-direction ambulance sprites with roof beacons/headlight cone/wake trail, active `flood-wash.webp` + ripple rings, compact chapter card (`285px`) clearing `A · BKC`, and `▶ Watch 12s scene` auto-play.
- **`components/DeskWorkspace.tsx`** — Added `empty-desk.webp` idle card art; inverted toggle pills to quiet-ON / strong amber-OFF; kept 10-second `− / +` steppers, zero-truncation labels, and `✓ Committed` badge.
- **`components/shared.tsx`** — Kept all 5 role icons pinned in `Nav`; layered abstract non-positional `family-plate.webp` behind `FamilyPanel` with zero location/clinical leak.
- **`components/DemoDirector.tsx`** — Added independent elapsed stage timer (`00:00`) separate from simulated `17:00 IST` clock, plus safe `Space` / `N` / `R` keyboard shortcuts (ignoring inputs, selects, buttons, links, contentEditable, repeat, and modifier combos).
- **`components/DispatchWorkspace.tsx`** — Kept single primary solid emerald commit CTA inside `WindowBar`; softened candidate-card `Approve B`/`Approve C` to quiet outline secondary buttons when `WindowBar` hosts the primary action.

## Verification Output (Actual)

- **`npm run verify`**: **EXIT 0** — **42/42** unit tests passed (including 20 concurrent race tests & Wave 3 regressions), replay `+3 / −5 / +7`, clean TypeScript & webpack production build.
- **Deterministic `npm run replay` (run twice)**: **EXIT 0** both runs — identical output:
  - `at 0`: `B`, `K → J → B`, latest `13`, margin `+3`, backup `C`
  - `at 4`: `B`, `J → L → B`, latest `21`, margin `−5`, backup `C`
  - `at 4`: `C`, `J → C`, latest `18`, margin `+7`, backup `null`
- **`npm run e2e`**: **EXIT 0** — full canonical flow, family revocation, offline reload replay.
- **`node scripts/offline-browser.mjs`**: **EXIT 0**.
- **Final `npm run build`**: **EXIT 0** (clean compile & TS).
- **43-state Playwright crawl (`artifacts/crawl-fix/full-crawl.mjs`)**: **EXIT 0**
  - `pagesCrawled`: `43`, `screenshots`: `43`
  - `consoleErrors`: `2` (expected probes: `deskD` in 3-facility mode + 1 non-polling invalid family token)
  - `pageErrors`: `0`, `failedRequests`: `0`, `externalRequests`: `0`
  - `overflows`: `[]`, `brokenImages`: `[]`, `duplicateH1`: `[]`, `clippedButtons`: `[]`, `svgOutOfBounds`: `[]`, `collapsedMaps`: `[]`
  - `functionalChecks`: `9/9`
  - Minor remaining fold deltas (`WindowBar` bottom vs viewport height): `08-dispatch-start-1366` (`773` vs `768`, `+5px`), `13-dispatch-1280x650` (`658` vs `650`, `+8px`), `24-dispatch-split-director-1366` (`811` vs `768`, `+43px` with Director open), `40-dispatch-stroke-facD-1366` (`795` vs `768`, `+27px` with 4 facilities). `14-dispatch-1920x1080`, `18-dispatch-covered-1366`, and `22-dispatch-breach-1366` all fit cleanly above the fold.

## Notes & Deviations

- Per `ANTIGRAVITY.md`, no git push was performed automatically — all changes are local and ready for review/commit.
- Existing `ambulance-iso.png`, `mumbai-aerial-hero.webp`, and `mumbai-ivory-map.webp` were kept intact in `public/assets/` alongside the 16 new `.webp` assets for backward compatibility.
- Backend files (`src/engine.ts`, `src/lifecycle.ts`, `src/store.ts`, `src/api.ts`, `src/roads.ts`, `migrations/001.sql`) were left untouched.
