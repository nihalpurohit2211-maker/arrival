# Arrival Window — Brutal Independent Hackathon Audit (Phase 1)

**Auditor:** Agent 1 — Independent Hackathon Judge (15 years judging & shipping software)  
**Target:** `Arrival-Window` (local release screenshots + live source code)  
**Verdict:** **5.4 / 10 (81.0 / 150) — Not finalist-ready today.**  
**One-line summary:** *An 8/10 backend and product thesis trapped inside a 4/10 map, broken responsive layout, and unfinished UI polish.*

> **Bottom line for the team:** Your core thesis—signed, expiring Arrival Windows with hard capability/freshness gates, provenance tiers, non-blocking care-first handoff, and strict role projections—is genuinely stronger than 90% of hackathon entries. Your execution *above the glass* undermines it in the first 5 seconds. Judges do not open `src/api.ts` during a 3-minute pitch; they see a hero card covering a chopped-off hospital label, a 6-node textbook graph surrounded by blank white sticky notes, a clipped 1280×720 action bar, a collapsed `<hr>` dot in Simulation, a green warning pill on the Family screen, and raw `wideBore` / `no_desk_acceptance` strings.

---

## 1. Scoreboard (15 Categories, Brutally Honest)

| # | Category | Score | Justification (Evidence-Based) |
|---:|---|---:|---|
| 1 | **First impression** | **4.0 / 10** | `home-01-descend.png`: hero card covers `A · BKC (no slot)`, opaque white ellipses blot half the canvas, and 11 blank white shadow rectangles look like failed wireframe loaders. `home-02-match.png` slices `A · BKC` in half at the top edge. |
| 2 | **Visual originality** | **5.5 / 10** | Ivory Atlas palette (`#f5f5f0`, `#123b3a`, `#237b57`, serif hero) stands out sharply from dark-mode neon-cyan hackathon clichés. Dragged down by straight-line graph visuals, placeholder boxes, and raw HTML-looking Desk/Crew forms. |
| 3 | **Typography & readability** | **6.0 / 10** | Good tabular numerals (`font-variant-numeric: tabular-nums`), readable contrast, crisp desktop Dispatch headers. Hurt by raw internal tokens (`wideBore`, `no_desk_acceptance`, `slot · team`, `Report at L`, `aw01` vs `AW01`), clipped decline input (`No ICU/bed capacity at th`), and detached wrapped margin badges. |
| 4 | **Layout & information hierarchy** | **4.5 / 10** | Solid 3-column skeleton on 1366×768 Dispatch, but fails at **1280×720** (`dispatch-1280-start.png`: `WindowBar` and primary CTA cut off at the fold), implodes inside the narrow `310px` Simulation rail (`simulation-1366-breach.png`), wastes huge vertical space in `Desk` idle and `Crew` status, and collapses `<hr>` elements into tiny dots inside flex cards. |
| 5 | **Map quality** | **2.5 / 10** | A 6-node straight-line DAG with blank white rectangle "buildings." No real Mumbai coastline, no Mithi River, no road curves, no street hierarchy, no scale, no districts, **Device GPS dot is never rendered** (`driver-390-gps-inside.png`), `D · Parel` is hidden while a `Report at D` button exists, and node labels collide with breach/destination rings (`Kurla Jct`, `B · Sion`). |
| 6 | **Interaction quality** | **5.0 / 10** | Preview highlight, zoom/schematic controls, drawers, and split polling work. Hurt by `DemoDirector` state desync (`1/6 Reset` while case is `v5 BREACH`), unexplained disabled buttons (`Flood at 17:04`, Desk idle bar), hardcoded `17:16 / 17:23 / 17:25` deadlines, cryptic `Report at L/C/A/D` buttons, and no map drag-to-pan or node clicking. |
| 7 | **User experience** | **4.5 / 10** | Clinicians face camelCase DB keys (`wideBore`) and raw snake_case (`no_desk_acceptance`). Drivers get node letters (`J → L → B`, `Report at L`) and no GPS marker. Desk operators get an unlabelled `25` input and clipped decline box. Families see a **green** `"Destination under review"` badge and **hollow circles** for completed steps. |
| 8 | **Functional completeness** | **6.5 / 10** | Broad end-to-end scope: 5 roles + restricted Family link, phone attestation, 8 presets, 20 resources, care-first handoff exceptions, GPS watch + coverage bounds, offline queue/replay plumbing, split desk, Demo Director, stage-bound assertions. Docked for unrendered GPS marker, missing Crew/Sim `alert` milestone state, and misfiring scroll chapters. |
| 9 | **Backend correctness** | **8.0 / 10** | Best part of the project. `src/api.ts` enforces strict command allowlists, role permissions, origin/CSRF/content-type/16KB body guards, atomic SQLite snapshots, strict `familyView` object construction, optimistic locking (`version`, `epoch`, `key`), and deterministic lexicographic Dijkstra routing. Minor gap: `crew` view omits scrubbed alert milestone booleans for `WindowBar`. |
| 10 | **Simulation realism** | **4.0 / 10** | Deterministic `+3 → −5 → +7` breach/diversion flow and `1.5×` peak multipliers are solid. However, 6 straight-line nodes (`D` hidden), discrete segment jumps instead of animated travel, zero ambient traffic/fleet activity, and hardcoded `START + 16/23/25 MIN` commitments make it feel like a state-machine test harness rather than a live city corridor. |
| 11 | **Technical innovation** | **6.5 / 10** | Strong conceptual engineering: signed commitment margin (`COVERED / TIGHT / BREACH`), explicit evidence tiers (`Desk-accepted` / `Phone-verified` / `Feed`), freshness gates ("unknown is not zero"), and non-blocking handoff exceptions. Docked because the UI never visualizes the arrival window timeline (`Timeline` in `shared.tsx:97` is completely unused!). |
| 12 | **Healthcare workflow credibility** | **6.0 / 10** | Gets operational safety right: no silent diversion, no inferred diagnosis, phone attestation for silent desks, care-first handoff never blocked, family PII stripped. Hurt by raw technical strings, amber `ACCEPTED` pill in Desk queue, green `"Destination under review"` pill in Family view, and missing countdown urgency cues. |
| 13 | **Relevance to problem statement** | **7.5 / 10** | Squarely addresses dynamic emergency matching, corridor disruption rerouting, multi-role coordination, and honest prototype provenance boundaries. Loses points because the hero/map fails to convey Mumbai's real corridor chaos vividly during a demo. |
| 14 | **Demo reliability** | **5.5 / 10** | Local SQLite + zero paid APIs + Reset flow are reliable foundations. High live-demo risk from: `1280×720` projector clipping the main CTA, `DemoDirector` showing `1/6` on a `v5` breach state, Home scroll chapters misaligning/overlapping, and GPS toggle appearing broken on the map. |
| 15 | **Hackathon competitiveness** | **5.0 / 10** | Currently loses in the first 30 seconds on visual/map impression before judges notice the rigorous backend. Fixing the P0/P1 defects below would plausibly lift this from a middle-of-the-pack **5.0** to an **8+ finalist**. |

**Total:** **81.0 / 150** (**5.4 / 10 average**)

---

## 2. What Is Actually Good (Keep These!)

1. **Backend architecture & security hygiene (`src/api.ts`)**: Strict command validation, per-role permissions, CSRF/origin/size checks, atomic SQLite snapshots, idempotency keys, optimistic concurrency (`version`/`epoch`), and an explicit allowlist `familyView` builder. Do not weaken any of this.
2. **Domain thesis & safety invariants**: Hard capability/freshness gates, explicit provenance tiers (`Desk-accepted` vs `Phone-verified` vs `Feed / provisional`), no silent diversion, and non-blocking care-first handoff with audited exceptions.
3. **Ivory Atlas palette**: Calm ivory (`#f5f5f0`), deep forest (`#123b3a`), emerald (`#237b57`), amber (`#b7791f`), and vermilion (`#cf483d`) are visually cohesive and appropriate for clinical operations—keep the palette, fix the execution.
4. **Transparency / Provenance table (`HomeStory.tsx:396-424`)**: Calling out exactly what is simulated vs. what plugs into production (OSRM, hospital census, MDT) instantly builds judge trust.

---

## 3. Defect Register (Every Major Defect)

### P0 — Demo-Breaking / Trust-Breaking Defects

#### D-01 · Map looks like a 6-node textbook graph with blank wireframe boxes
- **Evidence:** `home-01-descend.png`, `dispatch-1366-start.png`, `dispatch-1366-breach.png`, `driver-390-sim.png`, `crew-768-status.png`, `simulation-1366-breach.png`; `components/RouteMap.tsx:11-23, 160-200`, `components/HomeStory.tsx:194-209`.
- **Expected behavior:** A recognizable, atmospheric Mumbai corridor map (Kurla–BKC–Sion–Chembur–Parel) with curved arterial roads, real-feeling coastline/Mithi River/Thane Creek, district blocks/labels, subtle street hierarchy, and clean hospital markers that make the route story immediately visceral.
- **Actual behavior:** Straight lines connecting 6 dots, plus 9–11 blank white rectangles with grey drop shadows (`CITY_BLOCKS`) floating randomly—even overlapping road lines and sitting next to nodes like unstyled skeleton loaders or sticky notes.
- **Why it matters:** Map quality is **2.5/10** and is the centerpiece of every screenshot and demo screen. Judges immediately read blank-box straight-line SVGs as "toy prototype."
- **Severity:** **P0**
- **Recommended fix:** Replace `CITY_BLOCKS` and bare straight segments with curated Ivory Atlas cartographic layers: accurate stylized Mahim Bay / Mithi River / Thane Creek contours, secondary street grid, curved Bézier arterial corridors matching the directed road graph, subtle district labels (BKC, Kurla, Sion, Chembur, Parel), park tints, scale/compass micro-cue, and cleaner hospital pin silhouettes.
- **Responsible agent:** **Agent 2 Maps**

#### D-02 · Device GPS fix is never rendered on the map
- **Evidence:** `driver-390-gps-inside.png` shows `Location (DEVICE): 19.0650, 72.8780 (±25m)` (inside Mumbai coverage bounds), yet the map shows zero GPS marker or accuracy ring and keeps the ambulance pinned at `Kurla Jct`. Code: `components/RouteMap.tsx:29, 349-373` accepts `gpsFix` prop but only checks `gpsFix.outsideCoverage` at line `393` for a footer text chip.
- **Expected behavior:** When `gpsFix.mode === 'device'` and the fix is inside coverage (`fresh` or `low_accuracy`), render a distinct live GPS blue/teal dot + proportional accuracy ring mapped into SVG coordinates, clearly distinct from the simulated/last-reported road-graph node.
- **Actual behavior:** Switching to Device GPS silently changes only a text card below the map; visually, the map looks broken/frozen.
- **Why it matters:** Breaks credibility during any live GPS or mobile demo; directly hides a feature the team already built in `src/gps.ts`.
- **Severity:** **P0**
- **Recommended fix:** Add a clean WGS84-to-corridor projection helper in `RouteMap.tsx` (matching `MUMBAI_BOUNDS` in `src/gps.ts:27-32`) and render a pulsing/ringed Device GPS marker + accuracy radius labeled `GPS (±25m)` when inside coverage. Show a clear banner/badge when `stale`, `low_accuracy`, `denied`, or `outsideCoverage`.
- **Responsible agent:** **Agent 2 Maps**

#### D-03 · Primary CTA (`WindowBar`) is cut off above the fold at 1280×720
- **Evidence:** `dispatch-1280-start.png`; `app/style.css:546-554, 580-585`.
- **Expected behavior:** The entire Dispatch workstation—including the pinned `WindowBar` and its primary button (`Approve & pre-alert B` / `Ask B to extend`)—fits cleanly above the fold on both `1366×768` and `1280×720` (standard hackathon projector resolution).
- **Actual behavior:** At `1280×720`, `.ia-map-head` wraps toolbar buttons onto a second line, pushing `.ia-map-canvas svg` (`max-height: 340px`) downward so the bottom half of `WindowBar` (and the entire primary action button + step strip!) is sliced off below the fold.
- **Why it matters:** Most hackathon demo projectors and laptops run at 1280×720 or scaled 1366×768. Judges literally cannot see or click the headline feature without scrolling.
- **Severity:** **P0**
- **Recommended fix:** Keep `.ia-map-head` single-line (`flex-wrap: nowrap`, compact button padding) at `>=1024px`, cap `.ia-map-canvas svg` using viewport-responsive height (e.g., `max-height: clamp(220px, calc(100vh - 360px), 360px)`), and tighten vertical padding/gaps inside `.ia-main`, `.ia-subbar`, and `.ia-command-layout`.
- **Responsible agent:** **Agent 4 Dispatch/Desk** (coordinate CSS tokens with **Agent 3 Design System**)

#### D-04 · `HomeStory` hero card, clouds, and `WindowBar` collide with the map across scroll chapters
- **Evidence:** `home-01-descend.png` (card covers `A · BKC (no slot)`; giant white ellipses obscure `B · Sion` and roads), `home-02-match.png` (`A · BKC (no slot)` sliced in half at top edge and buried behind card), `home-03-adapt.png` (shows `04 · ARRIVE` instead of `03 · COMMIT & ADAPT`! And `WindowBar` covers the ambulance and road to `C`), `home-04-arrive.png` (map tail bleeds awkwardly above `#rules` with `WindowBar` straddling the seam); `components/HomeStory.tsx:139-151, 178-365`, `app/style.css:1273-1344`.
- **Expected behavior:** Every scroll chapter frames the corridor cleanly beside/opposite the copy card with zero overlapping labels, readable chapter transitions, clear `+3 → −5 → +7` progression visible on scroll, and clean handoff into `#rules`.
- **Actual behavior:** Absolute-positioned scene SVG zooms/translates `A · BKC` out of frame and underneath the left overlay card; `home-01` hides the actual chapter 1 title with `progress < 0.18`; `home-03` skips visually to chapter 4; and the illustrative `WindowBar` crashes into the ambulance at the bottom-left.
- **Why it matters:** This is the **first impression** (4.0/10). If the homepage feels sloppy and overlapping, judges discount the entire app before clicking a workspace.
- **Severity:** **P0**
- **Recommended fix:** Switch `.ia-story-sticky` to a deliberate 2-column split (text/narrative column left, clean framed map canvas right) on desktop so the card can **never** cover map nodes, dock the illustrative `WindowBar` neatly beneath the map (not on top of roads), remove opaque blob ellipses or make them subtle feathered mist strictly in chapter 0, and add explicit clickable chapter dots (`01–04`) + properly calibrated scroll ranges (`+3` → `−5` → `+7`).
- **Responsible agent:** **Agent 6 Home/Crew/Driver/Family**

#### D-05 · Family view renders `"Destination under review"` in **GREEN** and leaves completed step dots **hollow**
- **Evidence:** `family-390-active.png`; `components/shared.tsx:177-182, 191-198`, `app/style.css:729-739, 1112-1134`.
- **Expected behavior:** When `f.status === 'under_review'` (route disruption / reconfirmation), the status badge should use amber warning styling (`ia-band-warn`). Completed progress steps (`Approved`, `On the way`) should display filled emerald dots matching `WindowBar`.
- **Actual behavior:** `FamilyPanel` hardcodes `className="ia-band ia-band-ok"` (green!) for every status including `under_review` and `cancelled`! And `.ia-step-dot` fill styles are scoped only to `.ia-step-strip li.is-done .ia-step-dot`, never `.ia-family-steps li.is-done .ia-step-dot`, leaving all 4 circles hollow/unfilled even on bolded active steps.
- **Why it matters:** Misleading color semantics on an emergency family screen (green = "everything is fine" when the ambulance's hospital commitment is being reconfirmed!) is a real healthcare safety/credibility failure.
- **Severity:** **P0**
- **Recommended fix:** Map `FamilyPanel` status badge class semantically (`under_review` → `ia-band-warn`, `cancelled` → `ia-band-bad`, `open` → `ia-band-muted`, `enroute`/`arrived`/`handoff` → `ia-band-ok`), add `.ia-family-steps li.is-done .ia-step-dot` fill + connector line, and give the mobile card balanced vertical layout (`padding`, subtle header logo).
- **Responsible agent:** **Agent 6 Home/Crew/Driver/Family**

#### D-06 · `DemoDirector` desyncs from live case state (shows `1/6 Reset` during a `v5 BREACH`)
- **Evidence:** `dispatch-1366-split-director.png` shows `enroute · v5`, `BREACH −5 min`, `CLOSED` flood edge, yet the green `DemoDirector` pill says **`DEMO DIRECTOR · 1/6 (Simulated actors)`** and title **`1 · Reset normal fixture (17:00)`**. Code: `components/DemoDirector.tsx:64, 249-253`.
- **Expected behavior:** `DemoDirector` derives or displays the actual live stage matching the database state (or clearly distinguishes *"Next scripted step"* vs *"Current state: Flood breach (−5m)"*), and never tells judges they're at step 1/6 while the map is flooded at step 3/6.
- **Actual behavior:** Pure local `useState(0)` ignores `v.version`, `v.destination`, `v.roads.closed`, `v.alert.status`, and `v.journey`.
- **Why it matters:** Opening Demo Director during a pitch after interacting with Dispatch instantly exposes a glaring state contradiction and risks resetting the demo accidentally if someone clicks "Next step."
- **Severity:** **P0**
- **Recommended fix:** Pass `v` into `DemoDirector` and infer the matching current step/phase from live `View` state (showing `Current: 3/6 · Flood breach (−5m)` with action `Run step 4: B declines` or explicit `Restart from 1/6`). Also warn cleanly before resetting from step 1.
- **Responsible agent:** **Agent 5 Backend/Sim** (coordinate with **Agent 4 Dispatch/Desk** for host prop passing)

---

### P1 — High-Impact Usability, Layout & Credibility Defects

#### D-07 · `WindowBar` layout fractures when narrow (floating `+7 min` / `−5 min`) and explodes inside Simulation right rail
- **Evidence:** `home-03-adapt.png` (`+7 min` floats off left), `crew-768-status.png` (`−5 min` floats off left), `simulation-1366-breach.png` (entire `WindowBar` crushed inside a `310px` sidebar with dangling `−5 min` and clipped milestones). Code: `components/WindowBar.tsx:80-149`, `components/Panels.tsx:1505-1512`, `app/style.css:646-687`.
- **Expected behavior:** `WindowBar` should use CSS Grid / container-aware breakpoints so the margin pill stays anchored cleanly in a dedicated top-right or right column at every width, and full-width `WindowBar` should sit across the bottom of `Simulation`, not jammed in a `310px` card.
- **Actual behavior:** `.ia-window-top` wraps `.ia-window-margin-box` onto a new line with `text-align: right` while sitting on the left edge, making the hero metric (`+7 min` / `−5 min`) look orphaned and broken.
- **Why it matters:** The Arrival Window margin is the single most important number in the entire product—it must look rock-solid and intentionally aligned everywhere.
- **Severity:** **P1**
- **Recommended fix:** Refactor `.ia-window-top` to a structured CSS grid (`grid-template-columns: auto 1fr auto` on wide, clean stacked card layout below `900px` with margin right-aligned on the header row), and move `Simulation`'s `WindowBar` out of the `310px` right card to span full width below `.ia-sim-grid`.
- **Responsible agent:** **Agent 3 Design System** (plus **Agent 5 Backend/Sim** for Simulation placement)

#### D-08 · Crew & Simulation `WindowBar` show ALL 5 milestone dots hollow/empty even when `Desk-accepted`
- **Evidence:** `crew-768-status.png` (`▲ BREACH  Desk-accepted` right above `○ Sent  ○ Receipt  ○ Accepted  ○ Arrived  ○ Handoff`) and `simulation-1366-breach.png` (`Panels.tsx:1505-1512` omits `alert` prop; `src/api.ts:201` omits `alert` from `crew` projection).
- **Expected behavior:** If the commitment is `Desk-accepted` or `reconfirm`, `Sent` and `Receipt` (and `Accepted` when applicable) should show filled green dots matching Dispatch.
- **Actual behavior:** Because `WindowBar` checks `Boolean(alert)`, both Crew and Simulation render every single milestone empty, contradicting the `Desk-accepted` badge 40px above.
- **Why it matters:** Contradictory status indicators instantly shatter trust in clinical software.
- **Severity:** **P1**
- **Recommended fix:** (1) In `Panels.tsx:1505`, pass `alert={v.alert}` to Simulation's `WindowBar`. (2) In `src/api.ts:201`, either include a minimal scrubbed alert status projection for `crew` (only `status`/`sentAt`/`until`/`replyBy`—zero desk notes or other facilities) or allow `WindowBar` to derive fallback milestone states from `windowState.sourceTier` + `windowState.status` + `journey`.
- **Responsible agent:** **Agent 5 Backend/Sim** (API projection + Sim prop) & **Agent 3 Design System** (`WindowBar` fallback safety)

#### D-09 · Raw `<hr />` inside flex cards collapses into weird floating 2px dots in Simulation
- **Evidence:** `simulation-1366-breach.png` — visible orphan dot between `Reset scenario` and `Play route`, and another orphan dot above `ARRIVAL WINDOW · B`. Code: `components/Panels.tsx:1381, 1504` inside `.ia-card` (`display: flex; flex-direction: column;`).
- **Expected behavior:** Clean full-width hairline divider (`width: 100%; border: 0; border-top: 1px solid var(--border); margin: 4px 0;`) or spacing without artifacts.
- **Actual behavior:** Default browser `<hr>` shrinks to minimum intrinsic width (~2px) as a flex child with `align-items` stretching disabled or borders collapsing.
- **Why it matters:** Classic visual bug that screams "nobody actually looked at the screenshot."
- **Severity:** **P1**
- **Recommended fix:** Add global `hr { width: 100%; border: 0; border-top: 1px solid var(--border); margin: 4px 0; }` in `app/style.css` (and verify in Simulation).
- **Responsible agent:** **Agent 3 Design System**

#### D-10 · Map label collisions with ambulance breach ring and destination ring
- **Evidence:** `dispatch-1366-breach.png`, `dispatch-1366-split-director.png`, `crew-768-status.png`, `simulation-1366-breach.png`. The text `"Kurla Jct"` touches/intersects the red dashed breach circle (`r="22"`), and `"B · Sion"` touches the outer destination circle (`r="18"`).
- **Expected behavior:** Generous, non-overlapping label offsets dynamically accounting for active destination/ambulance rings, plus crisp opaque pill or halo backing.
- **Actual behavior:** Fixed `y={n.y <= 90 ? -19 : 26}` ignores the `r=22` breach ring and `r=18` destination ring (`RouteMap.tsx:332-343`).
- **Why it matters:** Visual clutter right at the focal point of the breach frame.
- **Severity:** **P1**
- **Recommended fix:** Dynamically bump label `y` offset when the node holds the ambulance (`+33` / `-29`) or is the active destination (`+30` / `-27`), and consider per-node anchor hints (`left`, `right`, `top`, `bottom`) so labels sit in clean open canvas space.
- **Responsible agent:** **Agent 2 Maps**

#### D-11 · Raw database identifiers & enums exposed to clinicians and drivers
- **Evidence:**
  - `crew-768-needs.png`: `slot`, `team`, `icu`, `ct`, `mri`, `wideBore`, `paediatrics`, `theatre` (`Panels.tsx:64-80`).
  - `crew-768-care-first-handoff.png`: `Recorded exception: no_desk_acceptance at 17:04` (`Panels.tsx:1275-1279`).
  - `dispatch-1366-start.png`: `Required: slot · team` (`Panels.tsx:251`), `Case aw01` lowercase vs `AW01` uppercase (`Panels.tsx:250` vs `330`).
  - `driver-390-sim.png`: `Report at L`, `Report at C`, `Report at A`, `Report at D` (`Panels.tsx:1103-1113`), `(J → L → B)` (`Panels.tsx:1060`).
  - `crew-768-care-first-handoff.png`: `Report C`, `Report A`, `Report D` (`Panels.tsx:1224-1234`).
- **Expected behavior:** Human clinical & navigation terminology everywhere: `Emergency bay`, `Receiving team`, `ICU bed`, `Wide-bore CT/MRI`, `No desk acceptance`, `Report at LBS Marg`, `Report at Chembur`, `AW01` consistently.
- **Actual behavior:** Internal schema keys leaked directly into visible UI labels.
- **Why it matters:** Destroys healthcare workflow credibility instantly. Real clinicians and drivers would reject software showing `wideBore` or `Report at L`.
- **Severity:** **P1**
- **Recommended fix:** Create a single shared human-label dictionary (`RESOURCE_LABELS`, `EXCEPTION_LABELS`) and use `nodes[n]?.label ?? n` for all route breadcrumbs and driver checkpoint buttons. Normalize `Case {v.caseId.toUpperCase()}`.
- **Responsible agent:** **Agent 6 Home/Crew/Driver/Family** & **Agent 4 Dispatch/Desk**

#### D-12 · `Desk` idle state is a barren wasteland + bottom action bar has unlabelled `25` input and clipped decline box
- **Evidence:** `desk-1366-idle.png`, `desk-1366-accepted.png`; `components/Panels.tsx:730-975`.
- **Expected behavior:** Clean, scannable Hospital Desk with: (1) informative idle card explaining readiness status & last sync rather than one lonely sentence in a giant box, (2) green `ACCEPTED` badge (`ia-band-ok`) in the incoming queue (currently amber `ia-band-warn` at `Panels.tsx:736`!), (3) clearly labelled custom acceptance input (e.g., `Minutes from 17:00` or clock selector), (4) full-width readable decline reason dropdown/input (not clipped `"No ICU/bed capacity at th"`), and (5) contextual grouping hiding/muting irrelevant controls when no alert is active.
- **Actual behavior:** Huge blank center column in idle mode; `ACCEPTED` rendered amber; unlabelled `25` input between two buttons; decline input clipped mid-sentence; `Accept through 17:16` / `Decline` / `Withdraw` all dumped flat on one bordered bar even when idle.
- **Why it matters:** Hospital Desk is half of the split-view pitch! Right now it looks dramatically worse than Dispatch.
- **Severity:** **P1**
- **Recommended fix:** Redesign Desk action bar with grouped sections (`Response`, `Custom window`, `Decline / Withdraw`), add proper visible labels (`+min` or `Custom mins`), widen the decline reason input (or use a clean preset `<select>` + custom text), fix `ACCEPTED` badge to `ia-band-ok`, and enrich the center idle state with facility readiness summary + capability chips.
- **Responsible agent:** **Agent 4 Dispatch/Desk**

#### D-13 · Driver offers `Report at D` even though `D · Parel` is completely missing from the map
- **Evidence:** `driver-390-sim.png`, `crew-768-care-first-handoff.png`; `components/Panels.tsx:1026-1028`, `components/RouteMap.tsx:40-42`.
- **Expected behavior:** Either show `D · Parel` on the map consistently (clearly marked inactive/specialty-only if not required), or filter `nextNodes` to match visible active corridor nodes so drivers are never told to report at a phantom node.
- **Actual behavior:** `edges` includes `J → D`, so `nextNodes` generates `Report at D` even when `RouteMap` hides `D` because `hasD` is false!
- **Why it matters:** Confuses drivers and exposes an inconsistent data model between map and buttons.
- **Severity:** **P1**
- **Recommended fix:** Filter `nextNodes` to exclude `D` when `D` is not an active/enabled facility (consistent with `roads.ts:69` routing logic!), AND label all checkpoint buttons with real names (`nodes[n].label`).
- **Responsible agent:** **Agent 6 Home/Crew/Driver/Family** (verify against `src/roads.ts:69` with **Agent 5 Backend/Sim**)

#### D-14 · Hardcoded `17:16` / `17:23` / `17:25` deadlines in `Desk` and `Split Desk` UI
- **Evidence:** `components/Panels.tsx:488-501` (`splitFacility === 'C' ? START + 25 * MIN : ...`), `components/Panels.tsx:702-706`.
- **Expected behavior:** Primary accept/extend deadline should derive dynamically from the latest route ETA + a sensible safety buffer (or `v.decision.window.suggestedThrough` when reconfirming).
- **Actual behavior:** Magic constants baked directly into button click handlers and labels, which silently break or propose stale times on any non-default scenario (e.g., `Peak`, `Ready`, `Specialty`, or custom `advance`).
- **Why it matters:** Breaks simulation integrity as soon as a judge advances the clock by `+5 min` or picks another scenario fixture.
- **Severity:** **P1**
- **Recommended fix:** Compute `primaryAcceptUntil` from `v.eta[1] + buffer` (or server-provided `suggestedThrough` when available), preserving `+3 / −5 / +7` exact numbers for the canonical `normal` scenario fixture (e.g., buffer +3m on B initial -> 17:16, +2m on B reconfirm -> 17:23, +7m on C -> 17:25, or pass computed recommendation from API).
- **Responsible agent:** **Agent 4 Dispatch/Desk** & **Agent 5 Backend/Sim**

#### D-15 · Unused `Timeline` component means the product's signature visual—the Arrival Window interval vs deadline—is never drawn
- **Evidence:** `components/shared.tsx:97-132` defines `Timeline`, yet zero components import or render it.
- **Expected behavior:** A crisp, visual Arrival Window bar showing the ETA uncertainty range (`17:18–17:21`) colliding against or sitting comfortably inside the commitment deadline marker (`17:16` or `17:25`), making `COVERED (+3m)` vs `BREACH (−5m)` legible in 0.2 seconds from across a conference room!
- **Actual behavior:** Only text timestamps (`17:18–17:21`, `17:16`) and a colored badge (`−5 min`).
- **Why it matters:** Visualizes the core technical innovation instantly—huge upgrade to **Technical innovation** and **First impression**.
- **Severity:** **P1**
- **Recommended fix:** Polish and embed a sleek horizontal Arrival Window track inside `WindowBar` (and optionally Desk), with shaded safe/breach overlap so judges literally *see* the `−5 min` overshoot turn green when C accepts.
- **Responsible agent:** **Agent 3 Design System**

---

### P2 — Polish, Spacing, Ergonomics & Secondary Defects

#### D-16 · `Crew` Needs editor has cramped spacing and no resource grouping
- **Evidence:** `crew-768-needs.png`; `components/Panels.tsx:38-92`, `app/style.css:808-825`.
- **Expected behavior:** Comfortable vertical rhythm between presets, search bar, grouped checkboxes (`Critical beds & team`, `Imaging`, `Specialty`), and primary CTA (`Update requirements`), plus visible human labels.
- **Actual behavior:** Search box, dense 5-column raw-key checkboxes, and `Update requirements` button are jammed tightly together with tiny gaps inside a card with massive empty white space below.
- **Severity:** **P2**
- **Recommended fix:** Group resources, give `.ia-needs-editor` `display: flex; flex-direction: column; gap: 12px;`, humanize labels, and widen search input cleanly.
- **Responsible agent:** **Agent 6 Home/Crew/Driver/Family**

#### D-17 · `Crew` Status tab wastes 3 full-width stacked cards on single words
- **Evidence:** `crew-768-status.png`; `app/style.css:1052-1056, 1461`. At `768px` (below `820px` media query), `.ia-crew-trio` collapses to `1fr`, turning `Journey: enroute`, `Position: Kurla Jct`, `Network: Connected` into 3 huge full-width cards that push the map almost off screen.
- **Expected behavior:** Keep the 3 compact stat chips side-by-side (`repeat(3, minmax(0, 1fr))`) down to ~`520px`, only stacking on narrow phones.
- **Severity:** **P2**
- **Recommended fix:** Move `.ia-crew-trio` breakpoint from `820px` to `520px` and make stat cards compact (`padding: 8px 12px`).
- **Responsible agent:** **Agent 6 Home/Crew/Driver/Family** (with **Agent 3 Design System**)

#### D-18 · `Crew` Handoff card shows inconsistent button heights & allows active `Arrive` label ambiguity post-handoff
- **Evidence:** `crew-768-care-first-handoff.png` (`Report C/A/D` are `ia-btn-sm` `30px` tall right next to `Arrive` `ia-btn-secondary` `36px` tall; `Handoff` spans full width disabled in muted grey).
- **Expected behavior:** Uniform button heights in one row, clear post-handoff summary badge/state (showing completion time and clean `"Exception: No desk acceptance"` card instead of one orange text line).
- **Severity:** **P2**
- **Recommended fix:** Match button heights (`min-height: 36px`) and render a clean audited completion banner when `v.journey === 'handoff'`.
- **Responsible agent:** **Agent 6 Home/Crew/Driver/Family**

#### D-19 · Unexplained disabled button states in `Simulation` and `Desk`
- **Evidence:** `simulation-1366-breach.png` (`Flood at 17:04` grayed out with no tooltip/reason), `desk-1366-idle.png` (5 disabled buttons with no hint).
- **Expected behavior:** Disabled primary buttons carry a brief inline reason or `title` (`"Already flooded at 17:04"`, `"Awaiting pre-alert"`).
- **Severity:** **P2**
- **Recommended fix:** Add clear `title` hints and concise contextual status text next to disabled action groups.
- **Responsible agent:** **Agent 5 Backend/Sim** & **Agent 4 Dispatch/Desk**

#### D-20 · `Simulation` replay status wraps awkwardly next to `Step forward`
- **Evidence:** `simulation-1366-breach.png` (`Play route` | `Step forward` | `Ready ·` wrapping to `6s per segment`).
- **Expected behavior:** Buttons on one clean row, status text cleanly placed on its own line below (`display: block; margin-top: 6px;`).
- **Severity:** **P2**
- **Recommended fix:** Use `.ia-row-actions` flex layout with `<small className="ia-replay-status">` on its own line in `components/ReplayControls.tsx:228-275`.
- **Responsible agent:** **Agent 5 Backend/Sim**

#### D-21 · `Split Desk` pane omits readiness/deadline context and hides `Queue`
- **Evidence:** `dispatch-1366-split-director.png`; `components/Panels.tsx:452-523`.
- **Expected behavior:** Split Desk shows facility name, current `slot`/`team` availability, `Committed through`, and `Reply by` deadline alongside the 3 action buttons so the side-by-side demo tells the complete receiving-desk story.
- **Actual behavior:** Shows only `Alert reconfirm · ETA 17:18–17:21` and 3 bare buttons.
- **Severity:** **P2**
- **Recommended fix:** Add compact readiness chips and deadline summary inside `.ia-split-desk`.
- **Responsible agent:** **Agent 4 Dispatch/Desk**

#### D-22 · Map lacks interactive hover/click feedback and drag-to-pan
- **Evidence:** `components/RouteMap.tsx:224-346`.
- **Expected behavior:** Clicking a hospital node previews its route (syncing with the candidate card on the right), and hovering edges shows a styled Ivory Atlas tooltip (not a slow native browser `<title>`).
- **Actual behavior:** Only `+`, `−`, `Fit`, and `Focus route` buttons manipulate viewBox; nodes aren't clickable.
- **Severity:** **P2**
- **Recommended fix:** Pass optional `onSelectNode` callback from `Coordination` to `RouteMap` and highlight hovered routes/edges smoothly.
- **Responsible agent:** **Agent 2 Maps**

#### D-23 · Typographic polish: system-only fonts and minor `Home` visual friction
- **Evidence:** `app/style.css:25` (`system-ui`), `app/style.css:1328` (`Georgia`). Notice `HomeStory` navbar has `Choose workspace` and `Skip` right next to each other pointing to the **exact same anchor** (`#seats`, `HomeStory.tsx:167-170`)!
- **Expected behavior:** Single crisp CTA (`Skip to workspaces`) or distinct navigation destinations; subtle `local` font/optical tuning (`letter-spacing: -0.02em` on display headings, stronger button micro-transitions, crisp focus/hover states).
- **Actual behavior:** Redundant `Choose workspace` + `Skip` links side by side; default OS typography feels slightly utilitarian.
- **Severity:** **P2**
- **Recommended fix:** Deduplicate nav link (`How it works`, `Platform`, `Simulation`, `Workspaces`), tighten heading tracking, and refine card/border elevation hierarchy subtly. Keep everything 100% local (no external CDN fonts).
- **Responsible agent:** **Agent 3 Design System** & **Agent 6 Home/Crew/Driver/Family**

---

## 4. Ownership Matrix for Phase 2 Execution

| Agent | Priority Defects Owned | Primary Files |
|---|---|---|
| **Agent 2 Maps** | **D-01 (P0)** Real Ivory Atlas Mumbai map (no blank boxes!), **D-02 (P0)** Render live Device GPS dot + accuracy ring, **D-10 (P1)** Fix `Kurla Jct` / `B · Sion` ring/label collisions, **D-22 (P2)** Clickable nodes & styled hover cues | `components/RouteMap.tsx`, `src/roads.ts` (read-only coords check / coordinate with owner) |
| **Agent 3 Design System** | **D-07 (P1)** Responsive `WindowBar` grid (no floating margin pills), **D-09 (P1)** Fix collapsed `<hr>` dots in flex cards, **D-15 (P1)** Embed polished visual `Timeline` inside `WindowBar`, **D-23 (P2)** Elevation/tracking/button polish | `app/style.css`, `components/WindowBar.tsx`, `components/shared.tsx` (`Timeline`) |
| **Agent 4 Dispatch/Desk** | **D-03 (P0)** 1280×720 above-the-fold Dispatch fit, **D-11 (P1)** `AW01` casing & human `Required:` labels, **D-12 (P1)** Desk idle + action bar + `ACCEPTED` green badge + unclipped decline reason + labelled custom input, **D-14 (P1)** Dynamic deadlines, **D-19 (P2)** Disabled hints, **D-21 (P2)** Richer Split Desk | `components/Panels.tsx` (`Coordination`, `Desk`) |
| **Agent 5 Backend/Sim** | **D-06 (P0)** `DemoDirector` synced to live `View` state, **D-08 (P1)** Scrubbed `alert` milestone projection for Crew + pass `alert={v.alert}` in Simulation, **D-13 (P1)** Confirm `D` edge filtering parity, **D-14 (P1)** Dynamic deadline support if needed, **D-19 (P2)** Disabled Flood reason, **D-20 (P2)** Simulation Replay status line + full-width `WindowBar` below grid | `components/DemoDirector.tsx`, `components/ReplayControls.tsx`, `components/Panels.tsx` (`Simulation`), `src/api.ts` (single owner coordination) |
| **Agent 6 Home/Crew/Driver/Family** | **D-04 (P0)** 2-column non-overlapping `HomeStory` + clean scroll chapters + docked `WindowBar`, **D-05 (P0)** Family amber `under_review` badge + filled `.ia-family-steps` dots, **D-11 (P1)** Human labels for resources (`wideBore` → `Wide-bore CT/MRI`), exception (`no_desk_acceptance`), and driver/crew node names (`Report at LBS Marg`), **D-13 (P1)** Hide phantom `Report at D` when `D` inactive, **D-16/17/18/23 (P2)** Needs spacing, 3-up Crew stats, handoff button heights, Home nav dedup | `components/HomeStory.tsx`, `components/Panels.tsx` (`Mobile`, `NeedsEditor`), `components/shared.tsx` (`FamilyPanel`) |

---

## 5. Judge's Re-Audit Gate (What Must Be True to Score 8+/10)

Before claiming victory, Phase 2 must prove via fresh screenshots:
1. **`home-01` through `home-05`**: Zero overlapping text/cards/nodes, zero blank wireframe rectangles, clear `+3 → −5 → +7` visual story progression.
2. **`dispatch-1280-start.png`**: Full `WindowBar` AND primary action button (`Approve & pre-alert B`) completely visible above the fold with room to breathe.
3. **`dispatch-1366-breach.png`**: Recognizable Mumbai corridor map, zero label/ring collisions, live visual ETA-vs-deadline track showing the `−5 min` overshoot.
4. **`dispatch-1366-split-director.png`**: `DemoDirector` step number matches actual live world state; Split Desk shows readiness & deadline context.
5. **`driver-390-gps-inside.png`**: Visible Device GPS marker + accuracy ring on the map inside Mumbai bounds; human checkpoint names (`Report at LBS Marg`), no phantom `Report at D`.
6. **`desk-1366-idle.png` & `desk-1366-accepted.png`**: No barren wasted box, green `ACCEPTED` badge, labelled custom window input, unclipped decline reason.
7. **`crew-768-status.png`, `needs.png`, `handoff.png`**: Filled milestone dots matching `Desk-accepted`, 3-up compact stat row, human resource & exception labels, crisp spacing.
8. **`family-390-active.png`**: Amber `"Destination under review"` badge + filled dots for completed steps.
9. **`simulation-1366-breach.png`**: Zero orphan `<hr>` dots, full-width `WindowBar` below grid (not squeezed in `310px` rail), clean replay status line, filled milestone dots.
10. **Zero regressions**: All backend tests, API allowlist invariants, and webpack production build pass cleanly.
