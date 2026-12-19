# Transfer · Singularity 2.0 PS-01

**Last updated 18 December 2026 · Research complete · Application not built**

Open **PS01-research.md** alongside this file. It contains the source review, exact commit links, eight-way comparison, sample code, rubric, pitch and benchmarks. The supplied [problem statement.pdf](https://chatgpt.com/library?file_id=libfile_6ceea231f0c081919361288061054717&account_id=personal) is authoritative. If working outside ChatGPT, put the PDF and both Markdown files at the workspace root.

## Start here

One person owns integration, assisted by Antigravity and OpenCode. Budget one or two focused days. The Round Zero deliverable is a .pptx using the organisers’ official template. The prototype is optional. The template was not supplied with this brief. Do not claim a custom presentation follows it. The final event has four tracks and may use a different problem.

**Working name** — Arrival Window. A Mumbai emergency transport decision-support simulator. Its strongest visual is an ETA band crossing the time through which a receiving hospital has agreed to accept the case.

**Already done** — Read both PDF pages, retrieved seven GitHub source snapshots, reviewed core code and failure paths, ran targeted checks for six projects, reviewed Java source without running it, checked three ReadyRoute evaluation hashes and ran ten original JavaScript decision assertions. The original example is embedded in section 7 of the research file. No app, authenticated integration, city dataset, clinical evaluation, live dispatch, deck or full benchmark exists yet. No competitor code is included in the example.

**Next action** — Freeze the scripted example, build the dispatcher and desk together and record the first clean run. Avoid spending the opening hours on paid APIs, deployment, account systems or a generic dashboard.

## Decision log

| Decision | Reason |
|---|---|
| One Next.js app, TypeScript, SQLite, Node runtime, two tabs, two-second polling | One integration owner and a tight deadline |
| Scripted clock, directed roads, three fictional hospitals and clearly labelled simulated data | Repeatable demonstration that works without external services |
| Human approval for movement changes | The brief protects clinical judgement and prohibits delaying the vehicle |
| Desk report, receipt, acceptance and handoff are distinct | A green status must have an identifiable source and expiry |
| Active claims are local to the shared service | A hospital can still withdraw or receive unrelated patients |
| Use existing solutions as research | Only AMBUROUTE has a verified project licence in the reviewed copies. Check event rules before reuse and retain full MIT notice for any incorporated MIT code. |
| Prioritise screenshots and a narrated failure case | Communication is five of the thirty marks and the formal submission is the deck |

## Canonical replay

1. At 17:00 a fictional crew in Kurla specifies required resources. A takes 5–7 minutes with zero slots. B takes 10–13 and C takes 14–17. The desk at B accepts through 17:16. Latest arrival 17:13 leaves **+3 minutes**.
2. At 17:04 a simulated closure removes B’s original path. Its detour takes 14–17 more minutes from the current position. Latest arrival 17:21 creates a **−5 minute** gap. The vehicle is never held waiting for the UI.
3. Request reconfirmation and display C, now 11–14 minutes away with provisional availability through 17:25. B declines. Invalidate B, release its claim and notify the operator. Preserve history.
4. Operator approves C and the second desk accepts through 17:25. Latest arrival 17:18 gives **+7 minutes**. Send the family only approved destination, ETA, status and timestamp.
5. Reset and show A winning when it has capacity. Then show all feeds missing. Unknown must remain unverified. If refused at the door, preserve the ID, log the refusal, start routing from the facility entrance and exclude the refuser.
6. Show a late B acceptance being rejected after C takes over. If the desk extends B instead of declining, demonstrate that the crew can retain B without an unnecessary switch.

## Implementation contract

- Keep one shared definition of Facility, Observation, Case, Route, Claim and Event. See the research file, section 5. Store absolute times with explicit timezone. Display IST. Keep the simulated clock separate from wall time.
- Pure function input includes current time, position, requirements, road alternatives, observations, active claims and case version. Output ranked provisional options, separate call list, rejected options with reasons, and coverage status of the existing acceptance.
- For gross counts subtract claims from other cases. Exclude unsafe paths, missing capabilities and zero effective capacity. Stale or unknown essentials need verification. Check that latest ETA falls within the commitment. Rank by max(latest arrival, prepared time) plus handover. The same case never subtracts its own slot twice.
- Keep journey status separate from alert status. Journey moves from open to en route to arrived to handed over. Refusal can reopen an arrived case. Each desk request moves from sent to received to accepted, declined, timed out, withdrawn or superseded as appropriate. Receipt cannot imply acceptance.
- Server validates actor, target, event key, case version and capacity inside the write transaction. A replay of the same successful event returns the prior response. Reject obsolete replies. Close claims on diversion and reconcile consumed beds at handoff.
- Cache only the necessary assignment summary and timestamp. Store unsent status events in IndexedDB. Reconnect in order. Keep failures queued and display conflicts. No offline action can create a confirmed bed on its own.
- Receiving payload uses an opaque ID, coded need, relevant structured details, ETA and timestamp. No unrestricted notes, identifiers, phone or exact home address. Family response has a separate allowlist and revocable expiring access. Use synthetic cases only.
- Keep real, manual, simulated, estimated and stale labels visible. No claims of legal compliance, clinical advice or proven impact.

## Copy-ready instructions for the coding tools

### Integration owner

> Read transfer.md and sections 5–8 of PS01-research.md. Inspect the existing workspace before changing anything. Build a local Next.js TypeScript demo with one Node server, SQLite and a deterministic clock. Start by freezing shared types and the 17:00 / 17:04 fixtures. Own the database, event API and integration. Provide reset, step, desk reply and role-specific views. Show the two tabs exchanging a real persisted event before adding visual polish. Keep all movement decisions human-approved. Track tests and actual completion in transfer.md. Do not publish, copy rival source or invent test results.

### Task A · Decision engine and fixtures

> Work only on the decision module, fixtures and their tests. Use the shared contract. Reproduce the ten original assertions in section 7, then add expired observation, duplicate claim, multiple resources, last known position and all-paths-blocked cases. Return reason codes and signed margins. Keep the engine pure, use directed graph alternatives, and never call a remote service. Document the exact test command. Do not edit shared contracts without coordinating with the integration owner.

### Task B · Dispatcher and crew

> Work only on dispatcher and crew components against shared props. Create a light, compact operator screen. Show a route schematic, three comparable candidates, a visible ETA band crossing a commitment line, text labels for +3, −5 and +7, and one primary operator action. Show current location, manual override, call fallback, age of the last sync and decision history. Handle no options, a stale response and loss of connectivity. Check desktop and phone widths. Keep all business decisions in the shared engine.

### Task C · Desk and family

> Work only on the hospital and family components. The desk sees a coded card and actions for receipt, acceptance through a time, refusal and withdrawal. The family component accepts only its minimal response type. Show time of the last update. Never infer acceptance from delivery. Write UI checks for duplicate taps, a response after diversion and a revoked family link. Do not edit persistence or ranking.

### Integration and validation

> Merge one task at a time. Run type checks, unit tests and production build using the project’s package manager. Open dispatcher and hospital views together and run the complete replay twice. Trigger concurrent last-slot claims, a duplicate response, a late acceptance, withdrawal, no network, reload, failed replay and at-door refusal. Inspect role payloads. Capture screenshots of the most important changes. Write down failures honestly. Do not count a mocked button as an integration.

## Progress checklist for the next session

- [x] Official brief, source audit, feasibility comparison and provisional ranking
- [x] Standalone example passes ten logic checks
- [ ] Obtain official template and check any additional reuse terms
- [ ] Freeze types, fixtures and source labels
- [ ] Implement live desk exchange and deterministic reset
- [ ] Verify +3 → −5 → +7 and a nearest-ready control
- [ ] Test no-feed, refusal, two-claim race and late reply
- [ ] Test recovery after reload and failed sync
- [ ] Compare nearest, static capability, current readiness and arrival-window policies with identical inputs
- [ ] Capture screenshots and fill official deck
- [ ] Rehearse a short explanation and keep an offline backup

## Evidence and maintenance

Only the first two checkboxes are complete. Reopen the research report for exact file links if a finding is challenged. No periodic re-research is necessary unless upstream revisions or permissions change.

Judge on problem relevance, innovation, technical implementation, feasibility and scalability, impact and SDGs, and presentation. Each is out of five. The report’s proposed 27/30 is an optimistic target tied with ReadyRoute, dependent on strong communication and completed evidence. Do not present it as a result. SDG 3 is primary, supported by 9, 11 and 17.

After each work session append date, commit, working features, tests actually run, unresolved issues and next action below. Keep assumptions distinct from measured results.

| Date | Milestone | Evidence | Next |
|---|---|---|---|
| 18 Dec 2026 | Research and replay logic | Seven pinned repo reviews and ten passing standalone assertions | Start the local two-tab prototype |
