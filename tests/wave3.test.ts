import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MIN, PRESETS, START } from '../src/domain.ts'
import { Store } from '../src/store.ts'
import { handle } from '../src/api.ts'
import { GET as getBenchmark } from '../app/api/benchmark/route.ts'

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

test('Wave 3: dispatch receives risk-sorted cases watchlist; other roles never receive cases', async () => {
  const store = new Store(':memory:')
  try {
    const d0 = (await req(store, '/api?role=dispatch')).data
    assert.equal(Array.isArray(d0.cases), true)
    assert.equal(d0.cases.length, 1)

    // Switch to race scenario (aw01 + aw02)
    await req(store, '/api', {
      role: 'simulation',
      type: 'reset',
      caseId: 'aw01',
      version: d0.version,
      epoch: d0.epoch,
      key: 'w3-race',
      scenario: 'race',
    })
    const d = (await req(store, '/api?role=dispatch')).data
    assert.equal(d.cases.length, 2)
    assert.deepEqual(
      d.cases.map((c: { caseId: string }) => c.caseId),
      ['aw01', 'aw02'],
    )

    // Privacy: desk, driver, crew must NOT include `cases`
    for (const q of ['role=desk&facility=B', 'role=driver', 'role=crew', 'role=simulation']) {
      const v = (await req(store, '/api?' + q)).data
      assert.equal('cases' in v, false, `${q} must not expose cases watchlist`)
    }
    const desk = (await req(store, '/api?role=desk&facility=B')).data
    assert.equal(desk.hasFacilityD, false)
  } finally {
    store.close()
  }
})

test('Wave 3: manual needs edit clears stale preset; same-facility phoneConfirm supersedes prior live alert', async () => {
  const store = new Store(':memory:')
  try {
    const start = (await req(store, '/api?role=dispatch')).data
    const r1 = await req(store, '/api', {
      role: 'dispatch',
      type: 'needs',
      caseId: 'aw01',
      version: start.version,
      epoch: start.epoch,
      key: 'w3-preset',
      needs: [...PRESETS.cardiac.needs],
      preset: 'cardiac',
    })
    assert.equal(r1.status, 200)
    assert.equal((await req(store, '/api?role=dispatch')).data.preset, 'cardiac')

    // Manual edit omitting preset must clear preset
    const r2 = await req(store, '/api', {
      role: 'dispatch',
      type: 'needs',
      caseId: 'aw01',
      version: r1.data.version,
      epoch: start.epoch,
      key: 'w3-manual',
      needs: ['slot', 'team'],
    })
    assert.equal(r2.status, 200)
    assert.equal((await req(store, '/api?role=dispatch')).data.preset, undefined)

    // Approve B (sent alert), then phoneConfirm B must supersede sent alert
    const r3 = await req(store, '/api', {
      role: 'dispatch',
      type: 'approve',
      caseId: 'aw01',
      version: r2.data.version,
      epoch: start.epoch,
      key: 'w3-appb',
      facility: 'B',
    })
    assert.equal(r3.status, 200)
    const r4 = await req(store, '/api', {
      role: 'dispatch',
      type: 'phoneConfirm',
      caseId: 'aw01',
      version: r3.data.version,
      epoch: start.epoch,
      key: 'w3-phoneb',
      facility: 'B',
      until: START + 16 * MIN,
      contactRole: 'Duty Officer',
    })
    assert.equal(r4.status, 200)
    const d = (await req(store, '/api?role=dispatch')).data
    assert.equal(d.alert.sourceTier, 'phone')
    assert.equal(d.decision.window.coverage, 'COVERED')
  } finally {
    store.close()
  }
})

test('Wave 3: GET /api/benchmark returns real summary without streaming full verbose rows', async () => {
  const res = await getBenchmark()
  assert.equal(res.status, 200)
  const data = await res.json()
  assert.equal(Array.isArray(data.results), true)
  assert.equal(data.results.length, 16)
  assert.equal(typeof data.pairedCounts.tied, 'number')
  assert.equal(typeof data.pairedCounts.p2Only, 'number')
  assert.equal(Array.isArray(data.categories), true)
  assert.ok(data.categories.length >= 10)
  assert.equal('rows' in data, false)

  // Category totals for standard variant must match overall results totals and not be all zero
  for (const row of data.results.filter((r: { variant: string }) => r.variant === 'standard')) {
    let completed = 0
    let failed = 0
    for (const cat of data.categories) {
      completed += cat.policies[row.policy]?.completed ?? 0
      failed += cat.policies[row.policy]?.failed ?? 0
    }
    assert.equal(completed, row.completed, `completed mismatch for ${row.policy}`)
    assert.equal(failed, row.failed, `failed mismatch for ${row.policy}`)
  }
  const totalCompleted = data.results
    .filter((r: { variant: string }) => r.variant === 'standard')
    .reduce((s: number, r: { completed: number }) => s + r.completed, 0)
  assert.ok(totalCompleted > 0)
})

test('Wave 3: GET /api/benchmark returns 404 when missing and 500 on malformed JSON', async () => {
  const origCwd = process.cwd()
  const dir = mkdtempSync(join(tmpdir(), 'aw-bench-'))
  try {
    process.chdir(dir)
    assert.equal((await getBenchmark()).status, 404)
    mkdirSync(join(dir, 'results'), { recursive: true })
    writeFileSync(join(dir, 'results', 'benchmark.json'), '{not valid json')
    assert.equal((await getBenchmark()).status, 500)
  } finally {
    process.chdir(origCwd)
    rmSync(dir, { recursive: true, force: true })
  }
})
