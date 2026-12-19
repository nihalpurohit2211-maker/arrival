import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../src/store.ts'
import { decide } from '../src/engine.ts'
import { START, MIN } from '../src/domain.ts'
import type { Command } from '../src/domain.ts'
import { replay } from '../scripts/replay.ts'

test('Canonical live contract across all five roles with transfer, late reply and consumption', async () => {
  const r = await replay()
  assert.deepEqual(
    r.points.map((p) => p.margin),
    [3, -5, 7],
  )
  for (const e of ['reconfirm', 'release', 'diversion', 'handoff']) assert.ok(r.events.includes(e))
})

function fixture(t: import('node:test').TestContext) {
  const db = new Store(':memory:')
  t.after(() => db.close())
  let n = 0
  const read = () => db.read()
  const current = () => read().cases[0]
  const d = () => decide(read(), current())
  function act(role: Command['role'], type: Command['type'], fields: Partial<Command> = {}) {
    const c = current()
    return db.execute({ key: 'k' + ++n, role, type, caseId: c.id, version: c.version, ...fields })
  }
  function desk(type: Command['type'], minutes?: number) {
    const a = current().alerts.at(-1)!
    return act('desk', type, {
      facility: a.facility,
      alertId: a.id,
      ...(minutes ? { until: START + minutes * MIN } : {}),
    })
  }
  function accept() {
    act('dispatch', 'approve', { facility: 'B' })
    desk('accept', 16)
  }
  return {
    read,
    current,
    d,
    act,
    desk,
    accept,
    held: () => read().claims.filter((x) => x.status === 'active'),
  }
}
test('An extension keeps B and updates both holds without creating duplicates', (t) => {
  const { act, desk, accept, d, current, held } = fixture(t)
  accept()
  act('simulation', 'flood')
  assert.equal(d().window.margin, -5)
  assert.throws(() => desk('accept', 20), /COVERAGE/)
  assert.equal(held()[0].until, START + 16 * MIN)
  desk('accept', 25)
  assert.equal(d().window.margin, 4)
  assert.equal(current().destination, 'B')
  assert.equal(d().best, 'B')
  assert.equal(held().length, 2)
  assert.ok(held().every((q) => q.until === START + 25 * MIN))
  act('dispatch', 'cancel')
  assert.equal(held().length, 0)
  assert.throws(() => desk('accept', 28))
})
test('Reply timeout after receipt, arrival and refusal can still reopen the incident', (t) => {
  const { act, desk, current, held, d } = fixture(t)
  act('dispatch', 'approve', { facility: 'B' })
  desk('ack')
  assert.throws(() => desk('ack'))
  act('simulation', 'advance', { minutes: 2 })
  assert.equal(current().alerts[0].status, 'timeout')
  assert.throws(() => desk('accept', 16))
  assert.equal(held().length, 0)
  act('driver', 'arrive')
  desk('refuse')
  assert.equal(d().best, 'C')
})
test('At-door refusal retains identity and moves a second alert from the B entrance', (t) => {
  const { act, desk, accept, current, held, d, read } = fixture(t)
  accept()
  act('simulation', 'travel')
  act('simulation', 'travel')
  assert.equal(read().now, START + 13 * MIN)
  act('crew', 'arrive')
  desk('refuse')
  assert.equal(current().position, 'B')
  assert.equal(current().journey, 'open')
  assert.equal(held().length, 0)
  assert.deepEqual(d().options[0].route!.path, ['B', 'C'])
  act('dispatch', 'approve', { facility: 'C' })
  desk('accept', 25)
  assert.deepEqual(
    current().alerts.map((a) => a.status),
    ['refused', 'accepted'],
  )
  assert.equal(current().id, 'aw01')
  act('simulation', 'travel')
  act('crew', 'arrive')
  act('crew', 'handoff')
  assert.ok(
    read()
      .claims.filter((x) => x.facility === 'C')
      .every((x) => x.status === 'consumed'),
  )
  assert.equal(read().facilities[2].observations.find((o) => o.resource === 'slot')!.count, 0)
  assert.throws(() => act('crew', 'handoff'))
})
test('Capacity loss triggers review. Withdrawal releases all resources, movement continues', (t) => {
  const { act, desk, accept, current, held, d } = fixture(t)
  accept()
  act('desk', 'readiness', { facility: 'B', resource: 'team', count: 0 })
  assert.equal(d().window.status, 'reconfirm')
  assert.throws(() => desk('accept', 25))
  desk('withdraw')
  assert.equal(held().length, 0)
  assert.equal(d().window.status, 'withdrawn')
  assert.equal(d().backup, 'C')
  act('driver', 'position', { position: 'J' })
  assert.equal(current().destination, 'B')
  assert.equal(d().options[0].route!.low, 11)
})
test('Changed needs invalidate the previous acceptance. Incompatible equipment never qualifies', (t) => {
  const { act, desk, accept, current, held, d } = fixture(t)
  accept()
  const old = current().alerts[0]
  act('crew', 'needs', { needs: ['slot', 'team', 'wideBore'] })
  assert.equal(current().alerts[0].status, 'superseded')
  assert.equal(held().length, 0)
  assert.equal(d().best, 'C')
  assert.throws(() => desk('accept', 25))
  assert.throws(
    () => act('desk', 'accept', { alertId: old.id, facility: 'B', until: START + 25 * MIN }),
    /STALE/,
  )
  act('dispatch', 'approve', { facility: 'C' })
  desk('accept', 25)
  assert.equal(held().length, 3)
})
test('Expiry is inclusive at arrival and the next simulated minute expires the claim', (t) => {
  const { act, accept, held, d } = fixture(t)
  accept()
  act('simulation', 'advance', { minutes: 3 })
  assert.equal(d().window.margin, 0)
  assert.equal(d().window.status, 'confirmed')
  act('simulation', 'travel')
  act('simulation', 'travel')
  assert.equal(d().window.margin, 0)
  act('simulation', 'advance', { minutes: 1 })
  assert.equal(d().window.status, 'expired')
  assert.equal(held().length, 0)
})
test('Flood closure and alternate closure leave no path when all inbound edges close', (t) => {
  const { act, accept, current, d } = fixture(t)
  accept()
  act('simulation', 'flood')
  for (const edge of ['bypass', 'exit-c']) act('simulation', 'road', { edge, closed: true })
  assert.equal(d().window.status, 'no_route')
  assert.equal(current().destination, 'B')
  assert.throws(() => act('simulation', 'travel'))
  assert.throws(() => act('crew', 'position', { position: 'B' }))
})
test('No feeds require two independent desk updates. A known zero remains unavailable', (t) => {
  const { act, d } = fixture(t)
  act('simulation', 'reset', { scenario: 'missing' })
  assert.ok(d().options.every((o) => o.status === 'unverified'))
  act('desk', 'readiness', { facility: 'A', resource: 'slot', count: 1 })
  assert.equal(d().best, null)
  act('desk', 'readiness', { facility: 'A', resource: 'team', count: 1 })
  assert.equal(d().best, 'A')
  act('desk', 'readiness', { facility: 'A', resource: 'slot', count: 0 })
  assert.equal(d().best, null)
})
