import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../src/store.ts'
import { handle } from '../src/api.ts'
import { START, MIN } from '../src/domain.ts'

function client(t: import('node:test').TestContext) {
  const store = new Store(':memory:')
  t.after(() => store.close())
  let seq = 0
  const perform = async (url: string, options: RequestInit = {}, status = 200) => {
    const res = await handle(new Request('http://localhost:3000/api' + url, options), store)
    const result = await res.json()
    assert.equal(res.status, status, JSON.stringify(result).slice(0, 200))
    assert.match(res.headers.get('Cache-Control')!, /no-store/)
    return result
  }
  const get = (query: string, status = 200) => perform('?' + query, {}, status)
  const post = (role: string, type: string, version: number, extra: object = {}, status = 200) =>
    perform(
      '',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key: 'k' + ++seq, caseId: 'aw01', role, type, version, ...extra }),
      },
      status,
    )
  return { get, post, perform }
}

test('API rejects forbidden actors, arbitrary notes, malformed data and cross-site writes', async (t) => {
  const { perform, get, post } = client(t)
  await get('role=family', 400)
  await get('role=desk', 400)
  await get('role=crew&caseId=aw72', 404)
  await get('role=driver&role=dispatch', 400)
  await get('role=__proto__', 400)
  await post('driver', 'approve', 1, { facility: 'B' }, 403)
  await post('desk', 'accept', 1, { facility: 'B' }, 400)
  await post('dispatch', 'needs', 1, { needs: ['icu', 'icu'] }, 400)
  await post('dispatch', 'needs', 1, { needs: ['unknown'] }, 400)
  await post('crew', 'needs', 1, { needs: ['slot'], notes: 'NAME-CANARY-123' }, 400)
  await post('simulation', 'road', 1, { edge: 'flood', closed: 'true' }, 400)
  await post('simulation', 'road', 1, { edge: 'flood', multiplier: 0 }, 400)
  await post('simulation', 'reset', 0, { scenario: 'oops' }, 400)
  await post('simulation', 'advance', 1, { minutes: -1 }, 400)
  await post('desk', 'readiness', 1, { resource: 'slot', facility: 'B', count: -1 }, 400)
  await perform('', { method: 'POST', headers: { origin: 'http://other.example' } }, 403)
  await perform('', { method: 'POST', body: '{}' }, 415)
  await perform('', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' }, 400)
  await perform(
    '',
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: ' '.repeat(16385) },
    413,
  )
  const state = await get('role=dispatch')
  assert.equal(state.version, 1)
  assert.ok(!JSON.stringify(state).includes('CANARY'))
})

test('Desk, dispatcher, crew, driver and family see different views of a persisted acceptance', async (t) => {
  const { get, post } = client(t)
  const state = await get('role=dispatch')
  assert.equal(state.decision.best, 'B')
  const proposal = { key: 'approve-b', epoch: state.epoch, facility: 'B' }
  const result = await post('dispatch', 'approve', 1, proposal)
  assert.deepEqual(await post('dispatch', 'approve', 1, proposal), result)
  await post('dispatch', 'approve', 1, { ...proposal, facility: 'C' }, 409)
  const card = await get('role=desk&facility=B')
  assert.equal(card.alert.status, 'sent')
  assert.deepEqual(card.needs, ['slot', 'team'])
  assert.deepEqual(card.eta, [START + 10 * MIN, START + 13 * MIN])
  assert.deepEqual(
    card.facilities.map((f: { id: string }) => f.id),
    ['B'],
  )
  for (const key of ['position', 'route', 'history', 'claims', 'roads', 'decision', 'caseIds'])
    assert.ok(!(key in card))
  const other = await get('role=desk&facility=C')
  assert.equal(other.alert, null)
  assert.ok(!('needs' in other))
  const reply = { facility: 'B', alertId: card.alert.id }
  await post('desk', 'ack', card.version, reply)
  assert.notEqual((await get('role=dispatch')).decision.window.status, 'confirmed')
  await post('desk', 'accept', card.version, { ...reply, until: START + 16 * MIN }, 409)
  await post('desk', 'accept', 3, { ...reply, until: START + 16 * MIN })
  const dispatch = await get('role=dispatch')
  assert.equal(dispatch.decision.window.margin, 3)
  assert.equal(dispatch.claims.length, 2)
  const driver = await get('role=driver')
  assert.equal(driver.destination, 'B')
  assert.deepEqual(driver.route.path, ['K', 'J', 'B'])
  for (const key of ['needs', 'decision', 'alert', 'history', 'claims', 'facilities'])
    assert.ok(!(key in driver))
  const crew = await get('role=crew')
  assert.deepEqual(crew.needs, ['slot', 'team'])
  assert.ok(!('history' in crew))
  const { token } = await post('dispatch', 'share', 4, { minutes: 2 })
  const family = await get('token=' + token)
  assert.deepEqual(family, { destination: 'B', eta: card.eta, status: 'enroute', updatedAt: START })
  await get('token=' + token + '&role=dispatch', 400)
  await post('simulation', 'advance', 5, { minutes: 2 })
  await get('token=' + token, 404)
  const newShare = await post('dispatch', 'share', 6)
  await get('token=' + newShare.token)
  await post('dispatch', 'revoke', 7)
  await get('token=' + newShare.token, 404)
  assert.ok(!JSON.stringify(await get('role=dispatch')).includes(newShare.token))
})

test('HTTP boundary supports case creation, feed updates, global resets and stale generation rejection', async (t) => {
  const { get, post } = client(t)
  const before = await get('role=dispatch')
  const newCase = await post('dispatch', 'create', 0, { caseId: 'aw09', needs: ['icu', 'ventilator'] })
  assert.equal(newCase.version, 1)
  assert.deepEqual((await get('role=crew&caseId=aw09')).needs, ['icu', 'ventilator'])
  await post('desk', 'readiness', 1, { facility: 'A', resource: 'slot', count: 1 })
  assert.equal((await get('role=dispatch')).decision.best, 'A')
  await post('simulation', 'reset', 0, { scenario: 'missing' })
  await get('role=dispatch&caseId=aw09', 404)
  assert.equal((await get('role=dispatch')).decision.best, null)
  await post('crew', 'position', 1, { position: 'J', epoch: before.epoch }, 409)
})

test('One family link tracks approval, coverage breach, desk rejection, approved diversion and handoff', async (t) => {
  const { get, post } = client(t)
  const { token } = await post('dispatch', 'share', 1)
  const link = 'token=' + token
  assert.equal((await get(link)).destination, null)
  await post('dispatch', 'approve', 2, { facility: 'B' })
  const b = { facility: 'B', alertId: (await get('role=desk&facility=B')).alert.id }
  await post('desk', 'accept', 3, { ...b, until: START + 16 * MIN })
  assert.equal((await get('role=dispatch')).decision.window.margin, 3)
  await post('simulation', 'flood', 4)
  assert.equal((await get('role=dispatch')).decision.window.margin, -5)
  assert.deepEqual(await get(link), {
    destination: 'B',
    status: 'under_review',
    eta: [START + 18 * MIN, START + 21 * MIN],
    updatedAt: START + 4 * MIN,
  })
  await post('desk', 'decline', 5, b)
  assert.equal((await get(link)).eta, null)
  await post('dispatch', 'approve', 6, { facility: 'C' })
  await post('desk', 'accept', 7, { ...b, until: START + 25 * MIN }, 409)
  assert.equal((await get('role=desk&facility=B')).needs, undefined)
  const c = { facility: 'C', alertId: (await get('role=desk&facility=C')).alert.id }
  await post('desk', 'accept', 7, { ...c, until: START + 25 * MIN })
  assert.equal((await get('role=dispatch')).decision.window.margin, 7)
  assert.deepEqual(await get(link), {
    destination: 'C',
    status: 'enroute',
    eta: [START + 15 * MIN, START + 18 * MIN],
    updatedAt: START + 4 * MIN,
  })
  await post('simulation', 'travel', 8)
  assert.equal((await get('role=driver')).position, 'C')
  await post('driver', 'arrive', 9)
  await post('crew', 'handoff', 10)
  assert.equal((await get(link)).status, 'handoff')
})

test('Desk can report door refusal after a response timeout without seeing stale needs', async (t) => {
  const { get, post } = client(t)
  await post('dispatch', 'approve', 1, { facility: 'B' })
  await post('simulation', 'advance', 2, { minutes: 2 })
  await post('driver', 'arrive', 3)
  const desk = await get('role=desk&facility=B')
  assert.equal(desk.journey, 'arrived')
  assert.equal(desk.needs, undefined)
  await post('desk', 'refuse', 4, { facility: 'B', alertId: desk.alert.id })
  assert.equal((await get('role=dispatch')).journey, 'open')
})
