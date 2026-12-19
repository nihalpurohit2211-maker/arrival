# WP-15D Report: Performance Lab Trace Drilldown & Offline Retry Badge Fixes

**Status:** Complete  
**Files Modified:**
- `components/SimulationLab.tsx`
- `components/MobileWorkspaces.tsx`
- `.orchestration/reports/WP-15D.md`

---

## 1. Root Causes & Fixes

### 1.1 `components/SimulationLab.tsx` — Performance Lab Paired Trace Drilldown (`No records`)
- **Root Cause:** `getBenchmark()` in `src/api.ts` returns `{ host, offline, results, pairs }` from `results/benchmark.json` without `rows`. Because `bench.rows` was `undefined`, `activeTraceRows` was always `[]` for `closure-0` (and every other case), causing `DataTable` to render `No records` even while the `Standard pair closure-0: P2 = 28m · P3 = 18m · Delta = -10m` summary was displayed immediately above it. `traceCategories` was also empty when `bench.rows` was absent.
- **Fix:**
  - Updated `traceCategories` and `traceCaseIds` to derive categories (`p.id.replace(/-\d+$/, '')`) and filter case IDs from `bench.pairs` whenever `bench.rows` is absent or empty, while preserving full `bench.rows` support when present.
  - Added `pairedTraceTableRows` memoized fallback: when `activeTraceRows` is empty and `activePair` exists in `bench.pairs`, it renders two `DataTable` rows (`P2` and `P3`) showing each policy's handoff time (`28m` / `18m` or `Unresolved`), `'—'` for fields not included in `bench.pairs`, and a clear trace summary including the `delta` vs `P2` (e.g., `Standard pair closure-0: P3 handoff 18m (delta -10m vs P2)`).

### 1.2 `components/MobileWorkspaces.tsx` — Driver/Crew `OfflineInspector` `NETWORK_UNAVAILABLE` Badge
- **Root Cause:** `OfflineInspector` treated any truthy `item.reason` (`Boolean(item.reason)`) as a conflict (`hasConflict` and `isStaleOrConflict`), causing transient `NETWORK_UNAVAILABLE` offline retries to display a red `Queue conflict · Review required` header and a red `Conflict` badge on the queued item.
- **Fix:**
  - Added `isConflictReport(item)` helper to reserve conflict state strictly for `item.stale`, `item.serverVersion != null`, `item.reason === 'VERSION_CONFLICT'`, or `item.reason === 'EPOCH_CONFLICT'`.
  - Updated `OfflineInspector` header status so online `NETWORK_UNAVAILABLE` items show an amber `warn` status (`Retry pending (N)`) instead of red `Queue conflict · Review required`.
  - Updated per-item badge rendering so `NETWORK_UNAVAILABLE` renders `<Status tone="warn" label="Queued (Offline)" />` with neutral `<span className="subtext"> · Retry pending</span>`, while real version/epoch/stale conflicts continue rendering `<Status tone="bad" label={item.stale ? 'Stale' : 'Conflict'} />`.

---

## 2. Verification

- Ran `npm run typecheck` (`tsc --noEmit`): **exited with code 0** (no TypeScript errors).
- Verified no files outside `components/SimulationLab.tsx`, `components/MobileWorkspaces.tsx`, and `.orchestration/reports/WP-15D.md` were modified.
