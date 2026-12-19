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
const dir = mkdtempSync(join(tmpdir(), 'arrival-browser-'))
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
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const errors = []
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)))
  async function open(query) {
    const p = await ctx.newPage()
    p.setDefaultTimeout(18000)
    await p.goto(base + query)
    return p
  }
  async function click(p, name) {
    const result = p.waitForResponse((r) => r.request().method() === 'POST' && r.url() === base + 'api')
    await p.getByRole('button', { name, exact: true }).click()
    const r = await result
    assert.equal(r.status(), 200, name + ' ' + (await r.text()))
    console.log('OK', name)
  }
  const text = (p, t) => p.getByText(t, { exact: true }).first().waitFor()
  const d = await open('?role=dispatch')
  const b = await open('?role=desk&facility=B')
  const sim = await open('?role=simulation')
  const state = (p, n) =>
    p
      .locator('header')
      .getByText(new RegExp('v' + n + '$'))
      .waitFor()
  const shot = async (p, name) => {
    if (process.env.AW_SHOTS)
      await p.screenshot({ path: join(process.env.AW_SHOTS, name + '.png'), fullPage: true })
  }
  await state(d, 1)
  await shot(d, 'start')
  await click(d, 'Approve B')
  await click(b, 'Acknowledge')
  await state(b, 3)
  await click(b, 'Accept through 17:16')
  await text(d, '+3 min')
  await shot(d, 'confirmed')
  await state(sim, 4)
  await click(sim, 'Flood at 17:04')
  await text(d, '−5 min')
  await shot(d, 'breach')
  await state(b, 5)
  await click(b, 'Decline')
  await state(d, 6)
  await click(d, 'Approve C')
  const c = await open('?role=desk&facility=C')
  await click(c, 'Accept through 17:25')
  await text(d, '+7 min')
  await shot(d, 'recovered')
  await click(d, 'Create family link')
  const family = await open(await d.locator('a[href^="?token="]').getAttribute('href'))
  await text(family, '17:15–17:18')
  await click(d, 'Revoke links')
  await text(family, 'Tracking link invalid or expired.')
  const driver = await open('?role=driver'),
    crew = await open('?role=crew')
  for (const p of [d, b, c, sim, driver, crew]) {
    await state(p, 10)
    for (const width of [390, 320, 1440]) {
      await p.setViewportSize({ width, height: 844 })
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      assert.ok(overflow <= 1, p.url() + ' overflow ' + overflow + ' at ' + width)
      if (width === 390 && p.url().includes('driver')) await shot(p, 'driver')
    }
  }
  await driver.waitForFunction(() => !!navigator.serviceWorker.controller)
  await ctx.setOffline(true)
  await driver.getByRole('button', { name: /Report at C/ }).click()
  await driver
    .getByText(/1 pending/)
    .first()
    .waitFor()
  await driver.reload()
  await text(driver, 'Pending updates · 1')
  await ctx.setOffline(false)
  await state(driver, 11).catch(async (e) => {
    console.log(await driver.locator('body').innerText(), errors)
    throw e
  })
  await state(crew, 11)
  await click(crew, 'Arrive')
  await state(crew, 12)
  await click(crew, 'Handoff')
  await state(d, 13)
  const final = await fetch(base + 'api?role=dispatch').then((r) => r.json())
  assert.equal(final.journey, 'handoff')
  assert.equal(final.history.filter((x) => x.type === 'position').length, 1)
  console.log('Offline checkpoint survived reload, delivered once, handoff complete')
  assert.deepEqual(errors, [])
  console.log('Browser replay passed. Link revoked, no page errors or horizontal overflow.')
} finally {
  await browser?.close()
  if (child.exitCode === null) {
    const end = once(child, 'exit')
    child.kill()
    await end
  }
  rmSync(dir, { recursive: true, force: true })
}
