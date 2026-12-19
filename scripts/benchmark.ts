// Paired counterfactual exercise. The outcome tape and visible inputs are
// created before any policy runs. There is no hidden state in rank().
import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync } from 'node:fs'
import { cpus } from 'node:os'
import { createHash } from 'node:crypto'
import { MIN, START } from '../src/domain.ts'
import type { Incident, World } from '../src/domain.ts'
import { routes, edges } from '../src/roads.ts'
import { Store } from '../src/store.ts'
import { seed } from '../src/seed.ts'
import { decide } from '../src/engine.ts'
import 'fake-indexeddb/auto'
import { enqueue, replay, pendingCount } from '../src/offline.ts'

const categories = [
  'routine',
  'nearest ready',
  'stale',
  'feed loss',
  'peak',
  'closure',
  'contested',
  'silence',
  'withdrawal',
  'door refusal',
]
const policies = ['P0', 'P1', 'P2', 'P3'] as const
type Policy = (typeof policies)[number]
const variants = ['standard', 'unreliable', 'short', 'long']
const sites = ['A', 'B', 'C']
const sum = (a: number[]) => a.reduce((s, x) => s + x, 0)
function quantile(a: number[], p: number) {
  return a.slice().sort((x, y) => x - y)[Math.ceil(p * a.length) - 1] ?? null
}
function tape(category: string, rep: number, variant: string) {
  const id = category + '-' + rep
  // Stable keyed draws, independent of which path the policy traverses.
  const draw = (key: string) =>
    createHash('sha256')
      .update('aw-v1/' + id + '/' + key)
      .digest()
      .readUInt32BE() /
    2 ** 32
  const slots: Record<string, number> = { A: Number(category === 'nearest ready'), B: 1, C: 1 }
  const competitor = category === 'contested'
  const serviceA = rep % 2 === 0 || slots.A === 1
  const stress = variant === 'unreliable'
  const desk = Object.fromEntries(
    sites.map((h) => [
      h,
      {
        reply: 0.5 + Math.floor(draw(h + 'reply') * 2) * 0.5,
        // Elapsed minute at which an unrelated admission takes the resource.
        loss:
          draw(h + 'loss') < (stress ? 0.34 : 0.04)
            ? 7 + Math.floor(draw(h + 'admission') * 12)
            : h === 'B' && category === 'closure'
              ? 16 + Math.floor(draw('relief') * 9)
              : 90,
        silent: h === 'B' && category === 'silence',
        withdraw: h === 'B' && category === 'withdrawal',
        refuse: h === 'B' && category === 'door refusal',
        extend: draw(h + 'extra') < 0.35,
      },
    ]),
  )
  const duration = Object.fromEntries(edges.map((e) => [e.id, draw(e.id)]))
  return { id, category, rep, variant, slots, serviceA, competitor, desk, duration }
}
type Tape = ReturnType<typeof tape>
function visible(t: Tape) {
  const w = seed(t.slots.A ? 'ready' : 'normal')
  w.roads.peak = t.category === 'peak'
  if (t.competitor)
    w.claims.push({
      caseId: 'other',
      facility: 'B',
      resource: 'slot',
      until: START + 60 * MIN,
      status: 'active',
    })
  for (const f of w.facilities) {
    if (f.id === 'A' && !t.serviceA) f.capabilities = f.capabilities.filter((x) => x !== 'team')
    if (t.category === 'feed loss') f.observations = []
    for (const o of f.observations) {
      if (f.id === 'B' && t.category === 'stale') {
        o.observedAt -= 40 * MIN
        o.freshUntil = START - MIN
      }
      if (o.availableThrough !== null)
        o.availableThrough += MIN * (t.variant === 'short' ? -4 : t.variant === 'long' ? 6 : 0)
    }
  }
  return w
}
function rank(w: World, c: Incident, policy: Policy): string | null {
  if (policy === 'P3') return decide(w, c).best
  if (policy === 'P2') {
    // Remove only the forward-looking coverage test. Do not revive an
    // already expired report. Keep capability, freshness and existing claims.
    const present = structuredClone(w)
    for (const f of present.facilities)
      for (const o of f.observations) {
        if (o.availableThrough !== null && o.availableThrough >= w.now)
          o.availableThrough = START + 180 * MIN
      }
    return decide(present, present.cases[0]).best
  }
  return (
    w.facilities
      .filter(
        (f) =>
          !c.excluded.includes(f.id) &&
          (policy === 'P0' || c.needs.every((r) => f.capabilities.includes(r))),
      )
      .map((f) => ({ id: f.id, route: routes(w, c.position, f.id)[0] }))
      .filter((x) => x.route)
      .sort((a, b) => a.route.high - b.route.high || a.id.localeCompare(b.id))[0]?.id ?? null
  )
}
function run(t: Tape, policy: Policy) {
  const w = visible(t),
    c = w.cases[0]
  const choices: string[] = [],
    doors: string[] = [],
    trace: string[] = []
  const times: number[] = []
  let finish: number | null = null,
    failures = 0,
    falseConfirmations = 0,
    doubleAllocations = 0,
    reconfirmations = 0
  const minute = () => (w.now - START) / MIN
  function move(id: string) {
    const e = edges.find((e) => e.id === id)!
    assert.equal(c.position, e.from)
    const scale = w.roads.peak ? 1.5 : 1
    const lo = Math.ceil(e.low * scale),
      hi = Math.ceil(e.high * scale)
    w.now += MIN * (lo + Math.floor(t.duration[id] * (hi - lo + 1)))
    c.position = e.to
    c.positionAt = w.now
    expire()
  }
  function expire() {
    for (const x of w.claims) if (x.status === 'active' && x.until < w.now) x.status = 'released'
  }
  function exclude(h: string, reason: string) {
    trace.push(minute() + ' ' + h + ' ' + reason)
    c.excluded.push(h)
    c.destination = null
    for (const x of w.claims) if (x.caseId === c.id) x.status = 'released'
    const a = c.alerts.at(-1)
    if (a?.facility === h) a.status = 'withdrawn'
  }
  function free(h: string) {
    return (
      t.slots[h] >
      w.claims.filter(
        (x) => x.status === 'active' && x.facility === h && x.resource === 'slot' && x.caseId !== c.id,
      ).length
    )
  }
  // The ranker never sees desk or physical outcomes. Only the simulated
  // hospital checks its own current state and later the actual arrival.
  function ready(h: string) {
    return free(h) && (h !== 'A' || t.serviceA) && minute() < t.desk[h].loss
  }
  function observeLabel(h: string) {
    const a = c.alerts.at(-1)!
    const green =
      policy === 'P3'
        ? decide(w, c).window.status === 'confirmed'
        : a.status === 'accepted' && a.until !== null && a.until >= w.now
    if (green && (a.status !== 'accepted' || a.until === null || a.until < w.now || !ready(h)))
      falseConfirmations++
  }
  // At most one operator-approved proposal per hospital. The operator
  // follows each policy suggestion verbatim, including explicit CALL.
  while (c.excluded.length < sites.length) {
    const start = performance.now()
    const h = rank(w, c, policy)
    times.push(performance.now() - start)
    if (!h) {
      trace.push(minute() + ' call')
      break
    }
    assert(!c.excluded.includes(h))
    choices.push(h)
    const d = t.desk[h]
    const f = w.facilities.find((f) => f.id === h)!
    if (!ready(h)) {
      exclude(h, 'desk unavailable')
      continue
    }
    const until = f.observations[0]?.availableThrough ?? START + ({ A: 30, B: 16, C: 25 }[h] ?? 0) * MIN
    if (until < w.now) {
      exclude(h, 'no current commitment')
      continue
    }
    c.destination = h
    c.journey = 'enroute'
    const sent = w.now
    c.alerts.push({
      id: 'a' + h,
      facility: h,
      status: 'sent',
      sentAt: sent,
      replyBy: sent + 1.5 * MIN,
      until: null,
    })
    const alert = c.alerts.at(-1)!
    const first = routes(w, c.position, h)[0]
    assert(first)
    // All initial positives and timeouts overlap travel. The road event
    // occurs at the first junction. A direct leg has no such checkpoint.
    if (first.path[1] === 'J') move(first.edges[0])
    if (d.silent) {
      exclude(h, 'timeout')
      continue
    }
    if (!ready(h)) {
      exclude(h, 'capacity changed')
      continue
    }
    alert.status = 'accepted'
    alert.until = until
    trace.push((sent - START) / MIN + d.reply + ' ' + h + ' accepted')
    for (const resource of c.needs) {
      w.claims.push({ caseId: c.id, facility: h, resource, until, status: 'active' })
      if (
        w.claims.filter((x) => x.facility === h && x.resource === resource && x.status === 'active')
          .length > 1
      )
        doubleAllocations++
    }
    if (t.category === 'closure' && c.position === 'J') {
      w.roads.closed = ['flood']
      w.roads.version++
    }
    if (d.withdraw) {
      exclude(h, 'withdrawn')
      observeLabel(h)
      continue
    }
    if (policy === 'P3' && decide(w, c).window.status === 'reconfirm') {
      reconfirmations++
      if (!d.extend) {
        exclude(h, 'extension declined')
        continue
      }
      alert.until = START + 35 * MIN
      for (const x of w.claims) if (x.caseId === c.id && x.status === 'active') x.until = alert.until
      trace.push(minute() + ' ' + h + ' extended')
    }
    observeLabel(h)
    const route = routes(w, c.position, h)[0]
    if (!route) {
      exclude(h, 'unreachable')
      continue
    }
    for (const edge of route.edges) move(edge)
    doors.push(h)
    observeLabel(h)
    if (!ready(h) || d.refuse) {
      failures++
      exclude(h, 'turned away')
      continue
    }
    finish = minute() + f.handover
    trace.push(minute() + ' ' + h + ' received')
    break
  }
  return {
    variant: t.variant,
    id: t.id,
    category: t.category,
    rep: t.rep,
    policy,
    proposals: choices.join('>'),
    visits: doors.join('>'),
    firstFailure: doors.length ? Number(failures > 0) : null,
    handoff: finish,
    unresolved: Number(finish === null),
    changes: Math.max(0, choices.length - 1),
    falseConfirmations,
    doubleAllocations,
    reconfirmations,
    trace: trace.join(' / '),
    times,
  }
}

async function networkCheck() {
  let attempts = 0
  const db = new Store(':memory:')
  const epoch = db.read().epoch
  const send: typeof fetch = async (_, init) => {
    const cmd = JSON.parse(String(init?.body))
    attempts++
    const receipt = db.execute(cmd)
    if (attempts % 9 === 1) throw Error('lost reply')
    return Response.json(receipt)
  }
  const n = 100
  for (let i = 0; i < n; i++)
    await enqueue({
      caseId: 'aw01',
      epoch,
      key: 'event-' + i,
      role: 'driver',
      type: 'position',
      position: i % 2 ? 'A' : 'J',
      version: 1,
    })
  for (let j = 0; j <= n && (await pendingCount('driver', 'aw01')); j++)
    await replay('driver', 'aw01', send)
  const pending = await pendingCount('driver', 'aw01')
  assert.equal(pending, 0)
  const delivered = db
    .history('aw01')
    .filter((x) => x.type === 'position')
    .map((x) => x.key)
  assert.equal(db.read().cases[0].version, n + 1)
  db.close()
  assert.deepEqual(
    delivered,
    Array.from({ length: n }, (_, i) => 'event-' + i),
  )
  return { events: n, attempts, pending, lost: n - delivered.length }
}

const inputs = variants.flatMap((v) =>
  categories.flatMap((c) => Array.from({ length: 10 }, (_, i) => tape(c, i, v))),
)
for (const p of policies) for (const t of inputs.slice(0, 10)) run(t, p)
const rows = inputs.flatMap((t) => policies.map((_, i) => run(t, policies[(i + t.rep) % 4])))
assert.equal(rows.length, 1600)
assert(rows.every((x) => x.handoff === null || x.handoff > 0))
assert(rows.every((x) => !x.doubleAllocations))
const results = variants.flatMap((variant) =>
  policies.map((policy) => {
    const group = rows.filter((r) => r.variant === variant && r.policy === policy)
    const completed = group.flatMap((x) => (x.handoff === null ? [] : [x.handoff]))
    const reached = group.filter((x) => x.firstFailure !== null)
    const failed = sum(reached.map((x) => x.firstFailure!))
    const lat = group.flatMap((x) => x.times)
    assert.equal(group.length, 100)
    return {
      variant,
      policy,
      completed: completed.length,
      unresolved: 100 - completed.length,
      reached: reached.length,
      failed,
      percentFailed: +((100 * failed) / reached.length).toFixed(2),
      median: quantile(completed, 0.5),
      p90: quantile(completed, 0.9),
      changes: sum(group.map((x) => x.changes)),
      falseConfirmations: sum(group.map((x) => x.falseConfirmations)),
      doubleAllocations: sum(group.map((x) => x.doubleAllocations)),
      reconfirmations: sum(group.map((x) => x.reconfirmations)),
      p95RankMs: +quantile(lat, 0.95)!.toFixed(4),
    }
  }),
)
const pairs = inputs
  .filter((t) => t.variant === 'standard')
  .map((t) => {
    const pair = rows.filter((x) => x.variant === t.variant && x.id === t.id)
    const p2 = pair.find((x) => x.policy === 'P2')!.handoff
    const p3 = pair.find((x) => x.policy === 'P3')!.handoff
    return { id: t.id, p2, p3, delta: p2 === null || p3 === null ? null : p3 - p2 }
  })
const slower = pairs.filter((x) => x.delta !== null && x.delta > 0)
const faster = pairs.filter((x) => x.delta !== null && x.delta < 0)
const ties = pairs.filter((x) => x.delta === 0)
const lost = pairs.filter((x) => x.p2 !== null && x.p3 === null)
const gained = pairs.filter((x) => x.p2 === null && x.p3 !== null)
const offline = await networkCheck()
const host = process.version + ' · ' + cpus()[0].model
const header = Object.keys(rows[0]).filter((k) => k !== 'times') as (keyof (typeof rows)[number])[]
mkdirSync('results', { recursive: true })
writeFileSync(
  'results/benchmark.csv',
  [header.join(','), ...rows.map((x) => header.map((k) => JSON.stringify(x[k] ?? '')).join(','))].join(
    '\n',
  ) + '\n',
)
writeFileSync(
  'results/benchmark.json',
  JSON.stringify({ host, offline, results, pairs, inputs, rows }, null, 2) + '\n',
)
console.table(results)
console.log({ offline, slower, faster, lost, gained })
const table = (data: typeof results) =>
  [
    '| Variant | Policy | Handoffs | Unresolved | First refusal / reached | Rate | Median min | p90 min | Changes | False green | Double | Rechecks | p95 ms |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...data
      .map((x) =>
        [
          x.variant,
          x.policy,
          x.completed,
          x.unresolved,
          x.failed + ' / ' + x.reached,
          x.percentFailed + '%',
          x.median,
          x.p90,
          x.changes,
          x.falseConfirmations,
          x.doubleAllocations,
          x.reconfirmations,
          x.p95RankMs,
        ].join(' | '),
      )
      .map((x) => '| ' + x + ' |'),
  ].join('\n')
const byCategory = categories.map((category) => {
  const groups = policies.map((p) =>
    rows.filter((x) => x.variant === 'standard' && x.policy === p && x.category === category),
  )
  return (
    '| ' +
    [
      category,
      ...groups.map(
        (g) =>
          g.filter((x) => x.handoff !== null).length +
          ' / ' +
          g.filter((x) => x.firstFailure === 1).length,
      ),
    ].join(' | ') +
    ' |'
  )
})
const p3Standard = results.find((x) => x.policy === 'P3' && x.variant === 'standard')!
const p2Standard = results.find((x) => x.policy === 'P2' && x.variant === 'standard')!
const formatting = (x: (typeof pairs)[number]) =>
  x.id + ' (' + (x.p2 ?? 'unresolved') + ' → ' + (x.p3 ?? 'unresolved') + ')'
const report = `# Arrival Window · synthetic comparison

Run **npm run benchmark** from the project root. This regenerates this file, [all inputs and traces including rank timings](results/benchmark.json) and [one CSV row per run](results/benchmark.csv). The inputs and outcomes repeat. CPU timings vary. No patient records, live feeds or measured Mumbai travel times are involved.

## Main result

**P3 completed ${p3Standard.completed} cases compared with ${p2Standard.completed} for P2.** The stricter rule can leave crews needing a manual call. Compare unresolved cases before interpreting handoff times or refusal rates. Median and p90 values among completions alone cannot establish an improvement.

${table(results.filter((x) => x.variant === 'standard'))}

For cases completed by both P2 and P3, P3 was faster in ${faster.length}, tied in ${ties.length} and slower in ${slower.length}. P2 alone completed ${lost.length}. P3 alone completed ${gained.length}. The remaining ${100 - faster.length - ties.length - slower.length - lost.length - gained.length} had no completion under either policy.

- Faster paired examples, minutes from request to handoff, P2 → P3 — ${faster.map(formatting).join(', ') || 'none'}.
- P3 losses — ${[...lost, ...slower].map(formatting).join(', ') || 'none'}.
- In peak traffic B can take up to 20 minutes and C up to 26, beyond the 16 and 25 minute commitments. P3 asks for contact. A manual resolution time is unknown and left unmodelled.
- In closure-8 the desk grants an extension but external demand takes the slot. A valid time window does not prove physical availability. The transfer would extend beyond C’s reported horizon.

### Per category

Cells give **completed handoffs / first-door refusals** out of ten inputs. A refusal can still lead to a completed transfer.

| Category | P0 | P1 | P2 | P3 |
|---|---:|---:|---:|---:|
${byCategory.join('\n')}

## Sensitivity

${table(results.filter((x) => x.variant !== 'standard'))}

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
- p95 milliseconds measure individual local ranking calls after ten warm-ups per policy, including P2’s copy to mask future horizons. Machine — ${host}. No transport, database or rendering overhead.
- Separate offline exercise using the actual queue, fake-indexeddb and the real SQLite store in memory with every ninth acknowledgement lost starting with the first. ${offline.events} position events, ${offline.attempts} sends, ${offline.pending} pending, **${offline.lost} lost**. Replay order, receipt deduplication and final case version are asserted. This measures retries within one process, without a browser crash, disk failure or real radio outage.
`
writeFileSync('BENCHMARK.md', report)
