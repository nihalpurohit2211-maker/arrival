# Architecture & Shared Contracts — Arrival Window

## 1. System Architecture Map
```
[Browser Tabs: Dispatch / Desk / Crew / Driver / Simulation / Family]
   │  GET /api?role=...&caseId=... (2s poll) | GET /api?token=... | GET /api?benchmark=1
   │  POST /api (application/json, <=16KiB, same-origin, idempotency key)
   │  [Crew/Driver offline] -> IndexedDB (arrival-window-mobile-v1) -> FIFO replay + SW (public/sw.js)
   ▼
[app/api/route.ts] ──► [src/api.ts: validateCommand, getView, familyView]
                              │
                              ▼
                       [src/store.ts: SQLite WAL + BEGIN IMMEDIATE]
                        ├── migrations/001.sql (simulation, facilities, incidents, claims, events, receipts, links)
                        ├── [src/lifecycle.ts: apply(world, case, cmd, log)]
                        └── [src/engine.ts: decide(), arrivalWindow(), effective()]
                                   └── [src/roads.ts: localProvider.routes(), nodes, edges]
                                   └── [src/seed.ts: normal, ready, missing, blocked, race]
```

## 2. Integration Owner Controlled Contracts (FROZEN unless owner approves)
Per `AGENTS.md`, **one integration owner** controls:
- `src/domain.ts`, `src/view.ts`, `src/api.ts`, `migrations/*.sql`, `package.json` / `package-lock.json`, `app/page.tsx`, final merges & webpack builds.

### Core Types (`src/domain.ts`)
- **20 Resource Codes (`codes`)**: `slot`, `team`, `icu`, `ventilator`, `trauma`, `cardiology`, `neurosurgery`, `obstetrics`, `blood`, `ct`, `mri`, `wideBore`, `paediatrics`, `oxygen`, `theatre`, `dialysis`, `isolation`, `stroke`, `burns`, `bariatric`.
- **Entities**: `Observation` (`gross` | `net`, `simulated` | `manual`, `observedAt`, `freshUntil`, `availableThrough`, `preparedAt`, `version`), `Facility` (`A`, `B`, `C`, `handover: 2`), `Edge` (`pickup`, `express`, `local`, `flood`, `north`, `bypass`, `east`, `west`, `exit-a`, `exit-b`, `exit-c`, `across`), `Claim` (`active` | `released` | `consumed`), `Alert` (`sent`, `received`, `accepted`, `reconfirm`, `declined`, `withdrawn`, `timeout`, `expired`, `superseded`, `refused`, `completed`), `Incident` (`open` | `enroute` | `arrived` | `handoff` | `cancelled`), `Decision` (`options`, `best`, `backup`, `window`).
- **22 Commands**: `create`, `approve`, `ack`, `accept`, `decline`, `withdraw`, `reconfirm`, `arrive`, `refuse`, `handoff`, `cancel`, `needs`, `position`, `readiness`, `travel`, `advance`, `flood`, `road`, `peak`, `reset`, `share`, `revoke`.

### 5 Role Contracts & Family Allowlist (`src/view.ts`, `src/api.ts`)
| Role | Allowed `GET /api` Projection | Allowed `POST /api` Commands |
|---|---|---|
| `dispatch` | Base + `position`, `positionAt`, `roads`, `route`, `eta`, `warning`, `decision`, `alert`, `caseIds`, `needs`, `facilities`, `claims`, `allClaims`, `casesSummary`, `history` | `approve`, `cancel`, `reconfirm`, `share`, `revoke`, `create`, `needs` |
| `desk` | Base + `alert` (own facility only), `facilities` (own facility only); `needs` & `eta` ONLY during live alert for current destination; no other desk, route, position, audit, or case list | `ack`, `accept`, `decline`, `withdraw`, `refuse`, `readiness` |
| `crew` | Base + `position`, `positionAt`, `roads`, `route`, `eta`, `warning`, `needs`, `decision` | `position`, `needs`, `arrive`, `handoff` |
| `driver` | Base + `position`, `positionAt`, `roads`, `route`, `eta`, `warning` (NO `needs`, `decision`, `facilities`, `claims`, `history`) | `position`, `arrive` |
| `simulation` | Base + `position`, `positionAt`, `roads`, `route`, `eta`, `warning`, `decision`, `alert`, `caseIds` | `travel`, `advance`, `road`, `peak`, `flood`, `reset` |
| **Family (`?token=...`)** | **Exactly 4 fields**: `{ destination, eta, status, updatedAt }` (`status`: journey or `under_review`; `eta: null` on stopped alert; `404 INVALID_LINK` on expired/revoked/reset) | Read-only (no POST) |

### Geographic Mapping Extension Contract (Additive, Server-Authoritative)
- `src/roads.ts` remains the single routing truth (`nodes`: `K`, `J`, `L`, `A`, `B`, `C`; `edges`: 12 directed edge IDs).
- Geographic coordinates (WGS84 lat/lng for Kurla, Kurla Jct, LBS Marg, BKC, Sion, Chembur and polylines keyed by `Edge.id`) may be added as a static client/shared map layer (`components/mapGeometry.ts` or optional metadata) strictly keyed to `src/roads.ts` IDs, never overriding `localProvider.routes()`.
- Offline/no-tile fallback renders the labelled SVG schematic cleanly.

### Non-Negotiable Safety Invariants
1. No silent diversion, delayed vehicle, inferred diagnosis, hidden missing data, simulated confirmation on receipt, or automatic conflict discard.
2. All operations human-approved; `reset` isolated to demo DBs in tests (`:memory:` or temp dir).
3. Explicit `.ts` imports for `src/` and `tests/`; Node 24; webpack production build.
