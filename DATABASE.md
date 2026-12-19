# Persistence and concurrency

Use Node 24 from the project root. `new Store(path)` opens a local SQLite file or `:memory:`. The directory must already exist. A fresh database receives `migrations/001.sql` and `seed('normal')` in a single write transaction. SQLite's user_version is 1. Unknown versions fail instead of wiping data. Keep the migration with the server when packaging.

| Table | Purpose |
| --- | --- |
| simulation | One row for epoch, clock in Unix milliseconds and directed-road overrides |
| facilities | A row per facility with JSON capabilities and observed resource counts, horizons, source, age and version |
| incidents | Case ID and optimistic version, plus a JSON snapshot including ambulance, journey, requirements, exclusions and alert history |
| claims | One unit per case, facility and required resource per allocation, with deadline and active, released or consumed state |
| events | Ordered by integer seq. Each accepted command appends one or more reasons with actor role, key, simulated time and resulting case version |
| receipts | Idempotency key, SHA-256 request fingerprint, committed case ID and version, optional random sharing nonce |
| links | SHA-256 token digest, case ID and exclusive expiry in simulated time |

## Write path

1. Begin an immediate write transaction **before** reading state. SQLite serializes writers even on separate connections. File-backed databases use WAL, FULL synchronous mode, foreign keys and an eight-second busy timeout. Readers can use `snapshot(() => ...)` for synchronous multi-query projections.
2. A matching retry returns the original result. Reusing its key with a different command fails. Fingerprinting sorts command object keys and preserves the needs array order. Failed requests leave no receipt or event.
3. When supplied, the epoch guards against prior simulation runs. Verify expected case version. New cases start at version 1 via a create command with expected version 0. Global clock, readiness and road changes bump secondary cases too. Capacity changes caused by another case's acceptance are checked against the latest state inside the next transaction.
4. Apply lifecycle guards, run the engine on the locked snapshot and claim all required resources together. The unique partial index on active (caseId, resource) prevents duplicate holds for one case. Capacity across **different** cases depends on the in-transaction availability check. Every writer must go through Store. A gross observation excludes local holds from its arithmetic until the engine subtracts other active claims. On handoff, consumption reduces reported inventory. A refreshed manual report can reconcile physical capacity.
5. Persist all changed state, event reasons and receipt before commit. Any exception rolls back the entire mutation. The compact simulator rewrites the claim projection and upserts case and facility JSON every time. A larger installation should update only affected rows, validate cross-process actor identity, and move writes to a shared transactional database. These reservations cannot control external admissions or other dispatch systems.

## Reset and retention

Simulation reset is destructive within this demo database. It reseeds the world, replaces case histories, removes family links and clears prior receipts. The reset command itself has a receipt for immediate retries. Idempotency is scoped to one run. Never replay a reset from an offline queue. Fixture data and simulated time repeat, while a random UUID epoch distinguishes runs. Include it on every queued mutation, even if the case ID and version still match. The audit is an explanation log for accepted commands, not a tamper-evident journal or a complete event-source backup.

Sharing generates a 32-byte random nonce and HMAC-SHA256 bearer token. Only the nonce and a token hash enter SQLite. A separate 32-byte key at `<db>.family-secret` (requested mode 0600) allows exact idempotent replies after restart. In-memory stores use process memory. Sharing expires after 30 simulated minutes by default, accepts 1–1440 minutes, and revoke invalidates all links for that case. Pausing the simulator also pauses expiry. Protect the database, its WAL and SHM files, and the key. Never commit or redistribute them. This is local role simulation, without production authentication.

## Verification

Run `node --test tests/race.test.ts`. Two worker threads open independent connections to the same temporary file. For each of 20 rounds, both desks target the same last slot and team with different case IDs. A shared memory barrier releases both commands together. The test checks one winner, both resources owned by the winner, no mutation for the loser and an inert duplicate retry. A separate reopen check covers private links, durable retries, version conflict and epoch invalidation. A trigger-induced failure on the final receipt write also verifies rollback of both claims, the new version and all audit rows before retry. Temporary files are removed after closing the stores.
