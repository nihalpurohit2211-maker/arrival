# Arrival Window · synthetic comparison

Run **npm run benchmark** from the project root. This regenerates this file, [all inputs and traces including rank timings](results/benchmark.json) and [one CSV row per run](results/benchmark.csv). The inputs and outcomes repeat. CPU timings vary. No patient records, live feeds or measured Mumbai travel times are involved.

## Main result

**P3 completed 79 cases compared with 90 for P2.** The stricter rule can leave crews needing a manual call. Compare unresolved cases before interpreting handoff times or refusal rates. Median and p90 values among completions alone cannot establish an improvement.

| Variant | Policy | Handoffs | Unresolved | First refusal / reached | Rate | Median min | p90 min | Changes | False green | Double | Rechecks | p95 ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| standard | P0 | 100 | 0 | 17 / 100 | 17% | 18 | 22 | 137 | 4 | 0 | 0 | 0.1021 |
| standard | P1 | 100 | 0 | 17 / 100 | 17% | 18 | 22 | 92 | 4 | 0 | 0 | 0.136 |
| standard | P2 | 90 | 10 | 15 / 90 | 16.67% | 18 | 22 | 35 | 2 | 0 | 0 | 0.9079 |
| standard | P3 | 79 | 21 | 13 / 80 | 16.25% | 18 | 21 | 37 | 3 | 0 | 10 | 0.1803 |

For cases completed by both P2 and P3, P3 was faster in 5, tied in 74 and slower in 0. P2 alone completed 11. P3 alone completed 0. The remaining 10 had no completion under either policy.

- Faster paired examples, minutes from request to handoff, P2 → P3 — closure-0 (28 → 18), closure-3 (21 → 20), closure-4 (30 → 19), closure-5 (21 → 17), closure-7 (21 → 19).
- P3 losses — peak-0 (19 → unresolved), peak-1 (22 → unresolved), peak-2 (20 → unresolved), peak-3 (21 → unresolved), peak-4 (20 → unresolved), peak-5 (22 → unresolved), peak-6 (22 → unresolved), peak-7 (20 → unresolved), peak-8 (22 → unresolved), peak-9 (20 → unresolved), closure-8 (29 → unresolved).
- In peak traffic B can take up to 20 minutes and C up to 26, beyond the 16 and 25 minute commitments. P3 asks for contact. A manual resolution time is unknown and left unmodelled.
- In closure-8 the desk grants an extension but external demand takes the slot. A valid time window does not prove physical availability. The transfer would extend beyond C’s reported horizon.

### Per category

Cells give **completed handoffs / first-door refusals** out of ten inputs. A refusal can still lead to a completed transfer.

| Category | P0 | P1 | P2 | P3 |
|---|---:|---:|---:|---:|
| routine | 10 / 2 | 10 / 2 | 10 / 2 | 10 / 2 |
| nearest ready | 10 / 0 | 10 / 0 | 10 / 0 | 10 / 0 |
| stale | 10 / 0 | 10 / 0 | 10 / 0 | 10 / 0 |
| feed loss | 10 / 2 | 10 / 2 | 0 / 0 | 0 / 0 |
| peak | 10 / 0 | 10 / 0 | 10 / 0 | 0 / 0 |
| closure | 10 / 3 | 10 / 3 | 10 / 3 | 9 / 1 |
| contested | 10 / 0 | 10 / 0 | 10 / 0 | 10 / 0 |
| silence | 10 / 0 | 10 / 0 | 10 / 0 | 10 / 0 |
| withdrawal | 10 / 0 | 10 / 0 | 10 / 0 | 10 / 0 |
| door refusal | 10 / 10 | 10 / 10 | 10 / 10 | 10 / 10 |

## Sensitivity

| Variant | Policy | Handoffs | Unresolved | First refusal / reached | Rate | Median min | p90 min | Changes | False green | Double | Rechecks | p95 ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| unreliable | P0 | 87 | 13 | 27 / 100 | 27% | 17 | 22 | 140 | 15 | 0 | 0 | 0.068 |
| unreliable | P1 | 87 | 13 | 27 / 100 | 27% | 17 | 22 | 95 | 15 | 0 | 0 | 0.0675 |
| unreliable | P2 | 79 | 21 | 25 / 90 | 27.78% | 18 | 22 | 38 | 13 | 0 | 0 | 0.5272 |
| unreliable | P3 | 68 | 32 | 22 / 80 | 27.5% | 17 | 21 | 37 | 16 | 0 | 10 | 0.0929 |
| short | P0 | 100 | 0 | 17 / 100 | 17% | 18 | 22 | 137 | 4 | 0 | 0 | 0.0657 |
| short | P1 | 100 | 0 | 17 / 100 | 17% | 18 | 22 | 92 | 4 | 0 | 0 | 0.0643 |
| short | P2 | 90 | 10 | 15 / 90 | 16.67% | 18 | 22 | 35 | 2 | 0 | 0 | 0.5626 |
| short | P3 | 80 | 20 | 0 / 80 | 0% | 17 | 19 | 0 | 0 | 0 | 0 | 0.1861 |
| long | P0 | 100 | 0 | 17 / 100 | 17% | 18 | 22 | 137 | 7 | 0 | 0 | 0.068 |
| long | P1 | 100 | 0 | 17 / 100 | 17% | 18 | 22 | 92 | 7 | 0 | 0 | 0.0637 |
| long | P2 | 90 | 10 | 15 / 90 | 16.67% | 18 | 22 | 35 | 5 | 0 | 0 | 0.5266 |
| long | P3 | 90 | 10 | 15 / 90 | 16.67% | 18 | 22 | 35 | 5 | 0 | 0 | 0.1403 |

Unreliable increases the probability of an unreported admission from 4% to 34% per site. Short and long shift reported horizons and initial promises by −4 and +6 minutes respectively, keeping physical demand fixed. A desk without a feed retains its default response. These artificial stressors test sensitivity. They have no empirical calibration. The scenarios deliberately target B, so bypassing it can avoid many failures by construction.

## Protocol

1. Generate ten keyed seeds per category for all four variants before ranking. Keys use SHA-256 of aw-v1, category, replicate and event name. All four policies see the same initial world, gross counts, directed road events, decision checkpoints and local reservation rules. Policy order rotates. Preserve the hidden tape outside the inputs to the ranker.
2. P0 chooses the shortest open upper travel time. P1 adds documented capability. P2 uses the real decision engine with valid observation horizons extended for ranking only, retaining present capacity, freshness and competing claims. P3 uses the unmodified engine and requests a desk extension if coverage breaks at the junction. Tie breaks use facility ID. Each operator is assumed to follow every proposal, including transfers. A call with no qualifying option ends the run as unresolved.
3. A has no slot except in the nearest-ready control. It lacks the team in odd replicates when full. Stale ages B’s feed. Feed loss removes all observations. Peak scales the roads. Closure removes the Kurla low road at J. Contested starts with another ambulance holding B’s slot. Silence, withdrawal and forced door refusal affect B only. All runs use the same two-resource need and two minutes for handover.
4. An immediate desk check rejects missing capability or capacity. Successful answers take 30 or 60 seconds in parallel with travel. The simulator applies those answers at the next decision checkpoint. A silent desk times out by the junction. A withdrawal there triggers review for all policies. At a breach P3 can receive an immediate extension through minute 35 with a 35% keyed draw. A refusal releases the claim. A rejected site is excluded for the rest of the case. All policies make the same local holds on acceptance, release after expiry and can still arrive without a valid commitment. No one waits for the screen. Travel samples each edge uniformly over its integer range.
5. Independently sample hidden unreported losses at minutes 7–18. In the closure scenario B also faces turnover at minutes 16–24 if no earlier loss was drawn. Physical admission depends on actual capacity, team and refusal tape, never on whether the promised time was met. A turned-away crew starts from the entrance. No additional refusal penalty is imposed.
6. This is an in-memory counterfactual harness using the real graph and P2/P3 matcher. It simplifies reply timing, position samples, reservations and operator behaviour. It does not run HTTP or SQLite for each policy. Gross counts are binary and the contested case uses a pre-existing reservation. See tests/race.test.ts for true SQLite contention. Eligible results on tiny graphs do not measure city-scale performance.

## Metric definitions and integration checks

- First refusal rate divides first physical door refusals by incidents reaching a first door. A negative desk answer before arrival is a proposal change, excluded from this failure metric. Changes count proposals after the first, even before departure.
- Handoff minutes include travel through transfers and handover. Median and p90 use nearest ranks among completions only. Unresolved is reported separately.
- False green counts sampled positive labels despite withdrawal, expiry or physical resource loss at the post-reply checkpoint or arrival. Baselines require an active, unexpired desk reply. P3 also checks its actual window. A forced refusal with resources still present counts in the refusal metric. Hidden losses may fool every policy. Double counts overlapping local holds of the same unit.
- p95 milliseconds measure individual local ranking calls after ten warm-ups per policy, including P2’s copy to mask future horizons. Machine — v24.18.0 · Intel(R) Core(TM) i5-6300U CPU @ 2.40GHz. No transport, database or rendering overhead.
- Separate offline exercise using the actual queue, fake-indexeddb and the real SQLite store in memory with every ninth acknowledgement lost starting with the first. 100 position events, 113 sends, 0 pending, **0 lost**. Replay order, receipt deduplication and final case version are asserted. This measures retries within one process, without a browser crash, disk failure or real radio outage.
