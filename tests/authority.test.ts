import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MIN, PRESETS, START } from '../src/domain.ts'
import { decide } from '../src/engine.ts'
import { seed } from '../src/seed.ts'
import { Store } from '../src/store.ts'
import { handle } from '../src/api.ts'

const at = (minute: number) => START + minute * MIN

function withStore(fn: (store: Store) => Promise<void> | void) {
  const dir = mkdtempSync(join(tmpdir(), 'arrival-auth-'))
  const store = new Store(join(dir, 'test.sqlite'))
  return Promise.resolve()
    .then(() => fn(store))
    .finally(() => {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    })
}

async function post(store: Store, body: Record<string, unknown>, expected = 200) {
  const res = await handle(
    new Request('http://127.0.0.1:3000/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    store,
  )
  const data = await res.json()
  assert.equal(res.status, expected, JSON.stringify(data))
  return data
}

async function get(store: Store, query: string) {
  const res = await handle(new Request('http://127.0.0.1:3000/api?' + query), store)
  assert.equal(res.status, 200)
  return res.json()
}

test('Window coverage boundaries: -1 BREACH, 0..2 TIGHT, 3 COVERED, plus suggestedThrough', () => {
  const w = seed('normal')
  const c = w.cases[0]
  c.destination = 'B'
  c.journey = 'enroute'
  // B latest ETA at t=0 is 17:13 (at(13)).
  const checkMargin = (deadlineMin: number, expectedCoverage: string, expectedStatus: string) => {
    c.alerts = [
      {
        id: 'a1',
        facility: 'B',
        status: 'accepted',
        sourceTier: 'desk',
        sentAt: START,
        replyBy: at(2),
        until: at(deadlineMin),
      },
    ]
    const d = decide(w, c)
    assert.equal(d.window.margin, deadlineMin - 13)
    assert.equal(d.window.coverage, expectedCoverage)
    assert.equal(d.window.status, expectedStatus)
    return d
  }

  const breach = checkMargin(12, 'BREACH', 'reconfirm') // margin -1
  assert.equal(breach.window.minExtensionMin, 1)
  assert.equal(breach.window.suggestedThrough, at(15))

  checkMargin(13, 'TIGHT', 'confirmed') // margin 0
  checkMargin(14, 'TIGHT', 'confirmed') // margin 1
  checkMargin(15, 'TIGHT', 'confirmed') // margin 2
  checkMargin(16, 'COVERED', 'confirmed') // margin 3
})

test('Canonical flood suggestedThrough: 17:21 vs 17:16 -> 5m minimum, 17:23 suggested', () => {
  const w = seed('normal')
  const c = w.cases[0]
  c.destination = 'B'
  c.journey = 'enroute'
  c.alerts = [
    {
      id: 'a1',
      facility: 'B',
      status: 'accepted',
      sourceTier: 'desk',
      sentAt: START,
      replyBy: at(2),
      until: at(16),
    },
  ]
  w.now = at(4)
  w.roads.closed = ['flood']
  c.position = 'J'
  c.positionAt = w.now
  const d = decide(w, c)
  assert.equal(d.window.margin, -5)
  assert.equal(d.window.coverage, 'BREACH')
  assert.equal(d.window.minExtensionMin, 5)
  assert.equal(d.window.suggestedThrough, at(23))
})

test('Differentiated emergency presets select different winners including Facility D', () => {
  const w = seed('specialty')
  const c = w.cases[0]

  c.needs = [...PRESETS.cardiac.needs]
  assert.equal(decide(w, c).best, 'B')

  c.needs = [...PRESETS.stroke.needs]
  const strokeDecision = decide(w, c)
  assert.equal(strokeDecision.best, 'D')

  c.needs = [...PRESETS.special.needs]
  assert.equal(decide(w, c).best, 'C')
})

test('Phone-verified tier creates active claims with sourceTier phone and never displays as desk', async () => {
  await withStore(async (store) => {
    const start = await get(store, 'role=dispatch')
    await post(store, {
      role: 'dispatch',
      type: 'phoneConfirm',
      caseId: 'aw01',
      version: start.version,
      epoch: start.epoch,
      key: 'phone-b-1',
      facility: 'B',
      until: at(16),
      contactRole: 'EMO Duty Officer',
    })
    const view = await get(store, 'role=dispatch')
    assert.equal(view.decision.window.coverage, 'COVERED')
    assert.equal(view.decision.window.sourceTier, 'phone')
    assert.equal(view.alert.sourceTier, 'phone')
    assert.equal(view.alert.attestation.contactRole, 'EMO Duty Officer')
    assert.equal(view.claims.length, 2)
  })
})

test('Care-first handoff exception records handoff without desk acceptance and flags dispatch review', async () => {
  await withStore(async (store) => {
    const start = await get(store, 'role=dispatch')
    await post(store, {
      role: 'dispatch',
      type: 'approve',
      caseId: 'aw01',
      version: start.version,
      epoch: start.epoch,
      key: 'approve-b-cf',
      facility: 'B',
    })
    // Crew arrives without desk acceptance
    const crew1 = await get(store, 'role=crew')
    await post(store, {
      role: 'crew',
      type: 'arrive',
      caseId: 'aw01',
      version: crew1.version,
      epoch: crew1.epoch,
      key: 'arrive-cf',
    })
    const crew2 = await get(store, 'role=crew')
    await post(store, {
      role: 'crew',
      type: 'handoff',
      caseId: 'aw01',
      version: crew2.version,
      epoch: crew2.epoch,
      key: 'handoff-cf',
      reason: 'no_desk_acceptance',
    })
    const dispatch = await get(store, 'role=dispatch')
    assert.equal(dispatch.journey, 'handoff')
    assert.equal(dispatch.handoffException.reason, 'no_desk_acceptance')
    assert.equal(dispatch.handoffException.reviewRequired, true)
    // Acceptance was never fabricated
    assert.notEqual(dispatch.alert.status, 'accepted')
    assert.notEqual(dispatch.alert.status, 'completed')
    assert.ok(dispatch.history.some((h: { type: string }) => h.type === 'exception'))
  })
})

test('Lab manual jump is restricted to simulation role and audited', async () => {
  await withStore(async (store) => {
    const sim = await get(store, 'role=simulation')
    await post(
      store,
      {
        role: 'dispatch',
        type: 'jump',
        caseId: 'aw01',
        version: sim.version,
        epoch: sim.epoch,
        key: 'jump-forbidden',
        position: 'J',
      },
      403,
    )
    await post(store, {
      role: 'simulation',
      type: 'jump',
      caseId: 'aw01',
      version: sim.version,
      epoch: sim.epoch,
      key: 'jump-ok',
      position: 'J',
    })
    const dispatch = await get(store, 'role=dispatch')
    assert.equal(dispatch.position, 'J')
    assert.ok(dispatch.history.some((h: { type: string }) => h.type === 'jump'))
  })
})
