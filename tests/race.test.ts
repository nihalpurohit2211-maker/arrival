import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync } from 'node:fs'
import { Worker } from 'node:worker_threads'
import type { Command } from '../src/domain.ts'
import { START, MIN } from '../src/domain.ts'
import { Store } from '../src/store.ts'

test(
  '20 simultaneous two-connection races for the last slot and team at B',
  { timeout: 30000 },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), 'aw-race-'))
    const path = join(dir, 'race.sqlite')
    const store = new Store(path)
    const gate = new Int32Array(new SharedArrayBuffer(4))
    const pair = [0, 1].map(
      () =>
        new Worker(new URL('./race.worker.ts', import.meta.url), {
          workerData: { path, gate: gate.buffer },
        }),
    )
    try {
      for (let round = 0; round < 20; round++) {
        store.execute({
          key: 'reset-' + round,
          role: 'simulation',
          type: 'reset',
          caseId: 'aw01',
          version: 0,
          scenario: 'race',
        })
        for (const c of store.read().cases)
          store.execute({
            type: 'approve',
            facility: 'B',
            role: 'dispatch',
            caseId: c.id,
            version: c.version,
            key: 'approve-' + round + '-' + c.id,
          })
        const world = store.read()
        const requests: Command[] = world.cases.map((c) => ({
          key: 'accept-' + round + '-' + c.id,
          caseId: c.id,
          epoch: world.epoch,
          role: 'desk',
          type: 'accept',
          facility: 'B',
          alertId: c.alerts.at(-1)!.id,
          until: START + 16 * MIN,
          version: c.version,
        }))
        Atomics.store(gate, 0, 0)
        const ready = pair.map((w) => once(w, 'message'))
        pair.forEach((w, i) => w.postMessage(requests[i]))
        assert.deepEqual(await Promise.all(ready), [['ready'], ['ready']])
        const done = pair.map((w) => once(w, 'message'))
        Atomics.store(gate, 0, 1)
        Atomics.notify(gate, 0, 2)
        const replies = (await Promise.all(done)).map(([r]) => r)
        const winner = replies.findIndex((r) => !r.error)
        assert.equal(replies.filter((r) => !r.error).length, 1, JSON.stringify(replies))
        const loser = 1 - winner
        assert.match(replies[loser].error, /CAPACITY_OR_COVERAGE/)
        const final = store.read()
        const held = final.claims.filter((q) => q.status === 'active')
        assert.deepEqual(held.map((q) => q.resource).sort(), ['slot', 'team'])
        assert.ok(held.every((q) => q.caseId === requests[winner].caseId && q.facility === 'B'))
        assert.deepEqual(final.cases[loser], world.cases[loser], 'losing assignment is unchanged')
        assert.deepEqual(store.execute(requests[winner]), replies[winner])
        assert.deepEqual(store.read(), final, 'duplicate acceptance must be inert')
      }
    } finally {
      await Promise.all(pair.map((w) => w.terminate()))
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  },
)

test('durable receipt, private link, conflict and reset boundaries survive reopening', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aw-reopen-'))
  const file = join(dir, 'test.sqlite')
  let db = new Store(file)
  try {
    const initial = db.read()
    const cmd: Command = {
      caseId: 'aw01',
      role: 'dispatch',
      type: 'share',
      key: 'share-1',
      epoch: initial.epoch,
      version: 1,
    }
    const reply = db.execute(cmd)
    db.close()
    db = new Store(file)
    assert.deepEqual(db.execute(cmd), reply)
    assert.throws(() => db.execute({ ...cmd, minutes: 15 }), /KEY_CONFLICT/)
    assert.throws(() => db.execute({ ...cmd, key: 'share-2' }), /VERSION_CONFLICT/)
    assert.equal(
      db.snapshot(() => db.family(reply.token!).version),
      reply.version,
    )
    assert.equal(JSON.stringify(db.history('aw01')).includes(reply.token!), false)
    db.execute({ ...cmd, type: 'revoke', key: 'revoke-1', version: reply.version })
    assert.throws(() => db.family(reply.token!), /INVALID_LINK/)
    const reset: Command = {
      key: 'reset-1',
      role: 'simulation',
      caseId: 'aw01',
      version: 0,
      type: 'reset',
    }
    const resetReply = db.execute(reset)
    const fresh = db.read()
    assert.notEqual(fresh.epoch, initial.epoch)
    assert.deepEqual({ ...fresh, epoch: initial.epoch }, initial)
    assert.throws(() => db.execute(cmd), /EPOCH_CONFLICT/)
    assert.deepEqual(db.execute(reset), resetReply)
    assert.deepEqual(db.read(), fresh)
  } finally {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a failed final receipt insert rolls back claims, audit rows and case version atomically', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aw-abort-'))
  const file = join(dir, 'test.sqlite')
  const db = new Store(file)
  const probe = new DatabaseSync(file)
  try {
    const caseId = 'aw01'
    db.execute({ caseId, version: 1, key: 'pick', role: 'dispatch', type: 'approve', facility: 'B' })
    const before = db.read()
    const events = db.history(caseId)
    const c = before.cases[0]
    const accept: Command = {
      caseId,
      version: c.version,
      key: 'reserve',
      role: 'desk',
      type: 'accept',
      facility: 'B',
      alertId: c.alerts[0].id,
      until: START + 16 * MIN,
    }
    probe.exec(`CREATE TRIGGER fixture_fail BEFORE INSERT ON receipts
      WHEN NEW.key='reserve' BEGIN SELECT RAISE(ABORT,'fixture abort'); END`)
    assert.throws(() => db.execute(accept), /fixture abort/)
    assert.deepEqual(db.read(), before)
    assert.deepEqual(db.history(caseId), events)
    probe.exec('DROP TRIGGER fixture_fail')
    db.execute(accept)
    assert.equal(db.read().claims.filter((q) => q.status === 'active').length, 2)
  } finally {
    probe.close()
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
