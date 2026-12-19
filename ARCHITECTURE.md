# Runtime and ownership

One Node 24 Next.js process serves the browser and the App Router endpoint. SQLite is local. A browser can navigate between roles or keep them open in independent tabs. Only the simulation commands advance time. The UI can disappear without losing committed state.

## From operator action to new assignment

1. app/page.tsx reads the role and case from the URL, polls every two seconds, and sends one JSON command with case version, epoch and idempotency key. Components in components/ receive server projections. Driver and crew checkpoint and arrival actions go through IndexedDB before sending.
2. app/api/route.ts lazily opens Store. src/api.ts validates the exact field set, origin and role. Each GET builds an explicit projection inside a consistent read transaction. An invalid token returns no tracking data.
3. src/store.ts locks before checking receipts and current state. A duplicate committed command gets its original receipt. Reset, creation and link management are special transactions. Other commands call src/lifecycle.ts on the private working copy. A failed guard rolls back every change.
4. src/engine.ts computes operational eligibility, latest handoff, stable preference, backup and arrival coverage using src/roads.ts. These functions read only supplied state. The lifecycle writes claims for all selected resources upon explicit acceptance. On coverage loss it issues a reconfirmation while retaining the approved destination. A road event can change the route to the same destination. Only dispatch approval changes hospitals.
5. Store increments versions, persists projections, events and receipt together. The next poll reflects the new state. The server timestamps accepted events using the simulated clock. The browser alone records real sync age. See DATABASE.md and API.md.
6. scripts/replay.ts calls the Request handler directly. scripts/browser.mjs uses an isolated production server, temporary SQLite and real UI buttons. scripts/benchmark.ts runs a separate simplified paired outcome model so actual desk outcomes stay hidden from rankers.

## State machines

| Stream | Valid progression |
|---|---|
| Journey | open → enroute on approval → arrived on crew report → handoff after valid commitment. Cancel before completion. A refusal reopens at the entrance. A diversion supersedes the old assignment without changing case ID. |
| Desk | proposal logged on approval → sent → optional received → accepted. Decline while pending, withdraw after acceptance, request reconfirmation or extend, expire, time out, supersede, refuse at arrival, complete on handoff. |
| Hold | none → active on explicit acceptance → renewed, released on invalidation, or consumed at handoff. A brief recheck retains the hold until resolved or timed out. |
| Family | dispatch issues an opaque read link → valid until simulated expiry, reset or revoke. No clinical data or precise movement. |

An approval against a qualified alternative can override ranking. A desk report alone cannot reserve. The last route can remain visible with a warning during review. A case can still record real-world observations of movement without an accepted destination. A complete lack of evidence produces a call action. Telephone verification is represented by a manual desk update. There is no actual phone service.

## Extension points

- Replace src/seed.ts and the directed fixture in src/roads.ts for a different city. Update node and facility input allowlists, shell labels and simulation presets. Preserve engine semantics. A future routing adapter must freeze its external response before the SQLite transaction.
- Ingest hospital records through a validated boundary with explicit count convention, resource ID, observation age, preparation and horizon. The current write path accepts manual gross values. Keep stale values visible for explanation. Do not infer a specialist or equipment from hospital size.
- A pilot needs authenticated actors scoped to cases and desks, secure delivery, identity and retention policies, device management, external resource reconciliation, service monitoring and independent safety review. A single local writer and full-world snapshots suit a three-site demo. For scale, partition snapshots, track row revisions, transactionally lock resource rows and run conflict tests before changing delivery or storage.
