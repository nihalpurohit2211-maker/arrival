import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MIN, START } from '../src/domain.ts'
import type { World, Incident, Claim, Alert } from '../src/domain.ts'
import { seed } from '../src/seed.ts'
import { decide, effective } from '../src/engine.ts'
import { routes } from '../src/roads.ts'

const at = (minute: number) => START + minute * MIN
const claim: Claim = { caseId: 'aw02', resource: 'slot', facility: 'B', status: 'active', until: at(16) }
const accepted: Alert = {
  id: 'a1',
  facility: 'B',
  status: 'accepted',
  sentAt: START,
  replyBy: at(2),
  until: at(16),
}
function approve(c: Incident) {
  c.destination = 'B'
  c.journey = 'enroute'
  c.alerts.push({ ...accepted })
}
function flood(w: World, c: Incident) {
  w.now = at(4)
  w.roads.closed = ['flood']
  c.position = 'J'
  c.positionAt = w.now
}
const choose = (w: World) => decide(w, w.cases[0]).best
const onlyB = () => {
  const w = seed()
  w.facilities = w.facilities.filter((f) => f.id === 'B')
  return w
}

test('Research §7 · ten original decisions against the actual routing and matching engine', () => {
  assert.equal(choose(seed()), 'B', 'normal')
  assert.equal(choose(seed('ready')), 'A', 'nearest ready')
  const wet = seed()
  flood(wet, wet.cases[0])
  assert.equal(choose(wet), 'C', 'flood')
  const b = onlyB()
  b.now = at(3)
  assert.equal(choose(b), 'B', 'exact latest arrival is covered')
  b.now = at(4)
  assert.equal(choose(b), null, 'one minute late')
  const busy = seed()
  busy.claims = [claim]
  assert.equal(choose(busy), 'C', 'other inbound ambulance')
  const unverifiable = seed()
  unverifiable.facilities[1].observations[0].freshUntil = START
  unverifiable.facilities[2].observations[0].availableThrough = null
  assert.equal(choose(unverifiable), null, 'no verification')
  assert.equal(choose(seed('blocked')), null, 'no safe route')
  flood(b, b.cases[0])
  approve(b.cases[0])
  b.cases[0].alerts[0].until = at(23)
  assert.equal(choose(b), 'B', 'reconfirmed B only')
  const slow = seed()
  slow.facilities[1].observations[1].preparedAt = at(22)
  assert.equal(choose(slow), 'C', 'slow preparation')
})

test('Coverage differs from receipt, fresh evidence and timeout', () => {
  const w = seed(),
    c = w.cases[0]
  approve(c)
  const alert = c.alerts[0]
  const state = () => decide(w, c).window
  assert.equal(state().margin, 3)
  const aSlot = w.facilities[0].observations[0]
  aSlot.count = 1
  assert.equal(decide(w, c).best, 'B', 'faster A does not displace accepted B')
  assert.equal(decide(w, c).backup, 'A')
  aSlot.count = 0
  w.now = at(3)
  assert.equal(state().status, 'confirmed', 'expired reply clock no longer relevant')
  assert.equal(state().margin, 0)
  flood(w, c)
  assert.equal(state().margin, -5)
  assert.equal(state().status, 'reconfirm')
  assert.equal(decide(w, c).backup, 'C')
  alert.until = at(23)
  assert.equal(state().status, 'confirmed')
  assert.equal(state().margin, 2)
  w.facilities[1].observations[1].freshUntil = w.now
  assert.equal(state().status, 'reconfirm', 'expired evidence must be refreshed')
  w.now = at(24)
  assert.equal(state().status, 'expired')
  alert.status = 'withdrawn'
  assert.equal(state().status, 'withdrawn')
  alert.status = 'received'
  assert.equal(state().status, 'unverified')
  assert.equal(state().margin, null)
})

test('Only fresh, supported resources with capacity qualify. Tie order ignores input order', () => {
  const w = seed(),
    c = w.cases[0]
  c.needs = ['team', 'wideBore', 'slot']
  assert.equal(choose(w), 'C')
  w.facilities[2].observations.find((o) => o.resource === 'wideBore')!.count = 0
  assert.equal(choose(w), null)
  c.needs = ['slot', 'team']
  w.facilities[1].observations[0].preparedAt = at(17)
  w.facilities.reverse()
  const snap = structuredClone(w)
  assert.equal(choose(w), 'B')
  assert.deepEqual(w, snap, 'no mutation')
  const m = seed('missing')
  assert.ok(decide(m, m.cases[0]).options.every((o) => o.status === 'unverified'))
  assert.deepEqual(seed(), seed())
})

test('Claims deduplicate by case and apply exactly once per resource', () => {
  const w = seed('race'),
    slot = w.facilities[1].observations[0]
  w.claims = [claim, { ...claim }]
  assert.equal(effective(w, w.cases[0], 'B', slot), 0)
  assert.equal(effective(w, w.cases[1], 'B', slot), 1)
  slot.count = 2
  assert.equal(effective(w, w.cases[0], 'B', slot), 1)
  slot.basis = 'net'
  slot.count = 1
  assert.equal(effective(w, w.cases[0], 'B', slot), 1)
  assert.equal(effective(w, w.cases[1], 'B', slot), 2)
  slot.basis = 'gross'
  w.now = at(17)
  assert.equal(effective(w, w.cases[0], 'B', slot), 1)
})

test('Directed graph, top two paths, traffic, physical closure and transfer origin', () => {
  const w = seed()
  assert.deepEqual(
    ['A', 'B', 'C'].map((id) => {
      const r = routes(w, 'K', id)[0]
      return [r.low, r.high]
    }),
    [
      [5, 7],
      [10, 13],
      [14, 17],
    ],
  )
  assert.deepEqual(
    routes(w, 'K', 'B').map((r) => r.path),
    [
      ['K', 'J', 'B'],
      ['K', 'J', 'L', 'B'],
    ],
  )
  assert.deepEqual(routes(w, 'B', 'K'), [])
  w.roads.peak = true
  assert.ok(routes(w, 'K', 'B')[0].high > 13)
  w.roads.peak = false
  w.roads.multipliers.flood = 3
  assert.ok(!routes(w, 'J', 'B')[0].edges.includes('flood'))
  w.roads.multipliers = {}
  flood(w, w.cases[0])
  assert.ok(routes(w, 'J', 'B').every((r) => !r.edges.includes('flood')))
  assert.deepEqual(routes(w, 'J', 'B').map((r) => [r.low, r.high])[0], [14, 17])
  assert.deepEqual(routes(w, 'J', 'C').map((r) => [r.low, r.high])[0], [11, 14])
  assert.deepEqual(routes(w, 'B', 'C')[0].path, ['B', 'C'])
  assert.equal(routes(w, 'B', 'B')[0].high, 0)
  const blocked = seed('blocked')
  assert.equal(decide(blocked, blocked.cases[0]).window.status, 'no_route')
})

test('Expired case commitment remains visible while a refreshed desk opens a new proposal', () => {
  const w = seed(),
    c = w.cases[0]
  approve(c)
  w.now = at(17)
  c.alerts[0].status = 'expired'
  for (const o of w.facilities[1].observations) o.availableThrough = at(35)
  const d = decide(w, c)
  assert.equal(d.window.status, 'expired')
  assert.equal(d.window.deadline, at(16))
  assert.equal(d.options.find((o) => o.id === 'B')!.status, 'qualified')
  assert.equal(d.best, 'B')
})
