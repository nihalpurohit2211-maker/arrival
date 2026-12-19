# Arrival Window

**Does the receiving team's commitment still cover the latest arrival?** Run a synthetic Mumbai transfer, let a real desk tab accept, then close the Kurla low road. The dispatcher sees the gap, the driver keeps an approved route and the operator decides whether to change destination.

Local hackathon simulator for Singularity 2.0 PS-01. Fictional facilities, coded requirements, scripted clock and road network. No GPS, patient records, medical advice, public deployment or external bookings. Keep the server on loopback.

## Start here

Extract the archive into a new folder. Open a terminal in the directory containing package.json. Use **Node 24 LTS, 24.14 or newer within 24.x**, including its built-in SQLite and TypeScript support. Use npm. The first install needs network access. No paid key, hosted database or AI service is required.

```sh
node -v
npm ci
npm run verify
npm start
```

Open [Dispatch](http://127.0.0.1:3000/), [Desk B](http://127.0.0.1:3000/?role=desk&facility=B), [Simulation](http://127.0.0.1:3000/?role=simulation), [Driver](http://127.0.0.1:3000/?role=driver) and [Clinical crew](http://127.0.0.1:3000/?role=crew). Keep all tabs on the same host. The SQLite file is created automatically on first API request. Stop with Ctrl+C. For editing use `npm run dev` instead of start. If 3000 is occupied use `npm start -- -p 3100` and change all links accordingly.

## First run in 75 seconds

1. In Simulation select Standard replay and Reset. This replaces the local demo database contents. Wait up to two seconds for other tabs. Initial state is already seeded on first launch.
2. Dispatch sees A with no slot. Select **Approve B**. In Desk B press **Acknowledge**. Check that no claim exists until **Accept through 17:16**. Dispatch shows **+3 min**.
3. Simulation → **Flood at 17:04**. Dispatch shows the bypass, **−5 min** and C from the junction. B automatically gets a reconfirmation request. Travel remains under human control.
4. Desk B → **Decline**. After dispatch shows declined, **Approve C**. Change the desk selector to C and **Accept through 17:25**. Dispatch now shows **+7 min**. Two active resource rows belong to one C assignment.
5. Create a family link from Dispatch. Check the 17:15–17:18 estimate, then revoke. In Simulation drive one segment to C. Clinical crew → **Arrive**, then **Handoff**. Review consumed resources and audit events. Allow a poll between tabs. For a version conflict read the new state before trying again.

Use [SCENARIOS.md](SCENARIOS.md) for failures and controls. [TESTING.md](TESTING.md) records observed runs. [BENCHMARK.md](BENCHMARK.md) includes cases where stricter coverage left more journeys unresolved. Do not claim measured patient benefit.

## Workbench

| Command | Purpose |
|---|---|
| npm run typecheck | Strict TypeScript checks |
| npm test | Engine, lifecycle, API, IndexedDB, SQLite races and rollback |
| npm run replay | Five projections and a complete transfer through HTTP handlers on isolated SQLite |
| npm run build | Optimised Next build with webpack |
| npm run verify | The four checks above in sequence |
| npm run benchmark | Regenerate BENCHMARK.md and results/ CSV and JSON |
| npx playwright install chromium | Optional local browser for QA |
| npm run e2e | After build, start a temporary loopback server with an isolated DB and run the browser replay |
| node scripts/offline-browser.mjs | Independent service worker fixture |

Read [RUNBOOK.md](RUNBOOK.md) for overnight iteration and [NEXT_STEPS.md](NEXT_STEPS.md) for the morning handover. Earlier planning files in context/ describe the pre-build state. The official submission is still a .pptx in the organisers' template.
