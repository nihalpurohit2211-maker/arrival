# Arrival Window v2 — Independent Adversarial QA & Visual Re-Audit (`FINAL_AUDIT.md`)

**Auditor:** Agent 7 — Independent Adversarial QA & Visual Re-Audit Judge *(did not author v2 UI/map components)*  
**Target:** `Arrival-Window` v2 (`artifacts/audit/screenshots-v2/`, `src/`, `components/`, `app/style.css`, `tests/`)  
**Test & Invariant Runs:** `node --test tests/*.test.ts` (**39/39 pass**, 2.96s) + isolated `:memory:` adversarial checks *(never touched `arrival.sqlite`)*  
**Verdict:** **7.9 / 10 (119.2 / 150) — Finalist-grade leap (+2.5 / 10 over Phase 1's 5.4 / 10), just shy of 8.5+ due to ~7 quick remaining polish bugs.**

> **Bottom line for the team:** Phase 2 transformed Arrival Window from a *"great backend trapped in a 4/10 toy UI"* into a genuinely compelling, cohesive **7.9/10** finalist product. The illustrated Mumbai corridor map, editorial scroll chapters, `1280×720` projector-safe Dispatch fold, embedded ETA-vs-deadline `Timeline` bar, live Device GPS marker, green `ACCEPTED` Desk, grouped clinical `Needs` editor, amber Family `under_review` screen, and hardened backend invariants are real wins. I am **not** inflating this to 8.5+ because independent visual + code inspection caught real remaining defects that a sharp judge will notice within 30 seconds (wrong `Extend +5m → 17:23` arithmetic, `Simulation` `WindowBar` still crushed inside a `310px` rail, letterboxed map slabs at `390px`/`1440px`/`1920px`, `DemoDirector` showing `3/6` on a `v9` recovered state, `Crew` 3-card stack at `768px`, and `Report at {n}` / `enroute` tokens).

---

## 1. Before vs. After Scoreboard (15 Categories, Brutally Honest)

| # | Category | Before | After | Δ | Evidence-Based Justification (v2 Screenshots + Code) |
|---:|---|---:|---:|---:|---|
| 1 | **First impression** | 4.0 | **8.2** | **+4.2** | `home-01-descend-1366.png` & `home-1920-hero.png` look editorial and confident; `home-02/03/04` ivory map story is stunning. Docked for Bandra-Worli Sea Link photo vs. Kurla–Sion–Chembur geography, mobile `home-390-mobile.png` nav wrap + no map preview, and `home-03` showing `B · declined` prematurely during reconfirm (`HomeStory.tsx:795`). |
| 2 | **Visual originality** | 5.5 | **8.5** | **+3.0** | Cohesive Ivory Atlas palette, illustrated Mumbai corridor, isometric ambulance sprite, hatched red breach timeline, and serif editorial home stand far apart from generic dark-mode hackathon templates. |
| 3 | **Typography & readability** | 6.0 | **8.0** | **+2.0** | Humanized resource labels (`Admission slot`, `ED team`, `Wide-bore CT/MRI scanner`), consistent uppercase `AW01`, crisp tabular numerals, clean ticks. Docked for raw `Report at {n}` & `(J → C)` (`MobileWorkspaces.tsx:317,676`), lowercase `enroute`, truncated `AW01 · Ku` on 390px, and **`Extend +5m → 17:23` math mismatch** (`WindowBar.tsx:94`). |
| 4 | **Layout & information hierarchy** | 4.5 | **7.4** | **+2.9** | Huge win: `dispatch-1280-start.png` fits the full `WindowBar` + `Approve & pre-alert B` above the fold; `<hr>` dots fixed (`style.css:74`); `Needs` & `Family` balanced. Docked for: `Simulation` `WindowBar` still trapped in the `310px` rail (`Panels.tsx:259`), `Crew` 3-up cards still stacking at `768px` (`style.css:2719,2748`), `#DAE4E3` map letterboxing at `1440`/`1920`/`390`, blank `Split Desk` column, and `ReplayControls` inline status wrap. |
| 5 | **Map quality** | 2.5 | **7.8** | **+5.3** | Biggest jump. Real stylized Mumbai corridor, curved Bézier roads, crisp `FLOODED` badge, zero `Kurla Jct` / `B · Sion` label-ring collisions, **live Device GPS dot + accuracy ring** (`driver-390-gps-inside.png`), explicit outside-coverage banner. Docked for `#DAE4E3` letterboxing (`RouteMap.tsx:568` `meet` vs inner `slice`), huge vertical dead space on `390px` mobile, clipped `AW01 · Ku` header chip, and slightly tight GPS pill at `390px`. |
| 6 | **Interaction quality** | 5.0 | **7.6** | **+2.6** | Drag/pan/hover/click-to-select map, dynamic `Desk` deadlines (`computeAcceptUntil`), `DemoDirector` mount+epoch sync & B-extend branch, clear `Family` progression. Docked for `DemoDirector` not re-syncing `stepIndex` on same-epoch external actions (`3/6` on `v9` recovered state), `Split Desk` lacking readiness/deadline context, and `Desk` bottom bar keeping all disabled buttons flat. |
| 7 | **User experience** | 4.5 | **7.5** | **+3.0** | `family-390-under-review.png` is production-grade; `crew-768-needs.png` is vastly easier to scan; `desk-1366-accepted.png` uses green `ACCEPTED` and unclipped decline input; outside-coverage GPS preserves real fix cleanly. Docked for `Report at {n}` / `(J → C)` / `enroute`, mixed handoff button heights (`MobileWorkspaces.tsx:669-686`), and confusing `Extend +5m → 17:23`. |
| 8 | **Functional completeness** | 6.5 | **8.3** | **+1.8** | All 5 roles + Family link + GPS dot + outside coverage + 8 presets + 20 resources + care-first handoff + split desk + audit + Demo Director + `activeLinkCount` + `hasFacilityD` + 39/39 passing tests. Gaps: `crew-768-care-first-handoff.png` absent in v2 set; `dispatch-1366-audit.png` & `claims.png` mis-captured in harness (see §5). |
| 9 | **Backend correctness** | 8.0 | **8.8** | **+0.8** | 39/39 tests pass; B-2, B-4, B-5, B-7, B-10 confirmed fixed in isolated `:memory:` checks (`src/api.ts`, `src/lifecycle.ts`, `src/store.ts`). Docked honestly for B-1 (`arrive` still teleports from `K` at `17:00` with `eta=[0m,0m]`) and B-3 partial (`position` allows off-route `K → C` while destination is `B`). |
| 10 | **Simulation realism** | 4.0 | **6.6** | **+2.6** | Visually feels like a real Mumbai corridor rather than a textbook graph, with curved roads, flood closure, and dynamic deadlines. Still discrete segment jumps, no ambient traffic/fleet motion, and zero-time `arrive` teleport (`B-1`). |
| 11 | **Technical innovation** | 6.5 | **8.2** | **+1.7** | Visual ETA-range vs. Committed-through `Timeline` embedded in `WindowBar` (red hatched breach overshoot, clean green covered interval) makes the signed-commitment thesis legible in 0.2 seconds. Strong evidence tiers, freshness gates, and care-first handoff. Minor dock: `Extend +5m → 17:23` label bug. |
| 12 | **Healthcare workflow credibility** | 6.0 | **8.0** | **+2.0** | Amber `Destination under review`, green `ACCEPTED`, human clinical labels, no silent diversion, phone-verified vs. desk-accepted differentiation, care-first handoff never blocked, `desk` view locked down post-handoff. Minor dock: `Report at {n}`, `enroute`, `B-1` teleport, bare `Split Desk`. |
| 13 | **Relevance to problem statement** | 7.5 | **8.5** | **+1.0** | Directly communicates dynamic emergency routing, Mumbai flood disruption, expiring commitments, and honest simulated-vs-production boundaries. |
| 14 | **Demo reliability** | 5.5 | **7.9** | **+2.4** | `1280×720` fold gate passed; `qa-v2-report.json` reports `0` consoleErrors, `0` pageErrors, `0` externalRequests, `0px` horizontal overflow across all 7 tested viewports; 39/39 tests pass; double-flood & accept-after-arrive blocked. Docked for `DemoDirector` same-epoch desync, `Simulation` right-rail overflow, and mis-captured audit/claims shots. |
| 15 | **Hackathon competitiveness** | 5.0 | **7.9** | **+2.9** | Jumped from middle-of-the-pack (**5.4**) to a **strong finalist contender (7.9)**. Knocking out the 6–7 remaining P1/P2 defects below pushes it cleanly into **8.5–9.0** territory. |

**Total:** **81.0 / 150 (5.4 / 10)** → **119.2 / 150 (7.9 / 10)**  (**+38.2 raw / +2.5 avg**)

---

## 2. Defect Checklist — Phase 1 UI Defects (`D-01` .. `D-15` + key P2s)

| ID | Sev | Status | Evidence (v2 Screenshot / File:Line) |
|---|---|---|---|
| **D-01** | P0 | **PASS** | `dispatch-1366-*.png`, `home-02/03/04.png`: Blank wireframe boxes replaced by curated Ivory Atlas Mumbai corridor illustration + curved Bézier edges + isometric ambulance. *(Minor follow-up: eliminate `#DAE4E3` letterboxing at `390`/`1440`/`1920`.)* |
| **D-02** | P0 | **PASS** | `driver-390-gps-inside.png`, `RouteMap.tsx:403-408,795-817`: Blue Device GPS dot + accuracy ring renders inside Mumbai bounds with `◎ Device GPS` legend; `driver-390-gps-outside.png` shows amber outside-coverage banner preserving real coords. |
| **D-03** | P0 | **PASS** | `dispatch-1280-start.png`: Full `WindowBar` + `Approve & pre-alert B` fit cleanly above the fold (`qa-v2-report.json` also confirms `dispatch-1366` `bottom: 744/768`, `dispatch-1280x650` `652/650`). |
| **D-04** | P0 | **PASS** | `home-01..04-1366.png`: Zero card/node overlap; clean chapter progression (`01 DESCEND` → `02 MATCH` → `03 COMMIT & ADAPT` → `04 ARRIVE`); docked `WindowBar` sits cleanly in bottom-left; clickable chapter indicator on right. *(Minor nit: `HomeStory.tsx:795` shows `B · declined` prematurely during flood reconfirm before decline.)* |
| **D-05** | P0 | **PASS** | `family-390-under-review.png`, `shared.tsx:157,255`: Amber `◐ Destination under review` badge + amber reassurance notice + filled emerald `Approved` dot + filled amber `On the way` dot + hollow future dots. |
| **D-06** | P0 | **PARTIAL** | `dispatch-1366-claims.png` shows `3/6 · 3 · Desk B declines extension` synced with `Observed: B · BREACH (−5 min) · enroute`. **HOWEVER**, `DemoDirector.tsx:125-152` only re-derives `stepIndex` on mount or `v.epoch` change — NOT same-epoch external actions. Evidence: **`dispatch-1366-recovered.png`** displays **`3/6 · Desk B declines extension`** while `Observed` is **`C · COVERED (+7 min) · enroute` (`v9`)**! |
| **D-07** | P1 | **PARTIAL** | `dispatch-*`, `crew-768-status-accepted.png`, `home-03/04`: `WindowBar` CSS Grid looks razor sharp on wide layouts. **FAIL in Simulation:** `Panels.tsx:259-268` still renders `WindowBar` (with `compact`) **inside the `310px` right rail**, squeezing the timeline and clipping milestones below the fold (`simulation-1366-breach.png`). |
| **D-08** | P1 | **PASS** | `crew-768-status-accepted.png`: `● Sent  ● Receipt  ● Accepted  ○ Arrived  ○ Handoff` matches `Desk-accepted`! `Panels.tsx:263` now passes `alert={v.alert}` to Simulation's `WindowBar` (milestone dots clipped below fold in `simulation-1366-breach.png`, code verified). |
| **D-09** | P1 | **PASS** | `app/style.css:74` sets `hr { width: 100%; height: 1px; border: 0; }`; orphan `<hr>` dots are completely gone in `simulation-1366-breach.png`. |
| **D-10** | P1 | **PASS** | `dispatch-1366-breach.png`, `dispatch-1366-split-director.png`, `crew-768-status-accepted.png`: Zero label collisions with `Kurla Jct` breach ring, `B · Sion` destination ring, or `C · Chembur`. |
| **D-11** | P1 | **PARTIAL** | `crew-768-needs.png`, `dispatch-1366-start.png`, `dispatch-1366-claims.png`: Clinical resource labels (`Admission slot`, `ED team`, `Wide-bore CT/MRI scanner`) and `AW01` casing are **fixed**. **Still leaked:** `MobileWorkspaces.tsx:317,676` still renders **`Report at {n}`** (`Report at C`, `Report at L`), `driver-390-sim.png` banner still shows **`(J → C)`**, and `crew-768-status-accepted.png` displays lowercase **`enroute`**. *(Also `crew-768-care-first-handoff.png` not present in v2 screenshots to visually re-verify exception wording.)* |
| **D-12** | P1 | **PASS** | `desk-1366-idle.png` & `desk-1366-accepted.png`: Informative idle card, crisp **green** `✓ ACCEPTED` badge in queue and header, clearly labelled `Minutes from now (sim)` input, completely unclipped `"No ICU/bed capacity at this time"` decline input. *(Minor nit: disabled buttons remain flat in one bottom row even after acceptance.)* |
| **D-13** | P1 | **PASS** | `MobileWorkspaces.tsx:49` filters `if (e.to === 'D' && !v.hasFacilityD) continue` and `api.ts:195,203` computes `hasFacilityD` from `w.facilities`. Phantom `D` is eliminated. |
| **D-14** | P1 | **PASS** | `DeskWorkspace.tsx:10,89-90` computes `primaryAcceptUntil` dynamically via `computeAcceptUntil(v, facility)` and `customAcceptUntil` from `v.now + minutesFromNow * MIN`. |
| **D-15** | P1 | **PASS** | `WindowBar.tsx:155-248` embeds a crisp visual ETA-range vs. Committed-through `Timeline` track with red hatched overshoot on breach (`dispatch-1366-breach.png`), solid bar on covered (`dispatch-1366-covered.png`), and `+5m` suggestion tick. *(See **new bug N-01**: `Extend +5m → 17:23` arithmetic label mismatch!)* |
| **D-16** *(P2)* | P2 | **PASS** | `crew-768-needs.png`: Beautifully grouped, spaced, readable clinical categories with `selected` counters. |
| **D-17** *(P2)* | P2 | **FAIL** | `crew-768-status-accepted.png` + `app/style.css:2719,2748`: `.ia-crew-trio` still collapses to `1fr` at `@media (max-width: 820px)` instead of `520px`, stacking 3 huge full-width cards for `enroute` / `Kurla Jct` / `Connected`. |
| **D-18** *(P2)* | P2 | **FAIL** | `MobileWorkspaces.tsx:669-686`: Still mixes `ia-btn-sm` (`Report at {n}`) beside `ia-btn-secondary` (`Arrive`). `crew-768-care-first-handoff.png` not re-captured in v2. |
| **D-20** *(P2)* | P2 | **FAIL** | `simulation-1366-breach.png` + `ReplayControls.tsx:272`: `<small role="status">` still sits inline in `.actions`, wrapping `Ready ·` / `6s per segment` awkwardly beside `Step forward`. |
| **D-21** *(P2)* | P2 | **FAIL** | `dispatch-1366-split-director.png` + `DispatchWorkspace.tsx:806-905`: Split Desk still shows only `Alert RECONFIRM · ETA 17:18–17:21` and 3 buttons — zero readiness chips, `Committed through`, or `Reply by` deadline. |
| **D-23** *(P2)* | P2 | **PASS** | `HomeStory` navbar deduplicated cleanly (`How it works`, `Platform`, `Simulation`, `Choose a workspace`). |

---

## 3. Backend & Simulation Checklist (`B-1` .. `B-10`) + 15 Adversarial Invariants

### `B-1` .. `B-10` Verification

| ID | Sev | Status | Evidence |
|---|---|---|---|
| **B-1** | High | **NOT FIXED** | Isolated `:memory:` check: `arrive` from `K` at `17:00` still returns `200`, `now=0m`, `pos=B`, `eta=[0m, 0m]` (UI adds a soft early-arrive warning note, `MobileWorkspaces.tsx:326`). |
| **B-2** | High | **PASS** | Isolated `:memory:`: phantom `D` blocked with **`409`** in both `position` and `jump` (`src/lifecycle.ts:265,279`). |
| **B-3** | High | **PARTIAL** | `jump` while `arrived` blocked with **`409`** (`lifecycle.ts:263`). `position` still permits off-route adjacency moves (e.g., `K → C` while heading to `B`). |
| **B-4** | High | **PASS** | Isolated `:memory:` after care-first exception `handoff`: Desk B view returns `journey: 'handoff'`, `destination: null`, `hasNeeds: false`, `hasEta: false` (`src/api.ts:179-193`). *(Raw `alert.status` stays `'sent'` in JSON but is gated cleanly.)* |
| **B-5** | Med | **PASS** | Isolated `:memory:`: `desk accept` after `arrive` blocked with **`409 ALREADY_ARRIVED`** (`lifecycle.ts:126`). |
| **B-6** | Med | **PARTIAL** | `DemoDirector.tsx` now syncs on mount + `v.epoch`, handles B-extend branch, loops all route legs, has `useEffect` deps, and shares `busyExternal`. **Still missing:** updating `stepIndex` on same-epoch external transitions (`dispatch-1366-recovered.png` shows `3/6` at `v9`). |
| **B-7** | Med | **PASS** | Isolated `:memory:`: `dispatch.activeLinkCount === 1` (`src/store.ts:108`, `src/api.ts:240`). Single `Create family link` button in subbar (`dispatch-1366-recovered.png`). |
| **B-8** | Med | **PARTIAL** | `Crew` filled dots fixed; `hasFacilityD` added; closed `handoff` sets `suggestedThrough: null` + `missingReason: 'Journey closed (handed over)'`; `dispatch-1366-start.png` shows `UNCONFIRMED` with no fake preview ETA. **Remaining:** Simulation `WindowBar` still squeezed in `310px` right rail. |
| **B-9** | Med | **PASS** | `DeskWorkspace.tsx:10` dynamic deadlines; `Audit (9) · Claims (2)` & `Audit (10) · Claims (2)` live counts; `splitError` displayed (`DispatchWorkspace.tsx:812`); no fake `(frozen)` label in `family-390-under-review.png`. |
| **B-10** | Low | **PASS** | Isolated `:memory:`: double `flood` rejected **`409`**; `GET ?role=desk&facility=D` returns **`404 FACILITY_NOT_IN_SCENARIO`** (`api.ts:177`); `store.ts:234` guards unchanged-case version bumps. |

### 15 Adversarial Invariants (`node --test` + isolated `:memory:` via `handle()`)
- **`node --test tests/*.test.ts`**: **39 pass, 0 fail** (2.96s)
- **I1** Family allowlist strictly returns `[destination,eta,status,updatedAt]` (zero PII/coords/needs/roads) — **PASS**
- **I2** Foreign `Origin` CSRF guard rejects with `403` — **PASS**
- **I3** Phantom `D` blocked in `position` (`409`) — **PASS**
- **I4** Phantom `D` blocked in `jump` (`409`) — **PASS**
- **I5** No silent diversion on flood closure (`destination='B'`, `BREACH`, `margin=-5`) — **PASS**
- **I6** Double `flood` rejected (`409`) — **PASS**
- **I7** Crew scrubbed `alert.status` projection present (`reconfirm`) — **PASS**
- **I8** Dispatch exposes `activeLinkCount=1` (no raw tokens leaked) — **PASS**
- **I9** Desk B isolation (`facilities.length === 1`); Desk D returns `404` — **PASS**
- **I10** `jump` (`409`) and `accept` (`409`) blocked when `arrived` — **PASS**
- **I11** Care-first `handoff` never blocked (`200`); Desk view closed (`destination:null`, no `needs`/`eta`) — **PASS**
- **I12** Idempotency key replay returns `200` with zero double version bump — **PASS**
- **I13** Stale `version` rejected with `409` — **PASS**
- **I14** `hasFacilityD === false` in normal scenario — **PASS**
- **I15** Closed journey sets `suggestedThrough: null` and `missingReason` containing `'closed'` — **PASS**

---

## 4. New / Remaining Honest Defects to Fix Before Pitch (Ranked)

| New/Open ID | Sev | Defect & Exact Location | Quick Fix |
|---|---|---|---|
| **N-01** | **P1** | **Wrong extension arithmetic label in `WindowBar`:** `dispatch-1366-breach.png` prints **`Extend +5m → 17:23`** when `Committed through` is **`17:16`** (`17:16 + 5m = 17:21`, NOT `17:23`!). `WindowBar.tsx:94` mixes `minExtensionMin` (`5m`, to reach margin `0`) with `suggestedThrough` (`17:23`, which is `+7m` from `17:16` to clear `TIGHT`). | Print `Extend +${Math.ceil((w.suggestedThrough - w.deadline)/MIN)}m → ${time(w.suggestedThrough)}` (i.e. `Extend +7m → 17:23`), or `Min +5m (17:21) · rec. 17:23`. |
| **N-02 / D-07** | **P1** | **Simulation `WindowBar` trapped in `310px` rail:** `simulation-1366-breach.png`, `Panels.tsx:259-268`. Crushes timeline and clips milestone dots below fold. | Move full-width `WindowBar` (drop `compact`) out of the right card to span below `.ia-sim-grid`. |
| **N-03** | **P1** | **Map letterboxing (`#DAE4E3` slabs) at `390px`, `1440px`, `1920px`:** `driver-390-*.png` (tiny ~180px map in ~500px tall box!), `dispatch-1440-start.png`, `dispatch-1920-start.png`. `RouteMap.tsx:568` uses outer `preserveAspectRatio="xMidYMid meet"` while inner image uses `slice`. | Match container height with `aspect-ratio` or use `preserveAspectRatio="xMidYMid slice"` (plus tighten mobile `.ia-map-canvas` height). |
| **N-04 / D-06** | **P1** | **`DemoDirector` step badge desyncs on same-epoch external actions:** `dispatch-1366-recovered.png` shows `3/6 · Desk B declines extension` on `v9` (`C · COVERED +7m`). `DemoDirector.tsx:125-152`. | Derive displayed stage dynamically from `v` when `!runningRef.current`, or show `Live stage: X/6` distinctly from scripted button. |
| **N-05** | **P1** | **`driver-390-*.png` truncates `AW01 · Ku` header chip** next to toolbar buttons (`Fit Ambulance Route + − Schematic`). | Hide or wrap `.ia-map-head` toolbar nicely below `480px`. |
| **D-17** | **P2** | **`Crew` trio cards stack at `768px`:** `crew-768-status-accepted.png`, `app/style.css:2719,2748`. | Move `.ia-crew-trio` single-column rule from `@media (max-width: 820px)` to `@media (max-width: 520px)`. |
| **D-20** | **P2** | **`ReplayControls` status wraps awkwardly next to `Step forward`:** `simulation-1366-breach.png`, `ReplayControls.tsx:272`. | Put `<small role="status">` on its own line (`display: block; width: 100%;`). |
| **D-21** | **P2** | **`Split Desk` pane lacks readiness/deadline context:** `dispatch-1366-split-director.png`, `DispatchWorkspace.tsx:806-905`. | Add `Committed through`, `Reply by`, and `slot`/`team` readiness chips inside `.ia-split-body`. |
| **D-11 / D-18** | **P2** | **Raw `Report at {n}`, `(J → C)`, `enroute`, mixed handoff button heights** (`MobileWorkspaces.tsx:317,669-686`). | Use `nodes[n]?.label ?? n`, `En route`, and uniform button heights. |
| **N-06** | **P2** | **`HomeStory.tsx:795` shows `B · declined` prematurely during flood reconfirm** (`home-03-adapt-1366.png` contradicts `Desk-accepted` / `REPLY BY 17:05:30` below). | Gate `'B · declined'` on `showC` (or post-decline sub-range), showing `'B · reconfirm'` during breach! |
| **N-07** | **P2** | **Mobile `home-390-mobile.png` navbar wraps awkwardly** & hides any map preview. | Stack/compact mobile nav links cleanly (`flex-wrap` with clean spacing). |
| **B-1** | **P2** | **`arrive` teleports from `K` to `B` at `17:00`** (`eta=[0m, 0m]`). | Acceptable if intentional for fast live demos, otherwise advance clock or document clearly as demo shortcut. |

---

## 5. Audit Harness Notes (Transparency)
- **`dispatch-1366-audit.png`** in `screenshots-v2/` actually captured the **Split Desk** screen (duplicate of `dispatch-1366-split-director.png`), not the Audit drawer.
- **`dispatch-1366-claims.png`** actually captured the **Audit `Event timeline (10)` tab** scrolled to `CLAIMS` (not the `Claims inspector` tab).
- **`crew-768-care-first-handoff.png`** was not present in `screenshots-v2/`.
- I did **not** assume those missing views passed; they are recorded as unverified visually in v2.

---

## 6. Honest Hackathon Verdict
- **Phase 1:** **5.4 / 10** — *Strong thesis & backend, killed in 5 seconds by map/fold/UI flaws.*
- **Phase 2 (Now):** **7.9 / 10** — *Strong finalist contender.* You can demo this live right now on a `1280×720` projector without embarrassment and impress judges immediately with the Mumbai corridor map, hatched breach timeline, live Device GPS, amber Family screen, and rigorous backend.
- **To hit 8.5–9.0 / 10 (1–2 hours of surgical polish):** Fix **N-01** (`Extend +7m → 17:23`), **N-02** (move Simulation `WindowBar` below grid), **N-03** (SVG `slice`/aspect-ratio letterboxing), **N-04** (`DemoDirector` live stage sync), **D-17** (`Crew` 3-up `@media 520px`), **D-20** (`ReplayControls` line break), **D-21** (`Split Desk` readiness/deadline), and **N-06** (`B · reconfirm` label). Zero backend rewrites needed.
