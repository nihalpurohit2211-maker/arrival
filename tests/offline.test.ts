import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Command } from '../src/domain.ts'
import type { View } from '../src/view.ts'
import { cacheView, discardHead, enqueue, pendingCount, readCache, replay } from '../src/offline.ts'

const reload = (): Promise<typeof import('../src/offline.ts')> =>
  import('../src/offline.ts?reload=' + crypto.randomUUID())
const position: Command = {
  caseId: 'aw01',
  role: 'driver',
  key: 'point',
  type: 'position',
  version: 2,
  position: 'J',
  epoch: 'run-1',
}
const parse = (init?: RequestInit): Command => JSON.parse(String(init?.body))

test('cache survives module reload, separates roles, strips sensitive data and ignores stale reads', async () => {
  const v: View = {
    role: 'driver',
    caseId: 'aw01',
    version: 2,
    epoch: 'run-1',
    now: 100,
    updatedAt: 90,
    journey: 'enroute',
    destination: 'B',
    needs: ['slot'],
    history: [],
    claims: [],
    route: {
      path: ['K', 'J', 'B'],
      edges: ['kj', 'flood'],
      low: 10,
      high: 13,
      observedAt: 90,
      version: 1,
      source: 'simulated',
    },
  }
  await cacheView(v, 'driver', 'aw01')
  await cacheView({ ...v, version: 1, destination: 'A' }, 'driver', 'aw01')
  await assert.rejects(cacheView(v, 'crew', 'aw01'), /SCOPE_MISMATCH/)
  const afterRefresh = await reload()
  const cached = await afterRefresh.readCache('driver', 'aw01')
  assert.ok(cached && cached.syncedAt > 0)
  assert.equal(cached.view.destination, 'B')
  assert.deepEqual(cached.view.route, v.route)
  for (const key of ['needs', 'history', 'claims']) assert.equal(key in cached.view, false)
  assert.equal(await readCache('crew', 'aw01'), null)
})

test('lost reply after server commit, reload, ordered retry and concurrent drains apply two updates exactly once', async () => {
  await Promise.all([enqueue(position), enqueue(position)])
  await enqueue({ ...position, key: 'double-tap' })
  await enqueue({ ...position, type: 'arrive', key: 'door', position: undefined })
  await assert.rejects(enqueue({ ...position, key: 'after-arrival' }), /ARRIVAL_PENDING/)
  assert.equal(await pendingCount('driver', 'aw01'), 2)
  const attempts: string[] = []
  const receipts = new Map<string, number>()
  let version = 2
  const send: typeof fetch = async (_, init) => {
    const cmd = parse(init)
    attempts.push(cmd.key)
    if (!receipts.has(cmd.key)) {
      if (cmd.version !== version) return Response.json({ error: 'VERSION_CONFLICT' }, { status: 409 })
      receipts.set(cmd.key, ++version)
    }
    if (attempts.length === 1) throw Error('lost ack')
    return Response.json({ caseId: cmd.caseId, version: receipts.get(cmd.key) })
  }
  assert.deepEqual(await replay('driver', 'aw01', send), { pending: 2, error: 'NETWORK_UNAVAILABLE' })
  const afterRefresh = await reload()
  const reports = await Promise.all([1, 2].map(() => afterRefresh.replay('driver', 'aw01', send)))
  assert.deepEqual(reports, [{ pending: 0 }, { pending: 0 }])
  assert.deepEqual(attempts, ['point', 'point', 'door'])
  assert.equal(version, 4)
  assert.equal(await pendingCount('driver', 'aw01'), 0)
})

test('version conflict, bad acknowledgements and reset mismatch retain the entire pending chain', async () => {
  const cmd: Command = { ...position, role: 'crew', caseId: 'aw02' }
  await enqueue(cmd)
  await enqueue({ ...cmd, position: 'L', key: 'second' })
  const seen: string[] = []
  for (const [response, error] of [
    [Response.json({ error: 'VERSION_CONFLICT' }, { status: 409 }), 'VERSION_CONFLICT'],
    [Response.json({ error: 'EPOCH_CONFLICT' }, { status: 409 }), 'EPOCH_CONFLICT'],
    [Response.json({ caseId: 'wrong-case', version: 3 }), 'INVALID_ACK'],
    [Response.json({ caseId: 'aw02', version: 2 }), 'INVALID_ACK'],
    [new Response('failure', { status: 503 }), 'HTTP_503'],
  ] as const) {
    const report = await replay('crew', 'aw02', async (_, init) => {
      seen.push(parse(init).key)
      return response
    })
    assert.deepEqual(report, { pending: 2, error })
  }
  assert.deepEqual(seen, Array(5).fill('point'))
  await assert.rejects(enqueue({ ...cmd, key: 'new', epoch: 'run-2' }), /PREVIOUS_SIMULATION/)
  await assert.rejects(enqueue({ ...cmd, position: 'K' }), /KEY_CONFLICT/)
  assert.equal(await (await reload()).pendingCount('crew', 'aw02'), 2)
})

test('no offline acceptance, approval, handoff or unscoped actions', async () => {
  for (const bad of [
    { type: 'accept', role: 'desk' },
    { type: 'accept' },
    { type: 'approve' },
    { type: 'handoff' },
    { role: 'simulation' },
    { epoch: undefined },
  ] as const)
    await assert.rejects(enqueue({ ...position, ...bad }), /INVALID_OFFLINE_ACTION/)
  assert.equal(await pendingCount('driver', 'aw01'), 0)
})

test('discardHead removes only the oldest queued item and returns false when empty', async () => {
  const cmd: Command = { ...position, role: 'driver', caseId: 'aw03', key: 'first' }
  assert.equal(await discardHead('driver', 'aw03'), false)
  await enqueue(cmd)
  await enqueue({ ...cmd, key: 'second', position: 'L' })
  assert.equal(await pendingCount('driver', 'aw03'), 2)
  assert.equal(await discardHead('driver', 'aw03'), true)
  assert.equal(await pendingCount('driver', 'aw03'), 1)
  const sent: string[] = []
  const res = await replay('driver', 'aw03', async (_, init) => {
    const body = parse(init)
    sent.push(body.key)
    return Response.json({ caseId: body.caseId, version: body.version + 1 })
  })
  assert.deepEqual(res, { pending: 0 })
  assert.deepEqual(sent, ['second'])
  assert.equal(await discardHead('driver', 'aw03'), false)
})

test('real SQLite and handler replay the same receipt after a lost HTTP reply and reject an old run', async () => {
  const { Store } = await import('../src/store.ts')
  const { handle } = await import('../src/api.ts')
  const db = new Store(':memory:')
  try {
    const world = db.read()
    const caseId = 'aw01'
    const send: typeof fetch = (url, init) => handle(new Request('http://localhost' + url, init), db)
    const payload = {
      ...position,
      version: world.cases[0].version,
      epoch: world.epoch,
      key: 'real-point',
    }
    await enqueue(payload)
    await enqueue({ ...payload, key: 'real-next', position: 'L' })
    const dropped = await replay('driver', caseId, async (url, init) => {
      await send(url, init)
      throw Error('connection interrupted')
    })
    assert.equal(dropped.pending, 2)
    assert.equal(db.read().cases[0].position, 'J')
    assert.deepEqual(await (await reload()).replay('driver', caseId, send), { pending: 0 })
    assert.equal(db.read().cases[0].position, 'L')
    assert.equal(db.read().cases[0].version, payload.version + 2)
    assert.equal(db.history(caseId).filter((event) => event.type === 'position').length, 2)
    db.execute({ caseId, key: 'new-run', role: 'simulation', type: 'reset', version: 0 })
    await enqueue({ ...payload, key: 'old-run-point' })
    assert.deepEqual(await replay('driver', caseId, send), { pending: 1, error: 'EPOCH_CONFLICT' })
    assert.equal(db.read().cases[0].position, 'K')
  } finally {
    db.close()
  }
})
