# Mumbai ambulance routing · Seven code reviews and a two-day build

**Singularity 2.0 · PS-01 · Round Zero · 18 December 2026**  
Decision guide for one builder using Antigravity and OpenCode. All hospital states and times in our examples are fictional. This is a software design exercise for trained decision makers.

**My recommendation** — Build a small dispatcher and hospital desk that answer one question as the ambulance moves. **Will the hospital’s confirmation still cover our arrival?** Make a flood push arrival beyond the confirmed window. Show the team reconfirming or choosing a backup from the current position. That single change demonstrates matching, Mumbai routing, pre-alerts, human control and recovery.

[What each project does](#1-the-seven-projects-at-a-glance) · [Brief](#2-what-the-judges-actually-ask-for) · [Code reviews](#3-repository-reviews) · [Comparison](#4-eight-way-comparison) · [Our build](#5-project-eight--arrival-window) · [Schedule](#6-solo-build-plan) · [Evidence](#7-how-to-test-the-claim) · [Pitch](#8-round-zero-presentation) · [Rankings](#9-rankings)

## 1. The seven projects at a glance

Numbers follow the original shortlist. Each project name opens the exact reviewed GitHub revision. The source links below point to files at those same revisions.

| # | Project | What happens in the application | Best reason to study it |
|---|---|---|---|
| 1 | [Kushal-Raj-G-S/AMBUROUTE](https://github.com/Kushal-Raj-G-S/AMBUROUTE/tree/b7fec3ece2e7aaa64a110e3f34401674ce6858ac) | A Bengaluru simulator sends batches of ambulances to hospitals, accounting for traffic, beds and other arrivals. Includes a web console and policy experiments. | Two vehicles competing for one resource |
| 2 | [abhay-hanchate/SANKET](https://github.com/abhay-hanchate/SANKET/tree/445238b199ac7778b09dba6b1576a55a2f121a3d) · Goldline | Mumbai dispatch, driver, hospital and family screens coordinate an initial warning, a timed response and a standby destination. | What happens when nobody answers |
| 3 | [AshutoshGitMirror/readyroute](https://github.com/AshutoshGitMirror/readyroute/tree/234acd8f06f8e3016d3c19e8b031bbef800d6407) | Estimates time to care under uncertainty, sends a restricted alert, places temporary holds, handles refusal and queues offline actions. | Best all-round PS-01 reference and evaluation design |
| 4 | [justPrapti/Golden-Hour--Ambulance-Routing-Application](https://github.com/justPrapti/Golden-Hour--Ambulance-Routing-Application/tree/40fab7f415f6dbe61beade08095d0a63aa7534b2) | Takes an incident, scores facilities, explains exclusions, compares routes, alerts the desk and redirects after rejection. | Shortest understandable product walkthrough |
| 5 | [anannya-sys/ambulance-dispatch-system](https://github.com/anannya-sys/ambulance-dispatch-system/tree/b49d75e9140488b1e9c399ab85726d5c6b4d2906) · GoldenHour | Assigns vehicles, simulates demand, plans standby locations and estimates when treatment can start after transport. | System engineering and stronger baselines |
| 6 | [ryuma04/green-alert](https://github.com/ryuma04/green-alert/tree/3e6028d8a8e4522c55e7b9d9b69b4ae88025f05bb441aec5cf4b5ea5a24902d6) | Compares the top three against the nearest facility, models rain, sends alerts, tracks vitals and updates family status. | Best immediate visual argument for the idea |
| 7 | [varunshah5698/Hospito](https://github.com/varunshah5698/Hospito/tree/242891dde319fcbc5257cefd8bd5980701b5f8b9) | Coordinates case intake, facility readiness, fleet assignment, approval, alerts, hazards, handoff and restricted family access. | Clear separation between unavailable and unverified |

**What changed after reading the code**

- Only #1 has an explicit project licence I could verify in these snapshots. Use the other six as references. A public repo and a credit line alone do not establish reuse rights.
- #1’s batch assignment and its HTTP service have different guarantees. #2 has a genuine server timer and a refusal-at-the-door path. #3 already includes holds and offline replay. Simply proposing these features will sound familiar.
- #6 has an offline queue, but a failed replay can still be announced as synced. #7 can request live traffic if configured. The original OSRM-only description misses that branch.
- The best reason to build a prototype this round is to produce credible screenshots and measured examples for the deck. A working app is optional.

## 2. What the judges actually ask for

Source — [problem statement.pdf](https://chatgpt.com/library?file_id=libfile_6ceea231f0c081919361288061054717&account_id=personal), pages 1–2. Read both pages. The following is a practical interpretation. The suggested questions and slide order are optional. The six marks categories in section 9 are official.

**Submission** — Use the official PowerPoint template and submit a .pptx. The supplied PDF is the brief. It does not include the template, a slide limit or a specific external-code policy. The common problem is for shortlisting. Four designated tracks apply at the final event, where projects can differ. Keep the first build small.

| Question from the brief | Evidence worth showing |
|---|---|
| Who can treat this particular case now? | Crew-selected needs, hospital capabilities, fresh resource counts, other inbound cases and a reason for each exclusion |
| What if no feed exists? | Timestamped manual desk update, verified call, then clearly unresolved status. Show an all-unknown state. |
| How does Mumbai change the trip? | Compare normal and peak travel, then close a Hindmata or Kurla segment. Demonstrate a different path and latest ETA. |
| What does the hospital receive and when? | Initial minimal case card, acknowledgement, material ETA or needs changes, cancellation and handoff |
| What if the hospital cannot receive the patient at the door? | Reopen the same incident, record refusal, use the hospital entrance as the new origin and alert a second facility |
| How is patient information protected? | Distinct payloads for crew, hospital and family. Show what each role cannot see. |

The brief distinguishes government 108 and private dispatch, crews, public and private receiving centres, and families. A dispatcher needs an explanation and an override. The crew needs a readable destination immediately. The desk needs preparation time and a one-tap reply. The family needs destination and arrival updates. Traffic police are a potential partner, with no assumed integration.

Ground the narrative in Mumbai’s uneven specialist distribution, the eastern suburbs, Thane and Navi Mumbai, and variable travel on WEH, EEH, LBS Marg, JVLR and Sion–Panvel. Demonstrate one corridor well. Label what is outside the pilot.

**Constraints to demonstrate** — Minimise data in line with the brief’s DPDP Act 2023 requirement. Recover from lost connectivity. Keep clinical judgement with trained staff and never make the vehicle wait for a screen. Put city-specific facilities, corridors and configuration outside the matching code. Public and simulated data are both acceptable when labelled.

## 3. Repository reviews

### How to read the evidence

I retrieved all seven default-branch source archives, inspected the decision paths, UI or API integration, failure handling and available tests or results. The links are pinned to archive commit IDs. **Observed** refers to source or the small checks explicitly described below. **Reported** means an author’s documentation or result. **Proposed** means our design. An unverified feature may exist elsewhere. I did not deploy the seven systems, connect paid providers, run complete integration suites or verify real hospital operations. Repo names do not establish actual entry or judging status.

### 1 · AMBUROUTE — strongest explicit reuse option

**How it works.** Python, FastAPI, NumPy, a Mapbox GL JS console, routing adapters and optional PyTorch policies. The simulation tracks two bed pools, changing occupancy, delayed reports, arrivals and diversions. The clinical heuristic processes higher severity first. It subtracts inbound counts from reported availability, combines travel and a scarcity cost, then increments the chosen destination’s local count. Separate strategies include coordinated Nash assignment and a learned policy. The HTTP service exposes hospital updates, heuristic and model routes, batch assignment, feedback and comparisons.

**Standout idea.** A bed can still be displayed as free after another ambulance has committed to it. Two concurrent calls make this visible in five seconds. The policy comparisons and stale-report experiments are more useful for our round than model training.

**Where it breaks down.** The specialty flags are sampled using hospital size. The API constructs candidate ETA from geographic distance and a traffic model. Fetching a road path for display is a separate operation. The API’s global inbound array starts at zero and I found no corresponding write to persist a dispatch in that module. The clinical heuristic falls back to a nearby capable facility if effective capacity is exhausted. A fallback needs its own unconfirmed label. No Mumbai flood-to-hospital response loop was established.

**Local check.** Called ClinicalHeuristic.assign with two equal critical cases, two capable hospitals, ETAs 5 and 7 and one ICU slot each. It returned indices [0,1] twice on repeated identical inputs. With both pools empty it returned [0,0]. This tests the function directly, bypassing the HTTP minimum-bed check.

**Use it.** Adapt a small policy comparison or console element if it saves time. Replace capability guesses with explicit fixtures and replace batch-only accounting with a transactional hold. Avoid transplanting the city assumptions, model weights and training setup.

**Source map** — [clinical.py 22-70](https://github.com/Kushal-Raj-G-S/AMBUROUTE/blob/b7fec3ece2e7aaa64a110e3f34401674ce6858ac/amburoute/clinical.py#L22-L70) · [api.py 204-220](https://github.com/Kushal-Raj-G-S/AMBUROUTE/blob/b7fec3ece2e7aaa64a110e3f34401674ce6858ac/amburoute/api.py#L204-L220) · [api.py 359-419](https://github.com/Kushal-Raj-G-S/AMBUROUTE/blob/b7fec3ece2e7aaa64a110e3f34401674ce6858ac/amburoute/api.py#L359-L419) · [sim.py](https://github.com/Kushal-Raj-G-S/AMBUROUTE/blob/b7fec3ece2e7aaa64a110e3f34401674ce6858ac/amburoute/sim.py) · [nash.py](https://github.com/Kushal-Raj-G-S/AMBUROUTE/blob/b7fec3ece2e7aaa64a110e3f34401674ce6858ac/amburoute/nash.py) · [index.html](https://github.com/Kushal-Raj-G-S/AMBUROUTE/blob/b7fec3ece2e7aaa64a110e3f34401674ce6858ac/amburoute/web/index.html) · [LICENSE](https://github.com/Kushal-Raj-G-S/AMBUROUTE/blob/b7fec3ece2e7aaa64a110e3f34401674ce6858ac/LICENSE)

### 2 · SANKET / Goldline — strongest operator workflow

**How it works.** React, Vite, Tailwind, MapLibre, FastAPI, SQLite and WebSockets. A condition-specific filter separates sourced capabilities from unknown ones, excludes prior refusals and shortlists nearby sites for routing. GraphHopper provides road travel, TomTom segment data can adjust estimates and the flood module builds avoidance areas. The ranker puts case-specific acceptance first, documented capability second and unconfirmed capability third. Within each group it prefers the faster pessimistic ETA. It also has a separate stabilisation path. Treat clinical thresholds as project assumptions.

A heads-up precedes a more detailed hold request. A server sweep expires unanswered requests at 90 seconds. A usable standby receives a fresh request. A missing standby generates an explicit event. Crew position and ETA updates, multilingual screens, family tracking, a message log and an outcome-based trust view complete the story.

**Standout idea.** An arrival tap can be reversed when the crew is turned away. It preserves the case and records that a previous commitment failed. The desk’s response is more meaningful than an old directory listing.

**Where it breaks down.** A sourced capability does not prove a particular bed is available. A preselected standby may have changed. The switch function checks standby state but does not itself recalculate latest route and resources. The README calls offline operation unfinished. SMS is a database record. Rain near a hotspot is a risk indicator, not confirmation of closure.

**Local check.** With two documented candidates whose upper ETAs were 7 and 17 minutes, A won initially. Adding B to the accepted set made B win despite its extra 10 minutes. This is an explicit priority choice. Show the extra time to the operator.

**Use it.** Borrow the interaction pattern independently. Let the operator see an updated backup and approve a change. Keep movement independent of the reply clock. Add a visible distinction between receipt, acceptance and a confirmed window.

**Source map** — [candidates.py](https://github.com/abhay-hanchate/SANKET/blob/445238b199ac7778b09dba6b1576a55a2f121a3d/backend/candidates.py) · [ranking.py 34-55](https://github.com/abhay-hanchate/SANKET/blob/445238b199ac7778b09dba6b1576a55a2f121a3d/backend/ranking.py#L34-L55) · [handshake.py 152-212](https://github.com/abhay-hanchate/SANKET/blob/445238b199ac7778b09dba6b1576a55a2f121a3d/backend/handshake.py#L152-L212) · [crew.py 58-70](https://github.com/abhay-hanchate/SANKET/blob/445238b199ac7778b09dba6b1576a55a2f121a3d/backend/crew.py#L58-L70) · [floodblock.py](https://github.com/abhay-hanchate/SANKET/blob/445238b199ac7778b09dba6b1576a55a2f121a3d/backend/floodblock.py) · [eta.py](https://github.com/abhay-hanchate/SANKET/blob/445238b199ac7778b09dba6b1576a55a2f121a3d/backend/eta.py) · [sms.py](https://github.com/abhay-hanchate/SANKET/blob/445238b199ac7778b09dba6b1576a55a2f121a3d/backend/sms.py) · [trust.py](https://github.com/abhay-hanchate/SANKET/blob/445238b199ac7778b09dba6b1576a55a2f121a3d/backend/trust.py) · [README.md 99-106](https://github.com/abhay-hanchate/SANKET/blob/445238b199ac7778b09dba6b1576a55a2f121a3d/README.md#L99-L106)

### 3 · ReadyRoute — strongest overall benchmark

**How it works.** React PWA, MapLibre, FastAPI, WebSockets and city-specific datasets. First remove incompatible or excluded hospitals. Combine resource observations with prior estimates, reducing the weight of old evidence. Subtract active holds from counts. A recent negative crew report lowers estimated readiness. Compare the following quantity in minutes.

> Adjusted journey = median ETA + risk weight × (upper ETA − median ETA)  
> Expected time to care = adjusted journey + (1 − estimated readiness) × (handover delay + travel to alternative)

The app provides three choices, an emergency department fallback, manual updates, a restricted pre-alert, audit events, a family view and a crew override. A refusal releases the hold, excludes the hospital and recomputes. Its crew PWA uses IndexedDB for cached state and ordered actions with idempotency keys. The server issues a 20-minute soft hold for a selected resource.

**Standout idea.** The cost of a bad choice depends on how far the *next* suitable hospital is. A fragile option with a nearby backup differs from an equally fragile option across a congested corridor. The evaluation also includes adverse conditions.

**Where it breaks down.** A probability estimated from priors is not an acceptance. With default settings I observed the resource helper return 0.02, 0.75 and 0.95 for counts 0, 1 and 2. These are modelling choices. The diversion code reuses the case origin and selects a new destination automatically. Verify current location and require human approval in our version. A fixed hold can expire before arrival. The router can add a penalty for an unresolved closure. Exclude confirmed impassable routes in our build.

**Evidence check.** I recomputed SHA-256 for the three files in the evaluation protocol. All match its recorded hashes. This verifies consistency of the snapshot only. Their reported 2,000-case result and its trade-off are analysed in section 7. The stubs list mentions an ML module absent from this snapshot’s routing folder. Keep any learned ETA claim out of our slides without a reproducible run.

**Use it.** Recreate the idea of measuring fallback costs, transparent source labels and replayable offline actions. For the first demo use explicit deadlines and counted resources. That makes the decision easier to defend without calibrated probabilities.

**Source map** — [engine.py 289-378](https://github.com/AshutoshGitMirror/readyroute/blob/234acd8f06f8e3016d3c19e8b031bbef800d6407/backend/matching/engine.py#L289-L378) · [main.py 329-340](https://github.com/AshutoshGitMirror/readyroute/blob/234acd8f06f8e3016d3c19e8b031bbef800d6407/backend/api/main.py#L329-L340) · [main.py 737-776](https://github.com/AshutoshGitMirror/readyroute/blob/234acd8f06f8e3016d3c19e8b031bbef800d6407/backend/api/main.py#L737-L776) · [router.py 185-242](https://github.com/AshutoshGitMirror/readyroute/blob/234acd8f06f8e3016d3c19e8b031bbef800d6407/backend/routing/router.py#L185-L242) · [db.ts](https://github.com/AshutoshGitMirror/readyroute/blob/234acd8f06f8e3016d3c19e8b031bbef800d6407/web/src/offline/db.ts) · [CrewPWA.tsx](https://github.com/AshutoshGitMirror/readyroute/blob/234acd8f06f8e3016d3c19e8b031bbef800d6407/web/src/pages/CrewPWA.tsx) · [STUBS.md](https://github.com/AshutoshGitMirror/readyroute/blob/234acd8f06f8e3016d3c19e8b031bbef800d6407/STUBS.md) · [PREREG.md](https://github.com/AshutoshGitMirror/readyroute/blob/234acd8f06f8e3016d3c19e8b031bbef800d6407/eval/PREREG.md) · [RESULTS.md](https://github.com/AshutoshGitMirror/readyroute/blob/234acd8f06f8e3016d3c19e8b031bbef800d6407/eval/RESULTS.md)

### 4 · Golden-Hour Ambulance Routing Application — clearest compact prototype

**How it works.** Next.js, Prisma, SQLite, Leaflet and OSRM. Case type and severity determine required services. The pure ranking function eliminates definite failures, then distributes 100 default points across department and level (25), bed (20), specialist (15), equipment (10), readiness (10), journey (15) and road conditions (5). Freshness decays after 20 minutes and bottoms out at 40% after three hours. A simulated bed predictor adjusts the score. An initial travel matrix and approximate paths narrow the field. Detailed route alternatives for leading facilities and the nearest are then checked and rescored.

Dispatch creates an alert. The hospital can accept, report arrival or decline, including after acceptance. A refusal adds the facility to an exclusion list, reruns matching and sends a replacement alert if possible.

**Standout idea.** Each reason can be understood by a judge without reading a model description. The two-pass road lookup keeps the full geometry workload small.

**Where it breaks down.** An unknown essential can score zero while other components still score high. A busy specialist can earn partial points. A straight-line flood check during shortlisting may hide a viable road detour. A description field travels into the alert, so names typed into notes could leak despite omission of the name field. Re-ranking uses stored case coordinates. A refusal at the door needs a fresh origin.

**Local check.** Ran node --test tests/*.js with Node 24. All nine tests passed, including exclusions, unknowns, stale values, empty results and AI helper tests. This does not test database races or browser delivery.

**Use it.** Build our own pure decision function and a separate route provider. Retain explanations, separate unknowns into a confirmation list, allow only coded fields in alerts and recheck the case version when a response arrives.

**Source map** — [scoring.js](https://github.com/justPrapti/Golden-Hour--Ambulance-Routing-Application/blob/40fab7f415f6dbe61beade08095d0a63aa7534b2/lib/engine/scoring.js) · [matching.js 23-71](https://github.com/justPrapti/Golden-Hour--Ambulance-Routing-Application/blob/40fab7f415f6dbe61beade08095d0a63aa7534b2/lib/matching.js#L23-L71) · [traffic.js](https://github.com/justPrapti/Golden-Hour--Ambulance-Routing-Application/blob/40fab7f415f6dbe61beade08095d0a63aa7534b2/lib/traffic.js) · [availability.js](https://github.com/justPrapti/Golden-Hour--Ambulance-Routing-Application/blob/40fab7f415f6dbe61beade08095d0a63aa7534b2/lib/ai/availability.js) · [cases.js 65-119](https://github.com/justPrapti/Golden-Hour--Ambulance-Routing-Application/blob/40fab7f415f6dbe61beade08095d0a63aa7534b2/lib/cases.js#L65-L119) · [engine.test.js](https://github.com/justPrapti/Golden-Hour--Ambulance-Routing-Application/blob/40fab7f415f6dbe61beade08095d0a63aa7534b2/tests/engine.test.js) · [ai.test.js](https://github.com/justPrapti/Golden-Hour--Ambulance-Routing-Application/blob/40fab7f415f6dbe61beade08095d0a63aa7534b2/tests/ai.test.js)

### 5 · Mumbai ambulance-dispatch-system — strongest fleet engineering

**How it works.** Java 17 and Spring Boot with PostGIS, Redis, Kafka and a React/Leaflet view. Geographic shortlisting and road-time search assign ambulances. The router uses A* for a route and Dijkstra for multiple destinations. A planner repositions spare vehicles against simulated demand. Traffic bands and signal priority change travel in the simulator. The selector checks capability and bed type, then adds travel, a queue estimate, specialist delay and five minutes for handover. It evaluates the duty roster at predicted arrival. The service attempts to reserve a bed with optimistic concurrency and publishes an ER alert.

**Standout idea.** A roster can change between dispatch and arrival. The equations are transparent. For an ordinary simulated case with four people waiting, two bays, 10 minutes of travel and an on-duty specialist, the formula gives 10 + (4 ÷ 2 × 12) + 0 + 5 = 39 minutes. The project assumes a reduced queue share for critical cases. These are simulation constants.

**Where it breaks down.** Roads are treated as bidirectional. A busy centre may be selected even when every eligible site is full. A sent alert is weaker than a receiving team’s commitment. The evaluation reserves beds for feasible choices on the enhanced branch while the baseline gets no reservation. Its striking transfer result therefore mixes policy and reservation effects. I did not run the Java stack.

**Use it.** Separate vehicle assignment from destination matching. Test the last-slot race. Compare policies with identical reservation privileges, then disable reservations in a separate run. Skip Kafka, custom graph building, green signals and fleet positioning for Round Zero.

**Source map** — [HospitalSelector.java](https://github.com/anannya-sys/ambulance-dispatch-system/blob/b49d75e9140488b1e9c399ab85726d5c6b4d2906/backend/src/main/java/com/goldenhour/dispatch/hospital/HospitalSelector.java) · [TreatmentEstimate.java](https://github.com/anannya-sys/ambulance-dispatch-system/blob/b49d75e9140488b1e9c399ab85726d5c6b4d2906/backend/src/main/java/com/goldenhour/dispatch/hospital/TreatmentEstimate.java) · [HospitalService.java 52-105](https://github.com/anannya-sys/ambulance-dispatch-system/blob/b49d75e9140488b1e9c399ab85726d5c6b4d2906/backend/src/main/java/com/goldenhour/dispatch/hospital/HospitalService.java#L52-L105) · [Router.java](https://github.com/anannya-sys/ambulance-dispatch-system/blob/b49d75e9140488b1e9c399ab85726d5c6b4d2906/backend/src/main/java/com/goldenhour/dispatch/routing/Router.java) · [DispatchSimulation.java 249-311](https://github.com/anannya-sys/ambulance-dispatch-system/blob/b49d75e9140488b1e9c399ab85726d5c6b4d2906/backend/src/main/java/com/goldenhour/dispatch/evaluation/DispatchSimulation.java#L249-L311) · [PrePositioningPlanner.java](https://github.com/anannya-sys/ambulance-dispatch-system/blob/b49d75e9140488b1e9c399ab85726d5c6b4d2906/backend/src/main/java/com/goldenhour/dispatch/forecast/PrePositioningPlanner.java) · [README.md](https://github.com/anannya-sys/ambulance-dispatch-system/blob/b49d75e9140488b1e9c399ab85726d5c6b4d2906/README.md)

### 6 · green-alert — best comparison screen, important recovery lesson

**How it works.** Next.js role views, Go in-memory state and server-sent updates, Python/FastAPI scoring and OSRM routes. The service interprets notes, obtains route alternatives or fallback geometry, adjusts travel using corridor and weather assumptions, and weights capability (38), readiness (30), ETA (24) and confidence (8). It deducts points for missing resources and flood exposure. Dispatch increments inbound counts. The desk can acknowledge, the crew can send vitals, a family token shows progress and an ICU update can trigger diversion.

**Standout idea.** Present the nearest hospital immediately beside the selected one. A second screen can show a hospital change propagating to crew and family. The local crew cache gives a useful starting point for a tunnel demonstration.

**Where it breaks down.** Some missing essentials incur penalties instead of excluding the site. When Python ranking fails, the Go fallback uses the first three candidates with preset scores and confidence. The nearest comparison can assume a 28-minute transfer cost. In the zero-ICU branch I found no case-specific ICU check before collecting affected journeys. The crew replay catches failed sends and then clears the queue. A success message can therefore outlive a failed request.

**Local check.** In the Python ETA helper, a 10-minute base trip on LBS at 09:00 returned 17.0 / 21.8 minutes for the central and upper estimates. Turning on monsoon and flood intersection returned 38.1 / 55.2. Those numbers demonstrate sensitivity to rules, not measured Mumbai percentiles.

**Use it.** Keep the side-by-side story. Replace fixed savings with traceable arithmetic, preserve essential checks during outages and delete each queued update only after server acknowledgement.

**Source map** — [scoring.py 192-226](https://github.com/ryuma04/green-alert/blob/3e6028d8a8e4522c55e7b9d9b69b4ae88025f05bb441aec5cf4b5ea5a24902d6/ai-service/app/scoring.py#L192-L226) · [scoring.py 280-320](https://github.com/ryuma04/green-alert/blob/3e6028d8a8e4522c55e7b9d9b69b4ae88025f05bb441aec5cf4b5ea5a24902d6/ai-service/app/scoring.py#L280-L320) · [engine.go 495-523](https://github.com/ryuma04/green-alert/blob/3e6028d8a8e4522c55e7b9d9b69b4ae88025f05bb441aec5cf4b5ea5a24902d6/backend/internal/store/engine.go#L495-L523) · [engine.go 885-914](https://github.com/ryuma04/green-alert/blob/3e6028d8a8e4522c55e7b9d9b69b4ae88025f05bb441aec5cf4b5ea5a24902d6/backend/internal/store/engine.go#L885-L914) · [osrm.go](https://github.com/ryuma04/green-alert/blob/3e6028d8a8e4522c55e7b9d9b69b4ae88025f05bb441aec5cf4b5ea5a24902d6/backend/internal/routing/osrm.go) · [page.tsx 87-109](https://github.com/ryuma04/green-alert/blob/3e6028d8a8e4522c55e7b9d9b69b4ae88025f05bb441aec5cf4b5ea5a24902d6/frontend/app/ambulance/page.tsx#L87-L109) · [router_test.go](https://github.com/ryuma04/green-alert/blob/3e6028d8a8e4522c55e7b9d9b69b4ae88025f05bb441aec5cf4b5ea5a24902d6/backend/internal/api/router_test.go)

### 7 · Hospito — best readiness vocabulary and role controls

**How it works.** Next.js and TypeScript with Convex queries and mutations. The backend evaluates each required resource, its provenance, verification and age, plus whether the hospital is accepting patients. Only ready or limited sites enter the eligible group. The app requests a TomTom live matrix when configured, uses per-destination routing when needed and can fall back to OSRM or a distance estimate. The resulting ETA gets explicit data-quality penalties. Separate mutations cover approval, rejection, ambulance assignment, alert acknowledgement, ETA updates, hazards, handoff and family links.

**Standout idea.** A hospital can be capable yet still require a call. The interface can keep that option visible without misrepresenting its readiness. Family tokens are hashed for lookup, expire and can be revoked. The family response includes category, which we can omit.

**Where it breaks down.** The pre-routing radius and count limit can exclude a distant specialist. Sequential route calls can be expensive when the matrix fails. I found a hazard workspace but no explicit hard flood exclusion in the inspected matcher. The crew view stores offline changes in React state. I could see enqueue and display, but could not verify a durable retry loop. A page reload can lose that state.

**Local check.** Invoked hospitalReadiness with a stub database, no resource requirements and an active accepting site with a 30-minute freshness limit. A one-minute-old update returned ready. A 31-minute-old update returned unknown. This isolates receiving status from the additional resource checks.

**Use it.** Build a reason list per required resource. Keep time, source, missing facts and route provider visible per candidate. Permit a larger search area if no eligible result survives. Avoid a second backend just to gain realtime updates.

**Source map** — [readiness.ts 192-255](https://github.com/varunshah5698/Hospito/blob/242891dde319fcbc5257cefd8bd5980701b5f8b9/convex/lib/readiness.ts#L192-L255) · [matching.ts 43-74](https://github.com/varunshah5698/Hospito/blob/242891dde319fcbc5257cefd8bd5980701b5f8b9/convex/matching.ts#L43-L74) · [matching.ts 93-213](https://github.com/varunshah5698/Hospito/blob/242891dde319fcbc5257cefd8bd5980701b5f8b9/src/lib/matching.ts#L93-L213) · [matrix.ts](https://github.com/varunshah5698/Hospito/blob/242891dde319fcbc5257cefd8bd5980701b5f8b9/src/lib/matrix.ts) · [traffic.ts](https://github.com/varunshah5698/Hospito/blob/242891dde319fcbc5257cefd8bd5980701b5f8b9/src/lib/traffic.ts) · [lifecycle.ts 1337-1381](https://github.com/varunshah5698/Hospito/blob/242891dde319fcbc5257cefd8bd5980701b5f8b9/convex/lifecycle.ts#L1337-L1381) · [crew-console.tsx 43-78](https://github.com/varunshah5698/Hospito/blob/242891dde319fcbc5257cefd8bd5980701b5f8b9/src/components/crew/crew-console.tsx#L43-L78)

### Practical reuse decision

| Source | Fastest useful action | What to leave behind |
|---|---|---|
| AMBUROUTE | If the event allows pre-existing code, isolate a small MIT-covered component, pin the revision, retain the full copyright and permission notice, record changes and credit the authors. | Entire research environment, assumed specialty data and any third-party assets without checked rights |
| Other six | Use the product lessons, write original code and create original screens and fixtures. Ask owners for explicit permission before incorporating their implementation. | Source snippets, screenshots, logos, copied seed data and pitch material without appropriate rights |
| Mapping | Use a labelled schematic for day one. For OSM-derived data retain the appropriate attribution and review data and tile-provider terms separately. | An internet dependency on the live demo path |

I found no clear project-wide grant in the other six archives. Recheck if the revision changes. [GitHub licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) · [OpenStreetMap attribution](https://www.openstreetmap.org/copyright). The brief permits simulated data. It does not grant permission to copy another team’s code. Keep a short provenance log containing component, URL, commit, licence, changes and slide credit. A new TypeScript implementation may genuinely take less time than integrating the one licensed Python simulator.

## 4. Eight-way comparison

Read across each row. “Unverified” means this audit did not establish the feature. Row 8 is a target. The two tables split the comparison so it stays readable on a laptop.

| Project | How the winner is selected | Resource contention | Roads and waterlogging | No fresh feed |
|---|---|---|---|---|
| 1 AMBUROUTE | ETA plus capacity, batch coordination | Local inbound accounting | Bengaluru traffic model, map route separate | Staleness experiments |
| 2 Goldline | Acceptance tier, then upper ETA | Timed case request | GraphHopper avoidance, rain and traffic adapters | Keep unknowns labelled |
| 3 ReadyRoute | Expected time including diversion | Timed soft holds | Closure geometry, penalties and fallback | Decay toward priors |
| 4 Golden-Hour | Exclusions then seven weights | Bed prediction, atomic hold unverified | Matrix then route checks | Zero component and warning |
| 5 Dispatch | Earliest modelled treatment | Versioned bed reserve | Two-way graph and bands | Simulated census and duty roster |
| 6 green-alert | Weighted top three | Inbound counter | OSRM, detours and flood penalties | Confidence and preset fallback |
| 7 Hospito | Eligibility, ETA and penalties | Approval workflow, atomic bed hold unverified | Optional traffic and hazard display | Separate confirmation queue |
| **8 Arrival Window** | **Valid through arrival, then earliest handoff** | **One atomic case claim per slot** | **Two replayable paths, blocked edges removed** | **Manual confirmation or unresolved** |

| Project | Hospital response and diversion | Tunnel behaviour | Family and privacy | Solo build lesson |
|---|---|---|---|---|
| 1 | Simulator reroutes failed arrivals | Crew recovery unverified | Mainly research console | Reuse a small piece |
| 2 | Timer, standby, refusal at door | Dead-zone signalling, offline unfinished | Family view and SMS log | Study state changes |
| 3 | Decline releases hold and recomputes | IndexedDB and outbox | Allowlisted alert, family token | Copy the test discipline |
| 4 | Accepted case can decline, auto-redirect | Durable queue unverified | Restricted alert with notes risk | Simplest screen sequence |
| 5 | Published alert, simulator transfers | Crew recovery unverified | Family flow unverified | Study concurrency only |
| 6 | ACK, vitals, automatic diversion | Cache, possible replay loss | Family tracker | Show alternatives side by side |
| 7 | Approval, rejection, ACK and handoff | Component-local queue | Expiring, revocable links | Borrow the labels |
| **8 Arrival Window** | **Reconfirm, decline, human-approved transfer** | **Cache and acknowledged replay on day two** | **Destination, ETA and status only** | **One app and two tabs** |

## 5. Project eight · Arrival Window

**One-line pitch** — “A hospital said yes at 5. When flooding moves our arrival from 5:13 to 5:21, does that yes still hold?”

This is a proposed prototype. The distinctive part is the visible relationship between an arrival range, the receiving team’s time commitment and a backup that is recalculated from the moving crew. The reviewed projects already contain pieces of this. I did not establish that the complete interaction is unique worldwide.

### The 75-second demo

| Seconds | What changes | What the judge sees |
|---|---|---|
| 0–10 | Open a simulated Kurla pickup at 17:00. Trained crew selects a fictional bundle requiring one monitored slot and a named team. | A is 5–7 minutes away but has no available slot. B is 10–13 minutes away. C is 14–17 minutes away. |
| 10–22 | Dispatcher proposes B. In the desk tab choose “Accept through 17:16”. | B changes from provisional to accepted. Latest arrival 17:13 gives 3 minutes of margin. A case claim consumes the last available slot in our system. |
| 22–35 | Advance the replay clock to 17:04 and close a Kurla segment. | The old road disappears. B’s detour takes 14–17 more minutes. Latest arrival becomes 17:21. The display changes to “5 min beyond confirmation”. |
| 35–49 | Request an extension while the vehicle continues. B declines. | A second card already shows C from the current position, 11–14 minutes away. C’s fresh desk availability covers arrivals through 17:25. It is still provisional for this case. |
| 49–62 | Operator approves C. The C desk accepts through 17:25. | B is released, its alert cancelled, and C shows an accepted window with 7 minutes to spare. One active claim. Family view shows C and 17:15–17:18. |
| 62–75 | Open the decision history. | The operator can trace the original choice, the road closure, the expired coverage, the refusal and the new approval. Show one replay with A available where A wins. |

**The visual to build first** — A horizontal timeline with a shaded ETA band and a vertical “confirmed through” line. After the closure the band slides past the line. Label the gap in minutes with text and an icon. A small map at left shows the path change. At right show A, B and C with one concrete reason each. Keep one primary action visible. The hospital tab needs just the incoming card, “Received”, “Accept until”, “Cannot receive” and “Withdraw”. A read-only family panel can be a third route. Skip the marketing homepage.

### Matching rules a judge can audit

1. Accept a crew-selected requirement bundle. The demo does not infer diagnoses. Check each required capability, team, equipment and slot independently. Record why each candidate failed.
2. Resolve road options from the latest known position. Remove closed segments and choose a feasible alternative. Use a labelled replay range for each. No safe path means route unresolved. A missing road estimate never becomes turn-by-turn guidance.
3. Treat missing or expired essentials as **call to verify**. Known failure is **unavailable**. An eligible desk report gives **provisional** status. Only an explicit case acceptance makes it **accepted**. Receipt alone means the message was seen.
4. Define free capacity once. For gross feeds, subtract active claims for other cases only. If a desk reports net capacity, do not subtract those same claims again. Track the source convention in the schema.
5. Compare the desk’s valid-through time with the latest arrival. For an accepted case use its specific deadline. An expired observation and a short commitment are different problems. Ask for an update or reconfirmation as appropriate.
6. Rank qualifying candidates by estimated latest handoff finish, computed as max(latest arrival, team prepared at) + handover duration. Use a stable ID tie-break. This allows preparation during travel. For demo purposes the promise covers arrival. If a future partner promises coverage through completed handoff, change the comparison to handoff finish.
7. Keep an accepted destination stable while its conditions hold. Re-evaluate on material changes. A new fastest result is a suggestion. Only trained staff authorise a switch. If an accepted hospital withdraws, immediately invalidate its commitment and release its claim.
8. If no confirmed choice remains, show the last route with a warning where applicable, the contact list and the manual escalation action. Never block movement, manufacture a bed, or silently switch. On refusal at the door, record the current hospital as origin, preserve prior events and exclude the refuser for this case. Keep arrival and handoff separate.

**Two clocks** — A response deadline controls reminders. A commitment deadline controls arrival coverage. Use a short simulated timer for the demo and label it accelerated. Neither is a medical rule. At expiry show an unconfirmed status, ask dispatch to contact the desk and present a backup immediately.

### Minimal implementation

Use one Next.js TypeScript application, Node runtime, SQLite on a single persistent local machine and two browser tabs. A two-second poll is sufficient for the demo. Keep the matcher pure and inject a controllable clock. If using a temporary cloud filesystem, use a hosted transactional database or run the demo locally. No API keys or specialist ML services are needed.

| Record | Minimal fields | Purpose |
|---|---|---|
| Facility | id, city, coordinates, capability keys, contact label | Static directory, no implied availability |
| Observation | facility, resource, gross count, source, observedAt, freshUntil, availableThrough, preparedAt, version | Separates evidence age from future coverage |
| Case | opaque id, needs, position, positionAt, destination, state, version | One timeline across transfers |
| Route | origin node, destination, path, lowMinutes, highMinutes, observedAt, source, closureVersion | Reproducible comparison of alternatives |
| Claim | case, hospital, resource, quantity, acceptedUntil, status | Prevents allocating the same local slot twice |
| Event | idempotency key, case, expectedVersion, actor, type, timestamp, reason | Detects repeats and out-of-order replies |

**Flow** — POST /cases creates a case. GET /cases/:id/options returns reasons and route alternatives. POST /cases/:id/events handles propose, acknowledge, accept, withdraw, decline, override, arrive and handoff. POST /desk/status updates readiness. POST /demo/step changes simulated time or roads. GET /family/:token returns a separately constructed minimal response. Restrict demo controls to the simulator.

**Last-slot transaction** — Begin a SQLite write transaction before reading available capacity. If the event key already succeeded, return the stored response. Check expected case version, destination, desk identity and current resource version. Recompute remaining capacity inside the transaction. If insufficient, reject the claim and refresh choices. Otherwise write all resource claims, update the case version and append the event in the same commit. Prevent duplicate active claims per case/resource. A late acceptance for a superseded destination must fail. On handoff convert the claim into consumed capacity until a refreshed feed reconciles it. Do not instantly advertise a free bed. A local claim cannot prevent a walk-in or another agency using an independent system.

**Pre-alert contract** — Send the receiving desk a pseudonymous case reference, crew-selected condition code, required resources, relevant structured observations if necessary, ETA range, update time and reply controls. No names, phone numbers, exact pickup address or unrestricted notes. Send on proposal, change of needs, material ETA shift, coverage breach, diversion, arrival and handoff. A two-minute ETA shift is an adjustable demo threshold. Crossing the commitment deadline always triggers an update. The family sees only approved destination, ETA, status and last update through an expiring revocable token. No patient information goes into map URLs or analytics. Use synthetic cases only. A production deployment would require a privacy and clinical review.

**Offline** — Cache the last assignment and a compact route summary with its age. Show a persistent offline banner. Record pending status events in IndexedDB with unique keys and versions. Reconnect in order. Remove only acknowledged items. Keep a failed send pending, and surface a version conflict for review. Never replay an old acceptance into a new destination. Without cached data, show manual dispatch instructions. For day one, demonstrate a frozen last-known view and clearly label any unsaved actions. Claim durable recovery only once reload and failed-send tests pass.

### Data that can actually be obtained

| Layer | First demonstration | Credible pilot path |
|---|---|---|
| Directory | Three fictional facilities A–C, Mumbai locality labels | Check BMC/MCGM or OSM facility locations, verify services directly with each partner |
| Roads | Small directed graph, two possible paths to B and an edge closure | OSRM or GraphHopper on a regional extract, test road direction and access, retain routing source |
| Traffic and flood | Timestamped peak multipliers, simulated closure and scripted position | Partner traffic feed and verified closure reports. Treat rain as a warning only. |
| Readiness | Manual receiving desk, simulated feed and one missing observation | Start with a desk form or authenticated phone confirmation. Add hospital adapters under agreements. |
| Messaging | Two local tabs and read-only family view | Authorised gateway with delivery tracking and a call fallback |

Show source labels on each card. “Real location” must never imply real capacity. To expand to another city change the directory, graph, traffic profiles and partner mappings. Keep matching, events and privacy rules shared. Pilot with two willing desks in shadow mode and compare suggestions against recorded decisions before operational use.

## 6. Solo build plan

Assume one person owns integration and has roughly 8 focused hours per day. The tools can draft independent modules. The critical path is one complete case across two tabs.

| Time | Build | Exit test |
|---|---|---|
| Day 1, 0–1 h | Freeze fixtures, case states, event types, deck story and clock | Same seed always resets to 17:00 |
| 1–3 h | Implement pure matching, two road paths, event store and transactional acceptance | A excluded, B eligible, duplicate acceptance harmless |
| 3–5 h | Dispatcher and hospital views with polling | A click in the desk tab changes the dispatcher view |
| 5–6 h | Flood toggle, recalculated deadline and approved switch | +3 becomes −5, then C shows +7 |
| 6–7 h | Add refusal, manual override, no-feed state and minimal family projection | No false confirmed state or leaked fields |
| 7–8 h | Capture screenshots and fill the official deck if available | Can present even if the server fails |
| Day 2, 0–2 h | Persistent offline queue, conflict and replay tests | Failed sends survive reload |
| 2–4 h | Simultaneous last-slot test and at-door transfer | One winner, one review, new origin correct |
| 4–6 h | Paired replay benchmark and adverse cases | Export outcomes including failures |
| 6–8 h | Refine visuals, rehearse, record short backup and verify slides | Two clean resets, no external requests required |

**Parallel coding tasks** — Give one tool ownership of the pure engine and fixtures, another the dispatcher timeline with mocked props, and another the hospital and family views. Keep the schema, server writes and merges under one owner. Start them from the same fixture contract in separate worktrees. Run type checks and the replay before each merge. Use the prompts in transfer.md.

**Cuts in order** — Drop voice, live traffic, multilingual support, real SMS, fleet optimisation and public deployment. If behind at hour five, use the drawn road graph and two fixed views. Preserve the time-window change, desk reply and deck. If only four hours remain, build the interactive replay with local state, disclose its limits and spend the last hour on the presentation.

## 7. How to test the claim

### Evidence already available

| Author-reported simulation | Comparison | Interpretation |
|---|---|---|
| [RESULTS.md](https://github.com/AshutoshGitMirror/readyroute/blob/234acd8f06f8e3016d3c19e8b031bbef800d6407/eval/RESULTS.md) · 2,000 paired synthetic cases | Nearest ED 23.46 min mean / 41.9% mismatch. Static capable 16.52 / 1.4%. ReadyRoute 17.17 / 0.7%. | Versus a capable baseline, mismatch fell 0.7 percentage points while mean time rose 0.65 minutes, or 39 seconds. Its p90 was 32.73 vs 32.52 minutes. Show both sides. |
| [README.md](https://github.com/anannya-sys/ambulance-dispatch-system/blob/b49d75e9140488b1e9c399ab85726d5c6b4d2906/README.md) · simulated fleet | Critical call-to-treatment mean 47.7 → 37.0 minutes, reported transfers across severities 768 → 0. | Different start time and population. Reservation and routing changed together. These figures cannot be compared directly to ReadyRoute or used as ours. |

### A runnable starter check

I ran this original example with Node 24. All ten assertions passed. Save the block as example.mjs and run **node example.mjs**. It tests a choice among paths using scripted facts. A returned ID is a proposal. CALL means no qualifying path. It does not test the desk handshake, SQLite, concurrency, live routing, clinical correctness or real time saved.

```js
import assert from "node:assert/strict"

// Times are minutes after 17:00. Each row describes one open or blocked path.
// free is gross availability before holds. other counts other cases only.
const base = {capable:true, fresh:true, free:1, other:0, open:true,
              until:30, prepAt:0, handover:2}
const A = {...base, id:"A", lo:5, hi:7, free:0}
const B = {...base, id:"B", lo:10, hi:13, until:16}
const C = {...base, id:"C", lo:14, hi:17, until:25}
function decide(now, roads) {
  const valid = roads.filter(h => h.open && h.capable && h.fresh &&
    h.free > h.other && h.until != null && h.until >= now + h.hi)
  const end = h => Math.max(now + h.hi, h.prepAt) + h.handover
  return valid.sort((a,b) => end(a)-end(b) || a.id.localeCompare(b.id))[0]?.id ?? "CALL"
}
const wet = [{...B,open:false}, {...B,lo:14,hi:17}, {...C,lo:11,hi:14}]
const tests = [
  ["normal",0,[A,B,C],"B"],
  ["nearest ready",0,[{...A,free:1},B,C],"A"],
  ["flood at 17:04",4,wet,"C"],
  ["exact expiry allowed",3,[B],"B"],
  ["one minute late",4,[B],"CALL"],
  ["someone else took B",0,[A,{...B,other:1},C],"C"],
  ["no verification",0,[{...B,fresh:false},{...C,until:null}],"CALL"],
  ["no safe route",0,[{...C,open:false}],"CALL"],
  ["reconfirmed B only",4,[{...wet[1],until:23}],"B"],
  ["slow preparation",0,[{...B,prepAt:22},C],"C"]
]
for (const [name, now, roads, expected] of tests) {
  const actual = decide(now, roads)
  assert.equal(actual,expected,name)
  console.log(name,actual)
}
```

### The experiment worth putting in the deck

Run the same synthetic events through four policies, with identical resource availability, road closures, ability to claim a slot and human-response assumptions. Keep the hidden timeline of actual desk availability separate from what the ranker can see. Never define a failed handoff simply as missing our own deadline. Simulate the actual receiving response independently.

| Policy | Information used | What it isolates |
|---|---|---|
| P0 | Shortest open road time | Familiar nearest baseline |
| P1 | Nearest with documented services | Value of checking capability |
| P2 | Current readiness plus inbound claims | Value of fresh operational information |
| P3 | P2 plus arrival validity and reconfirmation | Incremental value of our idea |

Use 10 scenario types × 10 seeds = 100 paired cases per policy. Start with normal traffic, nearest fully ready, stale feed, total feed loss, peak hour, closure, two simultaneous arrivals, silence, withdrawn acceptance and refusal at the door. Vary travel and desk response times across seeds. Freeze the fixtures before looking at results. Run a second set where promised windows are unreliable. Avoid giving P3 future knowledge. Record manual decisions consistently.

| Metric | Definition and expected evidence |
|---|---|
| First destination failure | First receiving desk refuses at arrival ÷ journeys reaching a first destination. Also show unresolved cases separately. |
| Time to handoff | From the same start event to actual simulated handoff. Show median, p90 and completion count. Flag unfinished cases. |
| False confirmation | Count green accepted labels after withdrawal, expiry or a missing required resource. Target zero. |
| Last-slot conflicts | Run 20 pairs of simultaneous accept requests for one slot. Target zero double claims. |
| Network recovery | Retry duplicate events, reload offline and force one failed replay. Count lost events and repeated state changes. Target zero. |
| Stability and speed | Destination changes per journey and p95 local ranking latency on a named device. Target under two seconds for the demo, without waiting for a desk reply. |
| Privacy | Inspect family and receiving payloads with a synthetic identifier planted in input notes. Target zero occurrences. |

Report cases where P3 loses. A deliberately conservative window can send the crew farther or cause extra calls. Show the sensitivity to a shorter or longer commitment. If the full experiment is unfinished, present the ten checks as logic tests and the benchmark as future validation. Never turn a simulated ETA difference into lives saved.

## 8. Round Zero presentation

Fit these story beats into the official template. Combine them if fewer slides are available.

| Beat | Visual and speaking point |
|---|---|
| 1. Mumbai problem | A five-minute facility with zero slots. Why can the shortest ride lead to a second trip? |
| 2. People | Dispatcher choosing, crew moving, receiving desk preparing and family waiting. One unmet need each. |
| 3. Decision | Three candidate cards. Show why A fails and why B currently wins. |
| 4. Original contribution | One timeline before and after the Kurla closure. Circle +3, −5 and +7. |
| 5. Architecture | Desk observations and route options enter the matcher. A trained person approves. One versioned event updates the relevant views. |
| 6. Reality and safety | Source labels, no-feed fallback, offline age, withdrawal, current-position transfer and family payload. |
| 7. Evidence | Show measured checks, then P2 vs P3 if run. Include a case where the simplest choice wins. |
| 8. Impact and rollout | Two-desk pilot, unresolved cases and time to handoff. SDG 3 is primary. SDG 9 covers interoperable infrastructure, 11 resilient city mobility and 17 agency partnerships. |

**Questions worth rehearsing**

- **Why would hospitals participate?** They receive a small advance briefing and can update availability with one action. Pilot the workflow with willing desks and measure response burden before seeking integrations.
- **What if two operators claim the last bed?** A transaction protects claims within our shared service. External occupancy can still change. The desk can withdraw and dispatch gets a fresh alternative.
- **What if a hospital never answers?** Keep the option unconfirmed, surface the backup and call action, and allow the trained team to continue without waiting.
- **Why not just use navigation software?** A map can estimate when we arrive. Our demo asks whether the team can still receive us then, and records what happens if it cannot.
- **What is actually live?** A desk action and its propagation can be real inside the prototype. The geography, road timing, closures and capacity are fixtures unless explicitly connected and verified.
- **What makes this different from a 20-minute hold?** The same hold can be sufficient on a clear road and insufficient after a detour. The interface exposes that change and requests a new decision while travel continues.

## 9. Rankings

These are my comparative estimates, not results from the organisers. The points measure how well the available evidence supports a Round Zero story. Scores for project 8 assume the specified two-day build, working recovery tests and a clear deck. Only its small decision example has been executed here. No project has been measured in a common clinical trial or common runtime benchmark.

### A. Practical engineering comparison

Each column is out of five, equally weighted. 1 means little evidence, 3 means a usable partial path and 5 means especially strong evidence or design for that dimension. “Solo” rates how easy it is to build a similar narrow demonstration in two days, independent of copying rights. “Proof” rewards runnable tests, honest simulation disclosures and meaningful comparisons. Ties share rank.

| Rank | Project | Matching | Mumbai roads | Desk and diversion | Offline | Privacy | Proof | Solo | /35 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | ReadyRoute | 5 | 4 | 4 | 5 | 5 | 5 | 3 | 31 |
| 2 | Arrival Window · target | 5 | 3 | 5 | 4 | 4 | 4 | 5 | 30 |
| 3 | Goldline | 4 | 5 | 5 | 2 | 4 | 4 | 3 | 27 |
| 4 | Hospito | 4 | 3 | 4 | 2 | 5 | 3 | 3 | 24 |
| 5 | Golden-Hour | 4 | 4 | 4 | 1 | 3 | 3 | 4 | 23 |
| 5 | green-alert | 3 | 4 | 4 | 3 | 3 | 3 | 3 | 23 |
| 7 | Mumbai Dispatch | 5 | 3 | 3 | 1 | 2 | 5 | 1 | 20 |
| 8 | AMBUROUTE | 4 | 1 | 1 | 1 | 2 | 5 | 2 | 16 |

ReadyRoute earns the strongest engineering assessment for breadth and evidence. Our target sacrifices real routing integration and depth of evaluation for a compact, testable workflow. AMBUROUTE ranks low on this brief despite being the clearest source for licensed adaptation.

### B. Official judging framework · 30 marks

The six official criteria are **problem understanding and relevance**, **innovation and solution design**, **technical implementation**, **feasibility and scalability**, **impact and SDG alignment**, and **presentation and communication**. Each is worth five. The first five columns give a subtotal out of 25. The final five are a proxy for how clearly the README, diagrams, scenario or proposed storyboard communicate the idea. Actual team delivery is unknown. Half marks express judgement, not an official scoring increment.

| Rank | Project | Problem | Innovation | Technical | Feasibility | Impact | /25 | Presentation proxy | /30 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | ReadyRoute | 5 | 4.5 | 5 | 4 | 4.5 | 23 | 4 | 27 |
| 1 | Arrival Window · target | 5 | 4.5 | 4 | 4.5 | 4 | 22 | 5 | 27 |
| 3 | Goldline | 5 | 4 | 4.5 | 4 | 4 | 21.5 | 5 | 26.5 |
| 4 | Hospito | 4.5 | 3.5 | 4.5 | 4 | 3.5 | 20 | 4 | 24 |
| 5 | Mumbai Dispatch | 4 | 4.5 | 5 | 2.5 | 4 | 20 | 3.5 | 23.5 |
| 6 | green-alert | 4.5 | 3.5 | 4 | 3 | 3.5 | 18.5 | 4.5 | 23 |
| 7 | Golden-Hour | 4 | 3.5 | 4 | 3.5 | 3.5 | 18.5 | 4 | 22.5 |
| 8 | AMBUROUTE | 2.5 | 4.5 | 4.5 | 3 | 3 | 17.5 | 3.5 | 21 |

**How to interpret the order.** ReadyRoute has a stronger evidence package. Goldline has a mature story for all four audiences. Hospito’s access controls improve feasibility. The Java engine demonstrates real engineering but adds operational burden and less desk interaction. Green-alert’s clear comparison is weakened by fallback assumptions. Golden-Hour is focused but needs stronger recovery and privacy controls. AMBUROUTE solves a different geographic and operational problem.

**Our target depends heavily on execution.** With the same first-five estimate and a 3/5 presentation, the projection falls to 25. With only a diagram, no evidence of recovery and an untested operator workflow, reduce technical and feasibility expectations as well. The easiest way to challenge the leader is to show one honest P2-versus-P3 result, a late acceptance that cannot corrupt the new destination, and a clean refusal-at-the-door replay. No score guarantees shortlisting.

**Final decision** — Study ReadyRoute for evaluation, Goldline for the hospital conversation and Hospito for uncertainty. Build the timeline first. If time is scarce, cut integrations before cutting the hospital reply, the failure case or the official deck.
