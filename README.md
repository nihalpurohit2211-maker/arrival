# Arrival Window

**Does the receiving hospital's commitment still cover the ambulance's latest arrival?**

Arrival Window is a local-first, deterministic emergency transport coordination prototype built for **Singularity 2.0 (PS-01: Golden-Hour Ambulance Routing & Hospital Pre-Alert, Mumbai)**. Instead of routing solely on shortest travel time or static bed counts, it continuously compares each receiving team's **time-bounded commitment** against a moving **latest ETA**—surfacing breaches mid-trip and keeping human operators in control of every diversion.

> **Simulation Notice:** This is a synthetic hackathon prototype using fictional facilities (`A · BKC`, `B · Sion`, `C · Chembur`, `D · Parel`), coded clinician-selected resource requirements, a scripted simulation clock, and a local directed road graph. It contains no real patient records, no live hospital feeds, no automated clinical diagnosis, and no real-world turn-by-turn navigation.

---

## Visual Overview

| Homepage — Scroll-Driven Aerial Descent | Command Centre — `+3 min COVERED` |
|---|---|
| ![Arrival Window homepage](artifacts/audit/screenshots-v2/home-01-descend-1366.png) | ![Dispatch command centre covered state](artifacts/audit/screenshots-v2/dispatch-1366-covered.png) |

| Flood Disruption — `−5 min BREACH` + Split Desk | Breach Math & Stage-Grouped Audit Timeline |
|---|---|
| ![Flood breach and split desk view](artifacts/audit/screenshots-v2/dispatch-1366-split-director.png) | ![Audit timeline and claims inspector](artifacts/audit/screenshots-v2/dispatch-1366-audit.png) |

---

## Key Capabilities

- **Signature Arrival Window Engine (`src/engine.ts`)**: Single deterministic derivation across all role projections with shape + text coverage states (`COVERED` >2 min, `TIGHT` 0–2 min, `BREACH` <0 min, `UNCONFIRMED`, `EXPIRED`, `DECLINED`, `WITHDRAWN`, `ROUTE_UNRESOLVED`), animated ETA-range vs. commitment-deadline timeline, minimum extension calculation, and explicit evidence tiers (`Desk-accepted`, `Phone-verified`, `Feed / provisional`, `Unverified`).
- **No Silent Diversion & Human-in-the-Loop**: Mid-trip flooding at 17:04 closes the Kurla low road (`J → B`), pushes latest ETA to 17:21 (`−5 min BREACH` against 17:16), triggers reconfirmation, and computes alternatives from the current junction. Only a human dispatcher approves switching destination.
- **Transactional Resource Claims (`src/store.ts`, `migrations/001.sql`)**: SQLite WAL transactions with `BEGIN IMMEDIATE`, idempotency keys, optimistic version checks, unique active resource constraints per case, automatic claim release on decline/withdrawal/expiry, and rollback safety.
- **Care-First Handoff Exception (`src/lifecycle.ts`)**: Missing or expired digital acceptance never blocks clinical handoff recording. Crew records factual handoff with an audited exception (`reviewRequired: true`) for dispatch review—never fabricating acceptance.
- **Offline-Resilient Mobile Roles (`src/offline.ts`, `public/sw.js`)**: Service worker shell + IndexedDB durable FIFO outbox for Driver/Crew position and arrival events. Failed replays persist; items clear only on acknowledged server writes.
- **Opt-In Foreground Device GPS (`src/gps.ts`)**: Separate from simulated Virtual Mumbai state, with live accuracy rings, fix-age staleness detection, and explicit `"Outside simulated coverage"` handling.
- **DPDP-Minded Family Tracking**: Expiring, revocable read-only links backed by SHA-256 hashed tokens. Exposes only approved destination, ETA band, 4-step progress, and update time—never exact coordinates or clinical details.
- **Local-First Ivory Atlas Map (`components/RouteMap.tsx`, `public/assets/`)**: Zero external tile dependencies, original local architectural Mumbai-inspired backdrop and isometric ambulance assets, curved Bezier corridors, animated vehicle interpolation, drag-pan/zoom, clickable hospital pins, and a `Schematic` graph inspector toggle.

---

## Run Locally (Clone or Download ZIP)

Requires **Node.js 24 LTS (`24.14+`, major `24`)** (uses built-in `node:sqlite` and native TypeScript stripping) and **`npm`**. No API keys, hosted databases, or paid services are required.

### 1. Download the project

**Option A — Git clone (recommended):**

```bash
git clone https://github.com/nihalpurohit2211-maker/arrival.git
cd arrival
```

**Option B — Download ZIP from GitHub:**

1. Click **Code → Download ZIP** on `https://github.com/nihalpurohit2211-maker/arrival`.
2. Extract the archive and open a terminal inside the extracted `arrival-master` folder (the folder containing `package.json`).

### 2. Verify Node version

```bash
node -v
# Expected: v24.14.0 or newer within v24.x
```

If you use `nvm`, run `nvm use` inside the folder (reads `.nvmrc`).

### 3. Install dependencies

```bash
npm ci
```

*(First install needs internet access to download npm packages.)*

### 4. Build, verify, and start on localhost

```bash
npm run verify
npm start
```

- `npm run verify` runs TypeScript checks, all automated tests, the canonical HTTP replay, and the production Next.js build.
- `npm start` serves the app on **`http://127.0.0.1:3000`** (`arrival.sqlite` is created automatically on first API request).
- Press `Ctrl+C` in the terminal to stop the server.
- For development with hot reload, run `npm run dev` instead of `npm start`.

### 5. Open the app in your browser

Keep all tabs on the **same host** (`127.0.0.1:3000`):

| Workspace | URL |
|---|---|
| **Homepage & Role Picker** | `http://127.0.0.1:3000` |
| **Split-View Demo Director (+3 → −5 → +7)** | `http://127.0.0.1:3000/?role=dispatch&director=1&split=1` |
| **Dispatch Command Centre** | `http://127.0.0.1:3000/?role=dispatch` |
| **Hospital Desk (B · Sion)** | `http://127.0.0.1:3000/?role=desk&facility=B` |
| **Clinical Crew (Tablet-first)** | `http://127.0.0.1:3000/?role=crew` |
| **Driver (Full-bleed Map)** | `http://127.0.0.1:3000/?role=driver` |
| **Simulation Lab** | `http://127.0.0.1:3000/?role=simulation` |

### Resetting & Troubleshooting

- **Reset the demo:** Open **Simulation Lab** (`http://127.0.0.1:3000/?role=simulation`), choose a scenario (e.g. `Normal dispatch (17:00)`), and click **Reset scenario → Confirm reset**—or click **Reset** inside the **Demo Director** bar.
- **Full database reset:** Stop the server, delete `arrival.sqlite`, `arrival.sqlite-wal`, and `arrival.sqlite-shm`, then run `npm start` again.
- **Port 3000 already in use:** Start on another port (e.g. `npm start -- -p 3100`) and open `http://127.0.0.1:3100`.
- **Running Playwright E2E:** Run `npx playwright install chromium` once, then `npm run e2e` (after `npm run build`). On Windows with Chrome already installed, set `CHROMIUM_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"`.

### 75-Second Canonical Replay

1. Open **Split-View Demo Director** (`?role=dispatch&director=1&split=1`) or press **Reset** in **Simulation**.
2. **17:00 — `B` Accepted (`+3 min COVERED`):** `A · BKC` has 0 slots. Dispatch approves `B · Sion` (10–13 min); Desk B acknowledges and accepts through `17:16`.
3. **17:04 — Flood Detour (`−5 min BREACH`):** Kurla low road floods at `Kurla Jct`. Detouring via LBS Marg moves latest ETA to `17:21` against `17:16` (`Min +5m (17:21) · Suggest 17:23 (+7m)`).
4. **Recovery — `C` Accepted (`+7 min COVERED`):** Desk B declines extension (releasing claims); operator approves `C · Chembur` (11–14 min from `Kurla Jct`); Desk C accepts through `17:25` covering `17:18`. (In the alternate branch, B extends to `17:23` and remains the destination.)
5. **Handoff & Privacy:** Create and revoke a restricted family link, drive segments to C, record arrival and handoff, and inspect consumed claims and the stage-grouped audit timeline.

---

## Verification & Scripts

| Command | Description |
|---|---|
| `npm run typecheck` | Strict TypeScript verification (`tsc --noEmit`) |
| `npm test` | Engine, lifecycle, API, race conditions (20 concurrent two-connection pairs), offline outbox, replay controls, and regression tests |
| `npm run replay` | Executes the full canonical `+3 → −5 → +7` transfer across HTTP handlers on isolated SQLite |
| `npm run build` | Production Next.js build (`webpack`) |
| `npm run verify` | Runs `typecheck`, `test`, `replay`, and `build` in sequence |
| `npm run benchmark` | Regenerates paired synthetic benchmark outputs (`BENCHMARK.md`, `results/benchmark.{json,csv}`) |
| `npm run e2e` | Runs the Playwright end-to-end replay, family link revocation, offline reload, and responsive checks |
| `node scripts/offline-browser.mjs` | Verifies the independent mobile service-worker offline shell and reconnect replay |

---

## Honest Synthetic Benchmark Summary

From [`BENCHMARK.md`](BENCHMARK.md) (`100` paired synthetic cases per policy, `standard` variant, generated via `npm run benchmark`):

| Policy | Rule | Completed | Unresolved | First Refusal / Reached | Median (min) | p90 (min) | Double Claims |
|---|---|---:|---:|---:|---:|---:|---:|
| `P0` | Nearest open route | 100 | 0 | 17 / 100 (17.0%) | 18 | 22 | 0 |
| `P1` | Capable shortest route | 100 | 0 | 17 / 100 (17.0%) | 18 | 22 | 0 |
| `P2` | Capability + fresh readiness + claims | 90 | 10 | 15 / 90 (16.7%) | 18 | 22 | 0 |
| `P3` | Arrival Window (`P2` + time coverage) | 79 | 21 | 13 / 80 (16.3%) | 18 | 21 | 0 |

**Trade-off disclosure:** On identical paired inputs where both completed, `P3` was faster in `5` closure cases, tied in `74`, and slower in `0`. However, the stricter coverage gate left **`21` cases unresolved** (including `10` peak-traffic cases whose worst-case ETA exceeded the commitment deadline) versus `10` for `P2`, requiring human phone confirmation. These numbers measure synthetic model behavior only—not clinical outcomes.

---

## Architecture & Repository Layout

```text
app/                Next.js App Router entry, API route (/api), layout, Ivory Atlas styles
components/         Role workspaces (Dispatch, Desk, Crew, Driver), HomeStory, RouteMap,
                    WindowBar, DemoDirector, AuditTimeline, ReplayControls, resources
src/                Pure decision engine, lifecycle transitions, SQLite store, API validation,
                    road graph, fixtures, offline outbox, GPS adapter, role view contracts
migrations/         Strict SQLite schema (001.sql) with partial unique active-claim index
public/             Optimized local Ivory Atlas assets (WebP/PNG) and mobile service worker
tests/              Automated unit, API, lifecycle, race, offline, and regression test suites
scripts/            Benchmark, canonical replay, Playwright E2E, and offline browser scripts
results/            Generated paired benchmark JSON and CSV outputs
submission/         Editable official-template Singularity 2.0 candidate deck & checklist
```

### Key Documentation

- [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`ENGINE.md`](ENGINE.md) · [`DATABASE.md`](DATABASE.md) · [`API.md`](API.md)
- [`OFFLINE.md`](OFFLINE.md) · [`SCENARIOS.md`](SCENARIOS.md) · [`BENCHMARK.md`](BENCHMARK.md) · [`TESTING.md`](TESTING.md)
- [`PROVENANCE.md`](PROVENANCE.md) · [`DECISIONS.md`](DECISIONS.md) · [`PROGRESS.md`](PROGRESS.md)
- [`artifacts/audit/FINAL_AUDIT.md`](artifacts/audit/FINAL_AUDIT.md) · [`artifacts/arrival-release/GATE_LEDGER.md`](artifacts/arrival-release/GATE_LEDGER.md)

---

## Safety, Privacy & Alignment

- **Primary SDG:** **SDG 3** (Good Health and Well-Being), supported by **SDG 9**, **SDG 11**, and **SDG 17**.
- **Decision Support Only:** Demo role switching is not production authentication. All capacity claims represent local reservations in this service rather than guaranteed physical hospital beds.
- **No External Runtime Dependencies:** Runs fully offline on loopback with no paid APIs, AI keys, or third-party map tiles.
