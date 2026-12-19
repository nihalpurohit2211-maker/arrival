import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'
import { handle } from '../src/api.ts'
import { Store } from '../src/store.ts'
import type { View } from '../src/view.ts'

type ReplayModule = typeof import('../components/ReplayControls.tsx')

async function loadReplayModule(t: import('node:test').TestContext): Promise<ReplayModule> {
  const source = readFileSync(new URL('../components/ReplayControls.tsx', import.meta.url), 'utf8')
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2023,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText

  const reactUrl = import.meta.resolve('react')
  const jsxRuntimeUrl = import.meta.resolve('react/jsx-runtime')
  const rewritten = transpiled
    .replaceAll('"react/jsx-runtime"', JSON.stringify(jsxRuntimeUrl))
    .replaceAll("'react/jsx-runtime'", JSON.stringify(jsxRuntimeUrl))
    .replaceAll('"react"', JSON.stringify(reactUrl))
    .replaceAll("'react'", JSON.stringify(reactUrl))

  const dir = mkdtempSync(join(tmpdir(), 'replay-controls-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'ReplayControls.mjs')
  writeFileSync(file, rewritten, 'utf8')
  return (await import(pathToFileURL(file).href)) as ReplayModule
}

function makeView(overrides: Partial<View> = {}): View {
  return {
    role: 'simulation',
    caseId: 'aw01',
    epoch: 'run-1',
    now: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    version: 2,
    journey: 'enroute',
    destination: 'B',
    position: 'K',
    route: {
      path: ['K', 'J', 'B'],
      edges: ['kj', 'flood'],
      low: 10,
      high: 13,
      observedAt: 1_700_000_000_000,
      version: 1,
      source: 'simulated',
    },
    ...overrides,
  }
}

async function flushMicrotasks() {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

test('ReplayControls schedules at most one travel per 6000ms using latest server version and epoch', async (t) => {
  const { createReplayController, REPLAY_INTERVAL_MS, ReplayControls } = await loadReplayModule(t)
  assert.equal(REPLAY_INTERVAL_MS, 6000)

  const store = new Store(':memory:')
  t.after(() => store.close())

  const getSimView = async (): Promise<View> => {
    const res = await handle(new Request('http://localhost:3000/api?role=simulation&caseId=aw01'), store)
    assert.equal(res.status, 200)
    return (await res.json()) as View
  }

  let current = await getSimView()
  const approveRes = await handle(
    new Request('http://localhost:3000/api', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        key: 'approve-b',
        caseId: 'aw01',
        role: 'dispatch',
        type: 'approve',
        version: current.version,
        epoch: current.epoch,
        facility: 'B',
      }),
    }),
    store,
  )
  assert.equal(approveRes.status, 200)
  current = await getSimView()
  assert.equal(current.journey, 'enroute')
  assert.equal(current.destination, 'B')

  const html = renderToStaticMarkup(createElement(ReplayControls, { v: current, send: () => {} }))
  assert.match(html, /Play route/)
  assert.match(html, /Ready/)

  const sent: Array<{ version: number; epoch?: string; type: string }> = []
  t.mock.timers.enable({ apis: ['setInterval'] })

  const controller = createReplayController({
    send: async (fields) => {
      sent.push({ version: current.version, epoch: current.epoch, type: fields.type })
      const res = await handle(
        new Request('http://localhost:3000/api', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            key: `travel-${sent.length}`,
            caseId: current.caseId,
            role: 'simulation',
            type: fields.type,
            version: current.version,
            epoch: current.epoch,
          }),
        }),
        store,
      )
      assert.equal(res.status, 200)
      current = await getSimView()
      controller.sync(current, false)
    },
  })
  t.after(() => controller.dispose())

  assert.equal(controller.start(current, false), true)
  assert.equal(controller.getStatus().state, 'playing')

  t.mock.timers.tick(5999)
  await flushMicrotasks()
  assert.equal(sent.length, 0)

  t.mock.timers.tick(1)
  await flushMicrotasks()
  assert.equal(sent.length, 1)
  assert.deepEqual(sent[0], { version: 2, epoch: current.epoch, type: 'travel' })
  assert.equal(current.version, 3)

  t.mock.timers.tick(6000)
  await flushMicrotasks()
  assert.equal(sent.length, 2)
  assert.deepEqual(sent[1], { version: 3, epoch: current.epoch, type: 'travel' })
  assert.equal(current.position, 'B')
  assert.deepEqual(controller.getStatus(), { state: 'stopped', reason: 'Arrived at destination' })

  // No further travel commands after arrival
  t.mock.timers.tick(12000)
  await flushMicrotasks()
  assert.equal(sent.length, 2)
})

test('ReplayControls stops on arrival, no route, reset, version conflict, destination change, offline, and dispose', async (t) => {
  const { createReplayController } = await loadReplayModule(t)
  t.mock.timers.enable({ apis: ['setInterval'] })

  // 1. Arrival by position === destination
  {
    const controller = createReplayController({ send: () => {} })
    t.after(() => controller.dispose())
    const v = makeView()
    assert.equal(controller.start(v), true)
    controller.sync({ ...v, position: 'B' })
    assert.deepEqual(controller.getStatus(), { state: 'stopped', reason: 'Arrived at destination' })
  }

  // 2. No route
  {
    const controller = createReplayController({ send: () => {} })
    t.after(() => controller.dispose())
    const v = makeView()
    assert.equal(controller.start(v), true)
    controller.sync({ ...v, route: { ...v.route!, edges: [] } })
    assert.deepEqual(controller.getStatus(), { state: 'stopped', reason: 'No route available' })
  }

  // 3. Reset (epoch change)
  {
    const controller = createReplayController({ send: () => {} })
    t.after(() => controller.dispose())
    const v = makeView({ epoch: 'run-1' })
    assert.equal(controller.start(v), true)
    controller.sync({ ...v, epoch: 'run-2' })
    assert.deepEqual(controller.getStatus(), { state: 'stopped', reason: 'Simulation reset' })
  }

  // 4. Version conflict (409 / rejected send and writeError prop)
  {
    const store = new Store(':memory:')
    t.after(() => store.close())
    const controller = createReplayController({
      send: async () => {
        const res = await handle(
          new Request('http://localhost:3000/api', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              key: 'stale-travel',
              caseId: 'aw01',
              role: 'simulation',
              type: 'travel',
              version: 999,
            }),
          }),
          store,
        )
        const data = (await res.json()) as { error: string }
        if (!res.ok) throw new Error(`${res.status} ${data.error}`)
      },
    })
    t.after(() => controller.dispose())
    assert.equal(controller.start(makeView()), true)
    t.mock.timers.tick(6000)
    await flushMicrotasks()
    const status = controller.getStatus()
    assert.equal(status.state, 'stopped')
    if (status.state === 'stopped') {
      assert.match(status.reason, /409|VERSION_CONFLICT|NOT_ENROUTE|conflict/i)
    }
  }

  {
    const controller = createReplayController({ send: () => {} })
    t.after(() => controller.dispose())
    const v = makeView()
    assert.equal(controller.start(v), true)
    controller.sync(v, false, 'Version conflict · Review the latest state.')
    assert.deepEqual(controller.getStatus(), {
      state: 'stopped',
      reason: 'Version conflict · Review the latest state.',
    })
  }

  // 5. Destination change
  {
    const controller = createReplayController({ send: () => {} })
    t.after(() => controller.dispose())
    const v = makeView({ destination: 'B' })
    assert.equal(controller.start(v), true)
    controller.sync({ ...v, destination: 'C' })
    assert.deepEqual(controller.getStatus(), { state: 'stopped', reason: 'Destination changed' })
  }

  // 6. Offline
  {
    const controller = createReplayController({ send: () => {} })
    t.after(() => controller.dispose())
    const v = makeView()
    assert.equal(controller.start(v, true), false)
    assert.equal(controller.start(v, false), true)
    controller.sync(v, true)
    assert.deepEqual(controller.getStatus(), { state: 'stopped', reason: 'Offline' })
  }

  // 7. Unmount / dispose cleanup
  {
    let calls = 0
    const controller = createReplayController({
      send: () => {
        calls++
      },
    })
    assert.equal(controller.start(makeView()), true)
    controller.dispose()
    t.mock.timers.tick(18000)
    await flushMicrotasks()
    assert.equal(calls, 0)
  }
})

test('Pausing stops further travel dispatches without blocking manual crew reports', async (t) => {
  const { createReplayController } = await loadReplayModule(t)
  t.mock.timers.enable({ apis: ['setInterval'] })

  const store = new Store(':memory:')
  t.after(() => store.close())

  const getSimView = async (): Promise<View> => {
    const res = await handle(new Request('http://localhost:3000/api?role=simulation&caseId=aw01'), store)
    assert.equal(res.status, 200)
    return (await res.json()) as View
  }

  let current = await getSimView()
  const approveRes = await handle(
    new Request('http://localhost:3000/api', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        key: 'approve-b-pause',
        caseId: 'aw01',
        role: 'dispatch',
        type: 'approve',
        version: current.version,
        epoch: current.epoch,
        facility: 'B',
      }),
    }),
    store,
  )
  assert.equal(approveRes.status, 200)
  current = await getSimView()

  let autoTravels = 0
  const controller = createReplayController({
    send: () => {
      autoTravels++
    },
  })
  t.after(() => controller.dispose())

  assert.equal(controller.start(current), true)
  t.mock.timers.tick(6000)
  await flushMicrotasks()
  assert.equal(autoTravels, 1)

  controller.pause()
  assert.deepEqual(controller.getStatus(), { state: 'paused' })

  t.mock.timers.tick(18000)
  await flushMicrotasks()
  assert.equal(autoTravels, 1)

  // Manual crew movement report still succeeds while visual simulator is paused
  const crewReport = await handle(
    new Request('http://localhost:3000/api', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        key: 'crew-pos-1',
        caseId: 'aw01',
        role: 'crew',
        type: 'position',
        version: current.version,
        epoch: current.epoch,
        position: 'J',
      }),
    }),
    store,
  )
  assert.equal(crewReport.status, 200)
  const updated = await getSimView()
  assert.equal(updated.position, 'J')
})
