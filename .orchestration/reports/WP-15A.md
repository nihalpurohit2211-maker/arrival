# WP-15A Report — Visual QA Pass 1 Map Defect Fixes

**Status:** Complete  
**Files Modified:**
- `components/mapGeometry.ts`
- `components/RouteMap.tsx`
- `components/RouteMap.module.css`
- `.orchestration/reports/WP-15A.md`

---

## Fixes Implemented

### 1. P0-1: Remove `API KEY REQUIRED` Tiles, Add Built-in Vector Basemap & Fix Blank Leaflet Overlay
- **OpenStreetMap Tiles:** Replaced CartoDB Positron tile URL in `components/RouteMap.tsx` with `https://tile.openstreetmap.org/{z}/{x}/{y}.png` (`attribution: '&copy; OpenStreetMap contributors'`) and updated the footer attribution text to `Map tiles: © OpenStreetMap contributors`.
- **Built-in Leaflet Vector Basemap (`components/mapGeometry.ts`, `components/RouteMap.tsx`):** Added `MUMBAI_WATER_FEATURES` (Mithi River, Mahim Bay, Thane Creek), `MUMBAI_NEIGHBORHOODS` (BKC, Mahim, Sion, Kurla, Chembur), and `MUMBAI_ARTERIALS` (Eastern Express Hwy, LBS Marg, SCLR, Sion–Trombay Rd, Western Corridor), rendered into a dedicated `basemapPane` (`zIndex: 250`, `pointerEvents: 'none'`) so the map always displays rich Mumbai geographic context even before OSM tiles load or if tiles fail. Offline and `tileerror` states still cleanly switch to the geographic SVG schematic fallback without blanking out.
- **Blank Overlay Race Condition Fix (`components/RouteMap.tsx`):** The overlay-rendering `useEffect` previously read `mapInstanceRef.current` and `overlayLayerRef.current` synchronously while `await import('leaflet')` was still pending, and never re-ran once the refs were populated. Added a `mapReady` state counter incremented when Leaflet finishes mounting, added `mapReady` to the overlay `useEffect` dependency array, explicitly configured `renderer: leaflet.svg({ padding: 0.5 })`, and attached a `ResizeObserver` on the map container to call `map.invalidateSize({ animate: false })` and re-fit bounds when container dimensions change.

### 2. P0-4: Label Overlaps & `320px` Marker Clipping
- **Non-colliding `+ AMB` Marker (`components/RouteMap.tsx`, `components/RouteMap.module.css`):** Compacted `.aw-amb-pin` (`iconSize: [60, 22]`, `iconAnchor: [30, 11]`), increased its vertical/horizontal offset (`latOffset = 0.0024`, `lngOffset = 0.0016` for the primary unit) so `+ AMB` sits cleanly above-right of `Kurla` / `A · BKC`, raised its `zIndexOffset` (`600`/`400`), and lowered edge tag `zIndexOffset` to `-100`.
- **Generous `fitBounds` & SVG `viewBox` Margins:** Increased Leaflet `fitBounds` padding to `FIT_PADDING = [40, 52]` (exceeding the `47px` half-width of hospital pills) and widened the SVG schematic `viewBox` to `'-16 -10 672 380'` (full) and `'60 20 520 330'` (route) with `preserveAspectRatio="xMidYMid meet"` so `A · BKC` and `C · Chembur` are never clipped at `320x568`.

### 3. P1: Mobile Zoom Touch Target (`<=768px`)
- Added `@media (max-width: 768px)` rules in `components/RouteMap.module.css` styling `.leafletCanvas :global(.leaflet-control-zoom a)` to `min-width: 44px; min-height: 44px; width: 44px; height: 44px; line-height: 44px; font-size: 18px;`.

---

## Verification
- `npm run typecheck` (`tsc --noEmit`): **PASS** (exit code 0).
