import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'

const server = createServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const port = server.address().port
server.close()
const base = 'http://127.0.0.1:' + port + '/'
const dir = mkdtempSync(join(tmpdir(), 'arrival-offline-conflict-'))
const child = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)],
  {
    env: { ...process.env, AW_DB: join(dir, 'temp.sqlite') },
    stdio: 'inherit',
  },
)

let browser
try {
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw Error('Server exited')
    if (
      await fetch(base + 'api?role=dispatch').then(
        (r) => r.ok,
        () => false,
      )
    )
      break
    await wait(250)
  }

  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const onlineCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const driverCtx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const errors = []
  for (const ctx of [onlineCtx, driverCtx]) {
    ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)))
  }

  async function open(ctx, query) {
    const p = await ctx.newPage()
    p.setDefaultTimeout(18000)
    await p.goto(base + query)
    return p
  }
  async function click(p, name) {
    const result = p.waitForResponse((r) => r.request().method() === 'POST' && r.url() === base + 'api')
    await p.getByRole('button', { name, exact: true }).first().click()
    const r = await result
    assert.equal(r.status(), 200, name + ' ' + (await r.text()))
  }
  const state = (p, n) =>
    p
      .locator('header')
      .getByText(new RegExp('v' + n + '$'))
      .waitFor()

  const dispatch = await open(onlineCtx, '?role=dispatch')
  const deskB = await open(onlineCtx, '?role=desk&facility=B')
  await state(dispatch, 1)
  await click(dispatch, 'Approve & Pre-Alert (B)')
  await state(dispatch, 2)

  const driver = await open(driverCtx, '?role=driver')
  await state(driver, 2)
  await driver.waitForFunction(() => !!navigator.serviceWorker.controller)

  await driverCtx.setOffline(true)
  await driver.getByRole('button', { name: /Report at Kurla Jct/ }).click()
  await driver.getByText(/1 pending/).first().waitFor()

  // Advance the server version on another connected role while Driver is offline.
  await click(deskB, 'Acknowledge Receipt')
  await state(deskB, 3)

  // Restore connectivity and verify VERSION_CONFLICT keeps the stale head pending.
  await driverCtx.setOffline(false)
  await driver.getByText(/1 pending · VERSION_CONFLICT/).first().waitFor()
  await state(driver, 3)
  await driver.getByText(/1 pending · VERSION_CONFLICT/).first().waitFor()

  const world = await fetch(base + 'api?role=dispatch').then((r) => r.json())
  assert.equal(world.version, 3)
  assert.equal(world.history.filter((x) => x.type === 'position').length, 0)
  assert.deepEqual(errors, [])
  console.log('Offline conflict scenario passed: VERSION_CONFLICT surfaced and 1 pending retained.')
} finally {
  await browser?.close()
  if (child.exitCode === null) {
    const end = once(child, 'exit')
    child.kill()
    await end
  }
  rmSync(dir, { recursive: true, force: true })
}
