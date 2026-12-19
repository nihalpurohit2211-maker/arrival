# Mumbai replay data

The clock starts at **17:00 IST on 18 December 2026**. The simulation uses explicit time events and reported position updates. Polling does not advance time. A stationary position stays the origin for every new calculation, so advancing time alone pushes arrival later. Movement is discrete between graph nodes. No GPS service, live weather, hospital system or road survey is connected. Times and counts are scripted engineering fixtures. No patient data is required.

## Reset fixtures

`src/seed.ts` returns an independent world on each call. The initial ambulance MH-01 is at K, with case aw01 requiring one slot and one team. Both are coded resources. A second incident uses a separate ambulance. Freshness lasts 30 simulated minutes initially. All resources begin prepared. The simulated handover takes two minutes.

| Site | Initial slots | Team | Provisional through IST | Initial journey |
| --- | ---: | ---: | --- | --- |
| A · BKC | 0 | 1 | 17:30 | 5–7 min |
| B · Sion | 1 | 1 | 17:16 | 10–13 min |
| C · Chembur | 1 | 1 | 17:25 | 14–17 min |

- `normal` loads the table above. The other supported resource codes each have a count of one where listed in the directory. See the exact capability arrays in `src/seed.ts`.
- `ready` gives A a slot.
- `missing` preserves the capability directory and removes every observation.
- `blocked` closes every graph edge.
- `race` adds MH-02 with case aw02 requiring the same resources.

## Directed graph

`src/roads.ts` contains the complete synthetic network and schematic coordinates. The direct Chembur express link from K to C takes 14–17 minutes, while the alternate path via J takes 14–18. K is Kurla pickup, J is a junction, L marks the LBS detour, and A–C are fictional facility entrances. Each edge has its own direction, time interval, label and ID. Reverse travel requires another directed edge. The router removes closed edges and scales each remaining bound by its edge multiplier and an optional 1.5 peak factor, rounding each edge upward to whole minutes. Peak mode is explicitly controlled, independent of the workstation clock. A high multiplier represents congestion. Only a confirmed closure removes a road.

Dijkstra minimizes the sum of upper bounds, then the sum of lower bounds, then a stable edge ID sequence. A sorted frontier suffices for six nodes. For an alternative, remove one optimum edge per search and pick the best surviving path. Any distinct simple path must omit at least one edge from the optimum. This returns the top two paths where they exist. A route to the same node takes zero minutes.

## Replay arithmetic

| At | Path | Calculation | Arrival | Commitment | Margin |
| --- | --- | --- | --- | --- | ---: |
| 17:00 | K → J → B | 3–4 plus 7–9 | 17:10–17:13 | B through 17:16 | +3 |
| 17:04 | J → L → B | 6–7 plus 8–10 | 17:18–17:21 | B through 17:16 | −5 |
| 17:04 | J → C | 11–14 | 17:15–17:18 | C through 17:25 | +7 |

The flood scenario reports arrival at J four minutes into the trip and closes the J → B low road (edge ID `flood`). A fresh route to C begins at J. Its window becomes confirmed only after dispatch approval and explicit desk acceptance. If B extends to 17:23 instead, its new margin is +2. For an at-door transfer, the B → C exit takes 7–9 minutes. Late transfers may require renewed desk coverage.

To model another locality, replace the nodes and directed edge data, facility fixtures, scenario movement and relevant validation allowlists. Re-run the canonical suite with the original fixtures before adding another city.
