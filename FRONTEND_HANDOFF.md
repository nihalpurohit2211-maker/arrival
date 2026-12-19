# Frontend handoff

Use Node 24 with the project scripts from README. Keep one server and several tabs on the same origin. All times inside HTTP payloads are absolute epoch milliseconds. The header shows simulation time in IST. The offline banner uses device wall time rendered in IST. There is no external map service or AI dependency.

## Screens

| URL from local root | What it shows and controls |
| --- | --- |
| /?role=dispatch&caseId=aw01 | Proposed route, ETA band, commitment, backup, candidate reasons, approve, request reconfirmation, family links, audit, claims, new case and cancellation |
| /?role=desk&caseId=aw01&facility=B | This facility's own readiness and incoming card. Receipt does not make a claim. Choose an IST deadline and explicitly accept, extend, decline, withdraw or record refusal after arrival. Switch desk via the hospital selector. |
| /?role=crew&caseId=aw01 | Route, checkpoint report, arrival, handoff, codes and qualification reasons. Search filters 20 resource codes locally. Only selected codes leave the form. |
| /?role=driver&caseId=aw01 | Approved route, next segment, warnings, checkpoint report and arrival. No hospital ranking or clinical form. |
| /?role=simulation&caseId=aw01 | Flood, time advance, segment travel, peak, per-edge closure and multiplier, scenario reset. Reset replaces all demo incidents. |
| /?token=… | Dispatcher-generated link with four fields only. The family panel omits clinical details, telemetry, position and role navigation. Link validity follows simulation time. |

A role selector is a local demo switch. Do not treat it as verified identity. The deck should explicitly label all sites and journeys synthetic. The driver view is a simulated schematic, unsuitable for live navigation.

## Component ownership

- app/page.tsx owns URL parsing, polling, command envelopes, pending states and connection recovery. It loads the query in the browser after hydration. Direct links and browser history use normal navigation. Mobile layouts use CSS at actual viewport widths. No simulated device mode is required.
- components/shared.tsx owns navigation, IST formatting, the timeline and the separate FamilyPanel. Timeline expects the server's signed margin in minutes. The band uses earliest and latest, with a dark marker at deadline. Without an assignment the chart may preview the recommendation without a commitment.
- components/RouteMap.tsx draws the exact route edges against the fictional coordinates in src/roads.ts. Green marks a proposed or assigned path, red dashed segments are closed, the blue marker is the last reported checkpoint. Route.path indexes nodes. Do not invent a route when the server returns null.
- components/Panels.tsx owns each form and screen. app/style.css defines responsive layout and colors. Navigation has a fixed desktop rail and wraps into a horizontal role row on narrow screens. Do not add hover-only actions.
- src/domain.ts, src/view.ts and API.md define the shared wire types and field permissions. Read these before changing UI props. Do not import the store or rerank options on the client.

## Network contract

1. GET /api with the screen's query parameters. Default to dispatch and aw01. Desk requests must include facility. Poll every 2 seconds. GET with token alone returns Family, never View. On an invalidated token clear old state. A new assignment propagates after the next successful read.
2. POST /api as application/json with role, caseId, version, epoch, a unique key and the action type plus only the permitted fields. All desk replies and dispatcher reconfirmation carry facility and alertId. A failed write must leave server state authoritative. Review the error, refresh, then make a fresh decision. Never silently rebase a stale acceptance. A successful response carries caseId and version, plus token when issuing a family link.
3. Crew and driver position and arrive commands are written to IndexedDB before transmission. A replay failure keeps the original item. Polling retries in order. Conflicts require manual review. Cached views omit clinical data. Offline reload falls back to a read-only shell after service worker installation. See OFFLINE.md for boundaries.
4. For a replacement map, keep the route-provider adapter server-side. Send only the required path geometry. No patient fields belong in tile requests. Treat real GPS and externally verified capacity as separate future integrations.

## Regression checks

Use npm run build followed by npm run e2e with Chromium installed. Keep button names used by scripts/browser.mjs stable or update the browser checks alongside the components. Also manually review keyboard focus, long audit text, expanded rejection reasons, a pending queue conflict and a changed requirement after acceptance. Review the crew, driver and family responses in network tools after every contract change.
