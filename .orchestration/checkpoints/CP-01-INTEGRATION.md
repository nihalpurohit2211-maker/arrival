# CP-01-INTEGRATION — Phase B Integration Checkpoint

## Status
VERIFIED

## Scope
Integrated Phase B work packages (`WP-03` through `WP-10`) into the Next.js application shell and verified sequential typecheck, unit test, replay, and production webpack build gates.

## Integrated Components & Wiring
- `app/page.tsx`:
  - Wires `OpsSection` (default `'command'`, supporting `'command' | 'incidents' | 'network' | 'fleet' | 'audit'`) into `DispatchWorkspace`.
  - Wires `Nav`, `DispatchWorkspace`, `DeskWorkspace`, `MobileWorkspaces` (`CrewWorkspace` and `DriverWorkspace`), and `SimulationLab` (`LabSection`).
  - Wires `FamilyPanel` for `?token=...` links, passing `data={family}`, `error={error}`, and `offline={offline}`.
  - `ConflictNotice` is rendered inline across `DispatchWorkspace`, `DeskWorkspace`, `MobileWorkspaces`, and `SimulationLab` via `writeError`.
- `app/layout.tsx`:
  - Exports typed `metadata: Metadata` (`title`, `description`, `referrer: 'no-referrer'`) and `viewport: Viewport` (`width: 'device-width'`, `initialScale: 1`).
  - Imports local `./style.css` (which bundles `leaflet/dist/leaflet.css` locally with zero remote font/CSS CDNs).
- `components/RouteMap.module.css`:
  - Scoped `.aw-map-icon`, `.aw-hosp-pin*`, `.aw-hosp-code`, `.aw-amb-pin*`, `.aw-jct-pin`, and `.aw-edge-tag*` `:global(...)` selectors under `.leafletCanvas` to satisfy Next.js CSS Modules purity during `next build --webpack`.

## Sequential Verification Gates
1. `npm run typecheck` (`tsc --noEmit`): **PASS** (exit code `0`)
2. `npm test` (`node --test tests/*.test.ts`): **PASS** (`38/38` tests passed, `0` failed, `0` skipped)
3. `npm run replay` (`node scripts/replay.ts`): **PASS** (exit code `0`; canonical `+3`, `-5`, `+7` diversion trace verified)
4. `npm run build` (`next build --webpack`): **PASS** (exit code `0`; compiled in `5.6s`, TypeScript finished in `7.0s`, static pages `3/3` generated for `/`, `/_not-found`, `/api`)

## Untouched Protected Files
- `src/domain.ts`, `src/view.ts`, `src/api.ts`, `migrations/*`, `arrival.sqlite` were not modified.
