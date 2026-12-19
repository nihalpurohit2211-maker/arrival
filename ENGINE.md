# Decision engine

Run `node --test tests/engine.test.ts` under Node 24. The first test runs all ten §7 research decisions through the production matcher and road graph. The other tests cover status changes, capacity accounting, route selection and edge cases.

## Inputs and invariants

`decide(world, incident, provider = localProvider)` in `src/engine.ts` reads a snapshot without modifying it. It has no timers, network calls or database writes. The caller supplies simulated time and the most recent known node. The caller must use an incident and claims from the same snapshot. All absolute times are epoch milliseconds. Route duration bounds, handover duration and signed margin are minutes.

The crew supplies one or more unique codes, one unit per code. A named team, a machine and a slot use the same observation schema. This simulator neither diagnoses a condition nor establishes medical suitability. The public intake and update endpoints validate codes. A feed adapter should supply one valid observation per facility and resource, with explicit times and source.

1. Compute the quickest open route from the last position. No route, a case exclusion or a missing documented capability rules a facility out.
2. For each requirement, require an observation with `observedAt <= now < freshUntil` and a non-negative integer count. A missing report, stale report, future report or unknown horizon calls for verification. Fresh zero effective capacity is a known failure. A known failure takes priority over unknown facts.
3. Count distinct active cases at that facility for that resource whose claims extend through now. Gross free capacity equals the reported count minus other cases' claims, floored at zero. One case never pays twice for its reservation. The matcher also understands a synchronized net snapshot, whose count already excludes all holds. It restores the current case's existing unit for that calculation. Local writes use gross counts. A future adapter must normalize net feeds to gross on ingestion or update net counts atomically with every reservation change. A stale net count cannot safely be reused. Handoff consumption is reflected in the gross count by the lifecycle.
4. Arrival bounds equal now plus the route bounds. Provisional coverage ends at the earliest reported resource horizon. A specific active acceptance or reconfirmation request uses its own deadline for that case. An extension can therefore supersede the public horizon, but cannot cure stale evidence or a missing resource. A known short window disqualifies that option until corrected.
5. Estimated latest handoff is the maximum of latest arrival and all required preparation times, plus facility handover duration. The promise covers arrival only. Even an unavailable candidate can have a computed travel or handoff estimate for comparison. Check status before using estimates.
6. Order qualified, unverified and unavailable groups separately by latest handoff, breaking ties by ID. Every option has reasons. Keep the current destination as best while confirmed. Otherwise recommend the first qualified option or return null. Backup is the first qualified alternative to the destination, or the runner-up before approval. A recommendation never writes the destination. Closed journeys have no recommendation.

## Reading the window

`arrivalWindow(world, incident, options)` compares the newest relevant desk alert with the same snapshot's ETA. The signed margin equals (acceptance deadline − latest arrival) / 60,000. It is null without a case deadline or estimated route. Zero is covered. Expiry starts strictly after the promised time. A response is overdue at the reply deadline, which has no effect once that request has been accepted.

| Status | Operator interpretation |
| --- | --- |
| provisional | Eligible observation or pending proposal. Obtain explicit case acceptance. |
| confirmed | Valid acceptance, qualifying resources and current ETA covered. Preserve destination. |
| reconfirm | Coverage or evidence failed, or an extension is pending. Contact desk and compare backup. |
| expired | Commitment elapsed. Seek fresh approval. |
| declined, withdrawn | Previous commitment cannot be relied on. A refusal at arrival is a decline. |
| unverified | No eligible evidence, timeout or closed journey. Read the action and journey state. |
| no_route | No route to the current target or no reachable facility. Escalate. |

The status is a summary. Read reasons and journey state together, especially when failures coincide. A receipt never implies acceptance. No response or operator workflow is a vehicle stop command.

## Replacing routing

Implement `RoutingProvider.routes(world, from, to)` from `src/roads.ts`. Supply a deterministic, best-first list of valid open routes or an empty list. Fetch external matrix data before the decision transaction, validate timestamps and closures, and pass a frozen synchronous adapter as the third argument. Keep the local provider for tests and demos. Never fabricate geometry for unreachable routes.
