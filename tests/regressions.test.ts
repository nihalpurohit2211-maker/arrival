import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MIN, START } from '../src/domain.ts'
import { Store } from '../src/store.ts'
import { handle } from '../src/api.ts'

const at = (minute: number) => START + minute * MIN

async function req(store: Store, path: string, body?: Record<string, unknown>) {
  const r = await handle(
    new Request(
      'http://127.0.0.1:3000' + path,
      body
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : undefined,
    ),
    store,
  )
  return { status: r.status, data: await r.json() }
}

test('Regression: accept after arrive is blocked; phantom D blocked in position/jump; jump blocked when arrived', async () => {
  const store = new Store(':memory:')
  try {
    const start = (await req(store, '/api?role=dispatch')).data
    assert.equal(start.hasFacilityD, false)

    // Phantom D rejected in normal scenario
    const posJ = await req(store, '/api', {
      role: 'crew',
      type: 'position',
      caseId: 'aw01',
      version: start.version,
      epoch: start.epoch,
      key: 'pos-j',
      position: 'J',
    })
    assert.equal(posJ.status, 200)
    const posD = await req(store, '/api', {
      role: 'crew',
      type: 'position',
      caseId: 'aw01',
      version: posJ.data.version,
      epoch: start.epoch,
      key: 'pos-d',
      position: 'D',
    })
    assert.equal(posD.status, 409)
    const jumpD = await req(store, '/api', {
      role: 'simulation',
      type: 'jump',
      caseId: 'aw01',
      version: posJ.data.version,
      epoch: start.epoch,
      key: 'jump-d',
      position: 'D',
    })
    assert.equal(jumpD.status, 409)

    // Approve B, then arrive, then verify post-arrival accept & jump are rejected
    const appB = await req(store, '/api', {
      role: 'dispatch',
      type: 'approve',
      caseId: 'aw01',
      version: posJ.data.version,
      epoch: start.epoch,
      key: 'app-b',
      facility: 'B',
    })
    assert.equal(appB.status, 200)
    const deskB = (await req(store, '/api?role=desk&facility=B')).data
    const arr = await req(store, '/api', {
      role: 'driver',
      type: 'arrive',
      caseId: 'aw01',
      version: appB.data.version,
      epoch: start.epoch,
      key: 'arr-b',
    })
    assert.equal(arr.status, 200)
    const lateAcc = await req(store, '/api', {
      role: 'desk',
      type: 'accept',
      caseId: 'aw01',
      version: arr.data.version,
      epoch: start.epoch,
      key: 'late-acc',
      facility: 'B',
      alertId: deskB.alert.id,
      until: at(16),
    })
    assert.equal(lateAcc.status, 409)
    assert.equal(lateAcc.data.error, 'ALREADY_ARRIVED')

    const jumpAfter = await req(store, '/api', {
      role: 'simulation',
      type: 'jump',
      caseId: 'aw01',
      version: arr.data.version,
      epoch: start.epoch,
      key: 'jump-after',
      position: 'J',
    })
    assert.equal(jumpAfter.status, 409)
    assert.equal(jumpAfter.data.error, 'ALREADY_ARRIVED')

    // Care-first exception handoff closes Desk view immediately
    const ho = await req(store, '/api', {
      role: 'crew',
      type: 'handoff',
      caseId: 'aw01',
      version: arr.data.version,
      epoch: start.epoch,
      key: 'ho-exc',
      reason: 'no_desk_acceptance',
    })
    assert.equal(ho.status, 200)
    const deskAfter = (await req(store, '/api?role=desk&facility=B')).data
    assert.equal(deskAfter.journey, 'handoff')
    assert.equal(deskAfter.destination, null)

    const dispAfter = (await req(store, '/api?role=dispatch')).data
    assert.equal(dispAfter.decision.window.suggestedThrough, null)
  } finally {
    store.close()
  }
})

test('Regression: activeLinkCount tracks shares safely, flood double-call rejected, crew sees alert milestone', async () => {
  const store = new Store(':memory:')
  try {
    const start = (await req(store, '/api?role=dispatch')).data
    assert.equal(start.activeLinkCount, 0)

    const s1 = await req(store, '/api', {
      role: 'dispatch',
      type: 'share',
      caseId: 'aw01',
      version: start.version,
      epoch: start.epoch,
      key: 'sh1',
      minutes: 60,
    })
    const s2 = await req(store, '/api', {
      role: 'dispatch',
      type: 'share',
      caseId: 'aw01',
      version: s1.data.version,
      epoch: start.epoch,
      key: 'sh2',
      minutes: 60,
    })
    const d1 = (await req(store, '/api?role=dispatch')).data
    assert.equal(d1.activeLinkCount, 2)
    assert.equal(
      d1.history.some((h: { reason: string }) => h.reason.includes(s1.data.token)),
      false,
    )

    // Approve B and confirm crew receives alert milestone status
    const appB = await req(store, '/api', {
      role: 'dispatch',
      type: 'approve',
      caseId: 'aw01',
      version: s2.data.version,
      epoch: start.epoch,
      key: 'app-b2',
      facility: 'B',
    })
    const crew = (await req(store, '/api?role=crew')).data
    assert.equal(crew.alert?.status, 'sent')
    assert.equal(crew.alert?.facility, 'B')

    // Double flood rejected
    const f1 = await req(store, '/api', {
      role: 'simulation',
      type: 'flood',
      caseId: 'aw01',
      version: appB.data.version,
      epoch: start.epoch,
      key: 'fl1',
    })
    assert.equal(f1.status, 200)
    const f2 = await req(store, '/api', {
      role: 'simulation',
      type: 'flood',
      caseId: 'aw01',
      version: f1.data.version,
      epoch: start.epoch,
      key: 'fl2',
    })
    assert.equal(f2.status, 409)
  } finally {
    store.close()
  }
})

test('Regression: needs rejected after arrive with ALREADY_ARRIVED; familyView returns under_review when arrived with stopped alert', async () => {
  const store = new Store(':memory:')
  try {
    const start = (await req(store, '/api?role=dispatch')).data
    const share = await req(store, '/api', {
      role: 'dispatch',
      type: 'share',
      caseId: 'aw01',
      version: start.version,
      epoch: start.epoch,
      key: 'fam-share',
      minutes: 60,
    })
    const appB = await req(store, '/api', {
      role: 'dispatch',
      type: 'approve',
      caseId: 'aw01',
      version: share.data.version,
      epoch: start.epoch,
      key: 'fam-app-b',
      facility: 'B',
    })
    const arr = await req(store, '/api', {
      role: 'driver',
      type: 'arrive',
      caseId: 'aw01',
      version: appB.data.version,
      epoch: start.epoch,
      key: 'fam-arr',
    })
    assert.equal(arr.status, 200)

    const needsAfter = await req(store, '/api', {
      role: 'crew',
      type: 'needs',
      caseId: 'aw01',
      version: arr.data.version,
      epoch: start.epoch,
      key: 'needs-after-arr',
      needs: ['slot', 'team', 'wideBore'],
    })
    assert.equal(needsAfter.status, 409)
    assert.equal(needsAfter.data.error, 'ALREADY_ARRIVED')

    const adv = await req(store, '/api', {
      role: 'simulation',
      type: 'advance',
      caseId: 'aw01',
      version: arr.data.version,
      epoch: start.epoch,
      key: 'fam-timeout',
      minutes: 2,
    })
    assert.equal(adv.status, 200)
    const fam = (await req(store, '/api?token=' + encodeURIComponent(share.data.token))).data
    assert.equal(fam.status, 'under_review')
    assert.equal(fam.eta, null)
  } finally {
    store.close()
  }
})
