import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { Store } from '../src/store.ts'
import { handle } from '../src/api.ts'
import { MIN, START } from '../src/domain.ts'
import type { Command, Family } from '../src/domain.ts'
import type { View } from '../src/view.ts'

export async function replay() {
  const store = new Store(':memory:')
  const root = 'http://localhost/api'
  let seq = 0
  async function get(q: string) {
    const res = await handle(new Request(root + '?' + q), store)
    assert.equal(res.status, 200)
    return await res.json()
  }
  const dispatch = (): Promise<View> => get('role=dispatch')
  async function put(
    role: Command['role'],
    type: Command['type'],
    extra: Partial<Command> = {},
    status = 200,
  ) {
    const { version, caseId, epoch } = await dispatch()
    const res = await handle(
      new Request(root, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version, caseId, role, type, epoch, key: 'replay-' + ++seq, ...extra }),
      }),
      store,
    )
    const data = await res.json()
    assert.equal(res.status, status, JSON.stringify(data))
    return data
  }
  try {
    const initial = await dispatch()
    assert.deepEqual(
      initial.decision!.options.map((o) => [o.id, o.route?.low, o.route?.high]),
      [
        ['B', 10, 13],
        ['C', 14, 17],
        ['A', 5, 7],
      ],
    )
    assert.equal(initial.decision!.best, 'B')
    const { token } = await put('dispatch', 'share')
    const points: {
      at: number
      dest: string
      path: string
      latest: number
      margin: number
      backup: string | null
    }[] = []
    async function capture(dest: string, minute: number, margin: number) {
      const v = await dispatch()
      const family: Family = await get('token=' + token)
      const driver: View = await get('role=driver')
      const desk: View = await get('role=desk&facility=' + dest)
      const crew: View = await get('role=crew')
      for (const row of [v, driver, desk, crew, family]) {
        assert.equal(row.destination, dest)
        assert.equal(row.eta?.[1], START + minute * MIN)
      }
      assert.equal(v.decision!.window.margin, margin)
      assert.equal(v.decision!.window.status, margin < 0 ? 'reconfirm' : 'confirmed')
      points.push({
        at: (v.now - START) / MIN,
        dest,
        path: v.route!.path.join(' → '),
        latest: minute,
        margin,
        backup: v.decision!.backup,
      })
    }
    await put('dispatch', 'approve', { facility: 'B' })
    const b = { facility: 'B', alertId: (await dispatch()).alert!.id }
    await put('desk', 'ack', b)
    assert.equal((await dispatch()).claims!.length, 0)
    await put('desk', 'accept', { ...b, until: START + 16 * MIN })
    await capture('B', 13, 3)
    await put('simulation', 'flood')
    await capture('B', 21, -5)
    assert.equal((await dispatch()).decision!.backup, 'C')
    await put('desk', 'decline', b)
    assert.ok((await dispatch()).claims!.every((x) => x.status === 'released'))
    await put('dispatch', 'approve', { facility: 'C' })
    const c = { facility: 'C', alertId: (await dispatch()).alert!.id }
    await put('desk', 'accept', { ...c, until: START + 25 * MIN })
    await capture('C', 18, 7)
    const final = await dispatch()
    assert.deepEqual(
      final.claims!.filter((x) => x.status === 'active').map((x) => x.facility),
      ['C', 'C'],
    )
    await put('desk', 'accept', { ...b, until: START + 25 * MIN }, 409)
    assert.deepEqual(await dispatch(), final)
    await put('simulation', 'travel')
    // Position and time updates are independent. The crew reports physical arrival.
    await put('crew', 'arrive')
    assert.equal((await dispatch()).now, START + 18 * MIN)
    await put('crew', 'handoff')
    assert.equal((await dispatch()).journey, 'handoff')
    return { points, events: (await dispatch()).history!.map((e) => e.type) }
  } finally {
    store.close()
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { points, events } = await replay()
  console.table(points)
  console.log(events.join(' → '))
}
