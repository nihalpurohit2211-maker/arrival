# Arrival Window — Backend & Simulation Correctness Audit (Agent 5)

**Scope:** `src/domain.ts`, `src/engine.ts`, `src/lifecycle.ts`, `src/roads.ts`, `src/seed.ts`, `src/store.ts`, `src/api.ts`, `src/view.ts`, `src/offline.ts`, `components/DemoDirector.tsx`, `components/Panels.tsx`, `components/RouteMap.tsx`, `components/WindowBar.tsx`, `components/shared.tsx`, `app/page.tsx`, `tests/*.test.ts`  
**Method:** Static audit + isolated in-memory Node 24 reproductions (`new Store(':memory:')`) + live read-only inspection of `arrival.sqlite`.

## Executive Summary & Severity Matrix

| ID | Severity | Area | Finding |
|---|---|---|---|
| **B-1** | **High** | Clock / Arrival | `arrive` teleports from any node (e.g. `K`) to `destination` without advancing `w.now`, producing `17:00–17:00` ETA and `+16 min COVERED` margin. (Observed live in `arrival.sqlite` v4.) |
| **B-2** | **High** | Position / Roads | `position` and `jump` allow moving onto phantom facility `D` in non-specialty scenarios, immediately breaking all routing (`ROUTE_UNRESOLVED`, `best: null`). |
| **B-3** | **High** | Position / Arrival | `position` ignores `c.destination`/approved route (allows `K → C` while heading to `B` — observed live in `arrival.sqlite` v3); `jump` runs while `arrived` (desyncs `position !== destination`). |
| **B-4** | **High** | Desk View / Ordering | Care-first exception `handoff` leaves `alert.status` as `'sent'`/`'received'`/`'reconfirm'`, keeping `desk` view `live === true` after `handoff` with enabled action buttons. |
| **B-5** | **Medium** | Ordering | `desk accept` succeeds *after* `crew/driver arrive` (observed live in `arrival.sqlite` v5, margin `+16`). |
| **B-6** | **Medium** | DemoDirector | `stepIndex` initializes to `0` unconditionally (no server sync), advances to `1` (`2/6`) right after Reset, fails with `409` on the B-extends-to-`17:23` branch, runs only **one** `travel` leg in step 5, silently diverts B→C, bypasses `lock.current`, and has no `useEffect` dependency array. |
| **B-7** | **Medium** | Family Links | Every `share` call creates another live DB link + version bump + audit row (observed live in `arrival.sqlite` v6–v9); two `Create family link` buttons exist; `links` is tab-local (lost on reload, never cleared on reset), hiding subbar `Revoke links` after reload. |
| **B-8** | **Medium** | WindowBar / RouteMap | `Coordination` feeds preview ETA (`B`) into `WindowBar` when `destination === null`; `Crew` and `Simulation` omit `alert` prop on `WindowBar`; `RouteMap` hides Facility `D` for `crew`/`simulation` until approved; confirmed `handoff` flips `WindowBar` to `○ UNCONFIRMED · Journey closed`. |
| **B-9** | **Medium** | Stale UI / Counts | `Audit & claims (N)` displays only `history.length`; `sendSplitDesk` swallows errors without refresh; `Desk` hardcodes accept deadlines (`17:16`/`17:23`/`17:25`), mislabels `completed` as waiting, and mixes `v.now`-relative and `START`-relative inputs; `FamilyPanel` compares wall-clock `Date.now()` to simulated `START` so it always displays `(frozen)`. |
| **B-10** | **Low** | Multi-case / API | `travel` is treated as `global`, bumping `aw02`'s version in `race`; `GET ?role=desk&facility=D` returns `200` with `facilities: []` in `normal`; `flood` is re-callable while already closed. |

## Live `arrival.sqlite` Reproduction Confirmed
- `v2`: Dispatch approved `B` (`K → J → B`, 17:00 IST)
- `v3`: Crew reported `C` (while destination was `B`)
- `v4`: Crew reported `arrive` at `B` at `17:00 IST` (teleport, ETA `17:00–17:00`)
- `v5`: Desk `B` accepted through `17:16 IST` (`margin 16`)
- `v6–v9`: Four separate `share` calls created 4 active family links

## Fixes Assigned to Wave 2
1. **Non-breaking backend hardening (`src/api.ts`, `src/lifecycle.ts`, `src/store.ts`, `src/engine.ts`, `src/view.ts`)**:
   - Block phantom `D` in `position` and `jump` when `D` is absent from `w.facilities`.
   - Block `jump` when `c.journey === 'arrived'`.
   - In `desk` view (`src/api.ts`), require `!['handoff', 'cancelled'].includes(c.journey)` for `live`.
   - In `src/api.ts` + `src/store.ts`, expose `activeLinkCount` on `dispatch` view (no tokens!).
   - In `src/engine.ts`, return `suggestedThrough: null` when `c.journey === 'handoff' || c.journey === 'cancelled'` and provide clean closed state metadata (`missingReason: 'Journey closed'`).
   - Add `activeClaims` and `totalLinks` counts in `dispatch` view; expose `alertStatus` / minimal milestone flags to `crew` view; expose `hasFacilityD` boolean (or `facilities` IDs) so `driver`/`crew`/`simulation` `RouteMap` and `nextNodes` never show phantom `D`.
   - On `accept` when `c.journey === 'arrived'`: keep compatibility for any intentional door-side check ONLY? No — add `check(c.journey !== 'arrived', 'ALREADY_ARRIVED')` if no test fails, OR check tests! (Let's check `tests/*.test.ts` before deciding.)
   - On `flood`: guard `!w.roads.closed.includes('flood')`.
   - On `travel`: in `store.ts`, only bump another case's version if its state actually changed during `recheck`.
   - On `share`: return existing active link notice via `activeLinkCount`; in UI remove duplicate subbar button, show active link count + `Revoke links` whenever `activeLinkCount > 0`.
2. **DemoDirector & UI hardening**:
   - Derive `stepIndex` from server state on mount and reset whenever `v.epoch` changes; fix `Reset` showing `2/6`; loop `travel` for all route legs; handle B-extends-to-`17:23` cleanly; add `useEffect` deps; route writes through a shared busy lock; show honest expected vs observed state.
   - Fix `WindowBar` preview vs committed ETA, `alert` prop on `Simulation`/`Crew`, `CLOSED / HANDED OVER` milestone styling when closed.
   - Fix `FamilyPanel` wall-clock vs sim-clock comparison.
   - Fix `Desk` dynamic accept deadlines, `completed` status, reconfirm reason, and consistent `v.now`-relative inputs.
