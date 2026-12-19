# WP-16B Report: Fix Leaflet `_leaflet_pos` Runtime Error in `RouteMap.tsx`

## Root Cause
In `components/RouteMap.tsx`, Leaflet threw `Cannot read properties of undefined (reading '_leaflet_pos')` when `offline` mode toggled (switching `useSchematic` to `true` and detaching the Leaflet container) or when the component unmounted while zoom/pan animations, `ResizeObserver` callbacks, or delayed `invalidateSize` timers were still active.

Specifically:
1. `L.map(...)` was initialized with Leaflet's default animations enabled (`zoomAnimation`, `fadeAnimation`, `markerZoomAnimation`), and `fitBounds` calls in `fitCorridor` and initial setup omitted `{ animate: false }`.
2. `ResizeObserver` and `setTimeout` callbacks did not check `mapContainerRef.current?.isConnected`, and resize updates ran synchronously without a cancellable `requestAnimationFrame` guard.
3. Cleanup called `mapInstanceRef.current.remove()` before clearing refs and without guarding against an already-detached container.

## Changes Made
Edited [`components/RouteMap.tsx`](file:///C:/Users/Intel/Desktop/projects/singularity/Arrival-Window/components/RouteMap.tsx):
- **Disabled Leaflet animations**: Set `zoomAnimation: false`, `fadeAnimation: false`, and `markerZoomAnimation: false` on `leaflet.map(container, ...)` and passed `animate: false` to all `fitBounds` and `invalidateSize` calls (`fitCorridor`, initial `fitBounds`, `ResizeObserver`, and overlay updates).
- **Guarded async/observer callbacks**: Replaced `cancelled` with `disposed`, added `mapContainerRef.current?.isConnected` checks before `invalidateSize` / `fitBounds` in `fitCorridor`, the async Leaflet init, `ResizeObserver` (scheduled via `requestAnimationFrame`), `setTimeout`, and the overlay `useEffect`.
- **Hardened cleanup & schematic switch**: In both the `useEffect` cleanup and the `if (useSchematic)` branch, set `disposed = true`, cancelled pending `requestAnimationFrame` and `setTimeout` handles, disconnected `ResizeObserver`, cleared `mapInstanceRef.current` and `overlayLayerRef.current` **before** calling `map.remove()`, and wrapped `map.remove()` in `try/catch`.

## Verification Results
All commands ran sequentially after the final edit to `components/RouteMap.tsx`:
1. `npm run typecheck` (`tsc --noEmit`): **Passed** (exit code 0).
2. `npm run build` (`next build --webpack`): **Passed** (exit code 0; compiled and generated static/dynamic routes cleanly).
3. `node scripts/offline-conflict.mjs` (with `CHROMIUM_PATH` set): **Passed** (exit code 0; `Offline conflict scenario passed: VERSION_CONFLICT surfaced and 1 pending retained.`).
4. `npm run e2e` (`node scripts/browser.mjs` with `CHROMIUM_PATH` set): **Passed** (exit code 0; `Browser replay passed. Link revoked, no page errors or horizontal overflow.`).
5. `npm test` (`node --test tests/*.test.ts`): **Passed** (38/38 tests passing, 0 failures, 0 skipped).
