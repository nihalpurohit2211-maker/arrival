# Driver and crew recovery

## Try it

1. Run the app on localhost or 127.0.0.1. Approve B on the dispatcher screen and open `/?role=driver&caseId=aw01` while connected. Wait for the first successful poll and service-worker activation.
2. In that tab's browser network tools select Offline. Report at Kurla Jct once. Expect a pending report and the last known route. The app never marks a pending report as confirmed. Keep the other tabs idle for this success case.
3. Reload while offline. The service worker serves a **read-only** assignment summary, simulated ETA, device sync time in IST and pending count. A fresh browser with no installed worker cannot load the app while offline.
4. Restore connectivity. The shell reloads on the online event or on a manual retry. The app sends the same event key and waits for the server receipt. Check the dispatcher history for a single position update at J.
5. To see a conflict, repeat in a separate browser profile and advance the simulation in another connected tab before reconnecting. Expect VERSION_CONFLICT and a retained pending report. Resetting the simulation instead should produce EPOCH_CONFLICT. Use a separate profile for the next demo if a conflict remains.

## Contract

- `src/offline.ts` stores one record per [role, caseId] in IndexedDB database `arrival-window-mobile-v1`, object store `scopes`. Changes to a record use one read/write transaction. Network calls happen outside the transaction.
- `cacheView(view,role,caseId)` allowlists only the assigned route, ETA, destination, journey, position, road state, warning, identity and version metadata. `readCache(role,caseId)` returns `{view,syncedAt}` or null. Sync time comes from the device and never advances simulation time. Clinical requirements, audit, capacity, family tokens and candidates are omitted.
- `enqueue(cmd)` accepts only driver or crew position and arrival updates with an epoch, key and version. Each mobile report is written locally before transmission. The next update created against the same cached version expects the preceding command to advance the version by one. Consecutive duplicate taps on the same checkpoint collapse. No action can follow a pending arrival. There is no local reservation, destination change or simulated server confirmation.
- `pendingCount(role,caseId)` counts outstanding items. `replay(role,caseId)` drains in FIFO order and returns `{pending,error?}`. A single drain per tab and scope runs at once. Cross-tab duplicate deliveries share the same server idempotency key. Only an HTTP success with the expected case and incremented version removes the matching queue head. Network failures, malformed receipts, conflicts and resets leave work pending. The simulation epoch separates runs even when case IDs and versions repeat.
- `public/sw.js` caches only `public/offline.html`. Only failed driver and crew page navigations are intercepted. API calls and family links bypass the shell. Keep the node labels in the static fallback aligned with the road fixture.

## Limits

This is a local synthetic demo. Browser storage may be unavailable, cleared or evicted. There is no encrypted device vault, background sync when all tabs are closed, or automatic conflict resolution. Reconnect the same role and case. Contact dispatch on conflicts and verify the audit before any manual intervention. A conflicting head blocks later reports by design. Future work should add an authorised reconciliation workflow with explicit server receipts. A pending report records the checkpoint, not a device GPS trace. The simulator timestamps it at server commit. The offline shell offers no guidance for a real ambulance.

## Verification

- `node --test tests/offline.test.ts` passed five tests. They use fake-indexeddb and fresh module imports, including one exercise through the real Request handler and in-memory SQLite. A lost reply followed by retry produced two committed checkpoint updates for two queued events. The reset guard rejected an old-run event.
- `node scripts/offline-browser.mjs` passed using Playwright and a local Chromium binary supplied through CHROMIUM_PATH. Install a browser with `npx playwright install chromium` if necessary. This isolated HTTP fixture uses the actual browser IndexedDB, queue module, worker and read-only fallback with a stub receipt. It checks offline reload, cached route, pending count, automatic reconnect and replay. It runs independently of the main Next.js browser test.

The production browser replay now also exercises a genuine driver checkpoint offline, reload, reconnect and delivery through Next and SQLite. The shell probes the server after the online event and every four seconds while online to handle a browser announcing network restoration too early. See TESTING.md.
