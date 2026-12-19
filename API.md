# Local HTTP API

One App Router handler at `/api` in the Node process owns the SQLite connection. Use the same local origin for all tabs. This is a synthetic simulator. Roles are caller-selected for demonstrations. The API restricts actions and projections per role but does **not** verify the person selecting the role or the desk. Anyone with local access can act as dispatch, issue links or reset all data. Keep it bound to loopback. The role picker and a family token are unsuitable as a production access-control system.

The machine-readable source contracts are [domain.ts](src/domain.ts) and [view.ts](src/view.ts). Validation and projections are in [api.ts](src/api.ts). All absolute times use integer Unix milliseconds. Display Asia/Kolkata. Route durations, handover cost and signed margins use minutes. No patient names, contacts, free text or GPS coordinates are accepted.

## GET /api

Poll every 2 seconds. Responses are JSON with private, no-store caching. Each GET reads one SQLite snapshot. Use `?role=dispatch&caseId=aw01`. Role is required. Case defaults to aw01. Desk additionally requires `&facility=B`. Unknown and duplicate query fields are rejected. GET has no side effects on the simulation clock.

Every role view includes `role,now,caseId,version,epoch,updatedAt,journey,destination`. Destination is an operator-approved facility ID or null. Journey is open, enroute, arrived, handoff or cancelled. Epoch identifies the simulation generation. Current approval and hospital acceptance are separate fields.

| Role | Additional fields |
|---|---|
| driver | position, positionAt, roads, route, eta, optional warning. No resource list or options. |
| crew | Driver fields plus needs and decision |
| simulation | Driver fields plus decision, latest alert or null, caseIds |
| dispatch | Simulation fields plus needs, facilities, this case's claims and history in event order |
| desk | facilities containing only the selected facility, alert containing that desk's latest alert or null. During a live alert for the current destination, also needs and eta. At arrival that desk still sees destination and journey even if the alert expired. Otherwise destination is null and journey is the placeholder open. No other desk's alert, route, position, audit or case list. |

- `eta` is [earliest, latest] or null. `route` is null or path (ordered node IDs), edges (directed IDs), low, high, observedAt, version and source. `roads` contains closed edge IDs, multipliers keyed by edge ID, peak and version. Read the static local geometry and optional alternative paths from [roads.ts](src/roads.ts).
- `decision` contains options, best and backup (IDs or null), and window containing status, margin, deadline and action. Missing margin/deadline is null. Option fields are id, name, status, reasons, route, earliest, latest, handoff and through. Status is qualified, unavailable or unverified. A provisional through time does not commit a facility. See [ENGINE.md](ENGINE.md).
- `alert` has id, facility, status, sentAt, replyBy and until. Until is null until accepted. Status is sent, received, accepted, reconfirm, declined, withdrawn, timeout, expired, superseded, refused or completed.
- `facilities` entries have id, name, capabilities, handover and observations. Observations hold resource, count, basis, source, observedAt, freshUntil, availableThrough, preparedAt and version. A missing observation is unknown.
- `claims` entries contain caseId, facility, resource, until and status (active, released or consumed). Claims change through lifecycle commands only. `history` entries contain at, caseId, version, role, type, reason and key. One command can emit multiple audit entries at the same version.

### Family read

Use `GET /api?token=<opaque-token>` alone. It returns exactly destination, eta, status and updatedAt. Status follows the journey, with under_review during an enroute commitment or routing problem. ETA remains visible during reconfirmation but is withheld after decline, withdrawal, timeout, expiry or refusal. Access expires at the issued simulation deadline, including equality. Revoke invalidates all links for this case. Reset invalidates every link. Invalid, expired and revoked links all return 404 INVALID_LINK. URLs may enter browser history or server access logs. Use these links only with synthetic data and do not share the local server.

## POST /api

Use application/json, max 16 KiB. Same-origin browser requests only. For a trusted local script omit Origin. Send one command per request. A complete first approval after normal reset is shown below. Include the current epoch in real clients, especially when queuing actions.

```json
{"role":"dispatch","type":"approve","caseId":"aw01","version":1,"key":"run1-approval","facility":"B"}
```

The five fields role, type, caseId, version and key are mandatory. Epoch is optional for simple scripts. Without epoch the server cannot distinguish versions reused across resets. Case IDs are aw followed by 2–12 digits. Use synthetic IDs only. Keys are global within a simulation. Use crypto.randomUUID() for each distinct action. Key, epoch and alertId accept 1–128 ASCII letters, digits, dots, hyphens, underscores or colons. Version is the current nonnegative integer from GET. Send 0 for a new incident. Reset ignores version. Supply only the additional fields listed below.

| Role | type | Additional input and behavior |
|---|---|---|
| dispatch | create | New caseId in envelope. Optional needs. Opens at K with slot and team by default. |
| dispatch | approve | facility. Recompute eligibility, log proposal and approval, supersede prior live alert, send a new alert and start travel. |
| dispatch | cancel | Release current claims and close. |
| dispatch | reconfirm | facility, alertId. Request a new response on an accepted alert. A coverage breach also triggers this automatically. |
| dispatch | share | Optional minutes (1–1440, default 30). Response also contains token. |
| dispatch | revoke | Revoke every family token for the case. |
| dispatch or crew | needs | needs array replacing all requirements. Invalidates live commitments and sends a fresh request. |
| crew or driver | position | position, the adjacent reachable graph node ID. Does not advance time. |
| crew or driver | arrive | Report actual arrival at approved destination. Separate from handoff. |
| crew | handoff | Requires confirmed acceptance on arrival. Reconcile claimed inventory. |
| desk | readiness | facility, resource, count (integer 0–10000), optional until (coverage horizon). Manual gross observation fresh for 30 simulated minutes. Horizon defaults to now + 30 minutes. |
| desk | ack | facility, alertId. Receipt only. |
| desk | accept | facility, alertId, until. Commit or extend through the absolute deadline. Claims every required resource in one transaction. |
| desk | decline | facility, alertId. Decline pending request including reconfirmation. |
| desk | withdraw | facility, alertId. Withdraw commitment while en route. |
| desk | refuse | facility, alertId. Refuse at arrival, reopen at that node and exclude the refuser. |
| simulation | advance | minutes, integer 1–1440. Reevaluate all cases without moving. |
| simulation | travel | Move to the next node on the approved route and advance by that edge’s upper duration. |
| simulation | flood | Canonical event. Set 17:04, K or J to J, close flood edge and recalculate. |
| simulation | peak | Toggle peak traffic. |
| simulation | road | edge and at least one of closed (boolean), multiplier (number 1–10). Set closed false to reopen. |
| simulation | reset | Optional scenario normal (default), ready, missing, blocked or race. Replaces all demo data, audit and prior idempotency history, and changes epoch. |

Facilities A, B and C. Nodes K, J, L, A, B and C. Edges pickup, local, flood, north, bypass, east, west, exit-a, exit-b, exit-c and across. Needs is a nonempty array of distinct codes from slot, team, icu, ventilator, trauma, cardiology, neurosurgery, obstetrics, blood, ct, mri, wideBore, paediatrics, oxygen, theatre, dialysis, isolation, stroke, burns and bariatric. Each requires one unit. Resource is one of those codes. All deadlines are positive absolute timestamps.

### Responses and conflicts

HTTP 200 returns `{"caseId":"aw01","version":2}` plus token only for share. Read a fresh view after success. Retry a lost response with the exact command including key and original version. The receipt returns the original response, even if later actions have advanced the case. Never retry with a guessed new version. Refresh after a conflict and let the operator decide.

| HTTP | JSON error examples |
|---|---|
| 400 | INVALID_JSON, INVALID_ROLE, INVALID_QUERY, MISSING_ALERTID, UNKNOWN_FIELD, INVALID_NEEDS |
| 403 | FORBIDDEN, ORIGIN_DENIED |
| 404 | NOT_FOUND, INVALID_LINK |
| 409 | VERSION_CONFLICT, EPOCH_CONFLICT, KEY_CONFLICT, CASE_EXISTS, STALE_ALERT, INVALID_TRANSITION, NOT_QUALIFIED, CAPACITY_OR_COVERAGE |
| 413 / 415 | BODY_TOO_LARGE / JSON_REQUIRED |
| 500 | INTERNAL_ERROR |

The error body is `{"error":"VERSION_CONFLICT"}` with the relevant code. Unsupported methods are handled by Next.js. The API does not provide raw writes to claims or audit, a patient record, live navigation, medical inference or a public messaging gateway.
