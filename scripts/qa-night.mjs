import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'

const shotsDir = join(process.cwd(), 'evidence', 'night')
mkdirSync(shotsDir, { recursive: true })

const server = createServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const port = server.address().port
server.close()

const base = 'http://127.0.0.1:' + port + '/'
const dir = mkdtempSync(join(tmpdir(), 'arrival-qa-night-'))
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
    await p.getByRole('button', { name, exact: true }).first().click()
    const r = await result
    assert.equal(r.status(), 200, name + ' ' + (await r.text()))
    console.log('OK', name)
  }

  const text = (p, t) => p.getByText(t, { exact: true }).first().waitFor()
  const state = (p, n) =>
    p
      .locator('header')
      .getByText(new RegExp('v' + n + '$'))
      .waitFor()
  const shot = async (p, name) => {
    await p.screenshot({ path: join(shotsDir, name + '.png'), fullPage: true })
  }

  async function getState(role = 'dispatch', facility) {
    const q = facility ? `api?role=${role}&facility=${facility}` : `api?role=${role}`
    return fetch(base + q).then((r) => r.json())
  }

  const scenarioTitles = {
    ready: /Nearest hospital ready/,
    missing: /Missing \/ stale readiness/,
    normal: /Normal dispatch \(17:00\)/,
  }
  async function resetScenario(sim, pages, scenario) {
    await sim.getByRole('button', { name: scenarioTitles[scenario] }).click()
    await sim.getByRole('button', { name: `Load fixture (${scenario})`, exact: true }).click()
    await click(sim, 'Confirm reset')
    for (const p of pages) {
      await state(p, 1)
    }
  }

  const d = await open('?role=dispatch')
  const a = await open('?role=desk&facility=A')
  const b = await open('?role=desk&facility=B')
  const crew = await open('?role=crew')
  const driver = await open('?role=driver')
  const sim = await open('?role=simulation')

  // 1. Nearest-ready
  await resetScenario(sim, [d, a, b, crew, driver, sim], 'ready')
  const firstOption = d.locator('.options .option').first()
  await firstOption.getByRole('button', { name: 'Approve & Pre-Alert (A)', exact: true }).waitFor()
  const firstClasses = await firstOption.getByRole('button', { name: 'Approve & Pre-Alert (A)', exact: true }).getAttribute('class')
  assert.ok(firstClasses?.includes('btn-primary'), 'Approve & Pre-Alert (A) should be primary when A is ready')
  await firstOption.getByText(/5[–-]7 min/).waitFor()
  await shot(d, 'nearest-ready')
  console.log('PASS 1. Nearest-ready')

  // 2. All unknown
  await resetScenario(sim, [d, a, b, crew, driver, sim], 'missing')
  await text(d, 'No verified option. Call the desk to verify or escalate to dispatch.')
  await shot(d, 'all-unknown')

  await a.getByLabel('Resource').selectOption('slot')
  await a.getByLabel('New count').fill('1')
  await click(a, 'Update readiness')
  await state(d, 2)
  await text(d, 'No verified option. Call the desk to verify or escalate to dispatch.')

  await a.getByLabel('Resource').selectOption('team')
  await a.getByLabel('New count').fill('1')
  await click(a, 'Update readiness')
  await state(d, 3)
  await d.locator('.options .option').first().getByText('Provisional').waitFor()
  await d.getByRole('button', { name: 'Approve & Pre-Alert (A)', exact: true }).first().waitFor()
  console.log('PASS 2. All unknown')

  // 3. B extension
  await resetScenario(sim, [d, a, b, crew, driver, sim], 'normal')
  await click(d, 'Approve & Pre-Alert (B)')
  await state(b, 2)
  await click(b, 'Accept through 17:16')
  await d.getByText(/\+3 min/).first().waitFor()
  await state(sim, 3)
  await click(sim, 'Flood at 17:04')
  await d.getByText(/−5 min/).first().waitFor()
  await state(b, 4)
  await click(b, 'Extend through 17:25')
  await d.getByText(/\+4 min/).first().waitFor()
  const extState = await getState('dispatch')
  assert.equal(extState.destination, 'B', 'B should remain approved without diversion')
  assert.equal(extState.decision.window.status, 'confirmed')
  await shot(d, 'b-extension')
  console.log('PASS 3. B extension')

  // 4. Manual desk update (capacity correction)
  await b.getByLabel('Resource').selectOption('team')
  await b.getByLabel('New count').fill('0')
  await click(b, 'Update readiness')
  await state(b, 6)
  await b.getByText('Reconfirmation requested', { exact: true }).first().waitFor()
  const capState = await getState('desk', 'B')
  assert.equal(capState.alert?.status, 'reconfirm', 'Zeroing team count must trigger reconfirm')
  console.log('PASS 4. Manual desk update')

  // 5. Refusal at door
  await resetScenario(sim, [d, a, b, crew, driver, sim], 'normal')
  await click(d, 'Approve & Pre-Alert (B)')
  await state(b, 2)
  await click(b, 'Accept through 17:16')
  await state(sim, 3)
  await click(sim, 'Drive one segment')
  await state(sim, 4)
  await click(sim, 'Drive one segment')
  await state(crew, 5)
  await click(crew, 'Arrive')
  await state(b, 6)
  await b.getByRole('button', { name: 'Refuse at door…', exact: true }).click()
  await click(b, 'Confirm refusal at door')
  await state(d, 7)
  const refusalState = await getState('dispatch')
  assert.equal(refusalState.journey, 'open', 'Case should reopen after refusal at door')
  assert.equal(refusalState.position, 'B', 'Position should be at B after refusal')
  await d.getByRole('button', { name: 'Approve & Pre-Alert (C)', exact: true }).first().waitFor()
  await shot(d, 'refusal-reopen')
  console.log('PASS 5. Refusal at door')

  // 6. Late response
  await resetScenario(sim, [d, a, b, crew, driver, sim], 'normal')
  await click(d, 'Approve & Pre-Alert (B)')
  await state(b, 2)
  const beforeAck = await getState('desk', 'B')
  const staleAlertId = beforeAck.alert?.id
  await click(b, 'Acknowledge Receipt')
  await state(sim, 3)
  await click(sim, '+5 min')
  await state(b, 4)
  await b.getByText('timeout', { exact: true }).first().waitFor()
  const timedOutState = await getState('desk', 'B')
  assert.equal(timedOutState.alert?.status, 'timeout', 'Alert should be timed out after +5 min')
  assert.equal(
    await b.getByRole('button', { name: /Accept through/ }).count(),
    0,
    'Accept button should not be available after timeout',
  )
  const lateReply = await fetch(base + 'api', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      role: 'desk',
      type: 'accept',
      caseId: 'aw01',
      version: timedOutState.version,
      epoch: timedOutState.epoch,
      key: 'qa-late-reply',
      facility: 'B',
      alertId: staleAlertId,
      until: timedOutState.now + 10 * 60000,
    }),
  })
  assert.equal(lateReply.status, 409, 'Late acceptance after timeout must return 409')
  console.log('PASS 6. Late response')

  // 7. Responsive viewports, keyboard operation, and no horizontal overflow
  const viewports = [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
    { width: 320, height: 568 },
  ]
  const rolePages = [
    { name: 'dispatch', page: d },
    { name: 'desk', page: b },
    { name: 'crew', page: crew },
    { name: 'driver', page: driver },
    { name: 'simulation', page: sim },
  ]

  for (const vp of viewports) {
    for (const { name, page } of rolePages) {
      await page.setViewportSize(vp)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      assert.ok(overflow <= 1, `${name} overflow ${overflow} at ${vp.width}x${vp.height}`)
      if (name === 'driver' && vp.width === 390) await shot(page, 'driver-mobile-390')
      if (name === 'dispatch' && vp.width === 320) await shot(page, 'dispatch-320')
    }
  }

  // Keyboard operation on Driver's Large text toggle
  await driver.setViewportSize({ width: 1440, height: 900 })
  const largeTextBtn = driver.getByRole('button', { name: 'Large text', exact: true })
  assert.equal(await largeTextBtn.getAttribute('aria-pressed'), 'false')
  await largeTextBtn.focus()
  const focusedText = await driver.evaluate(() => document.activeElement?.textContent?.trim())
  assert.equal(focusedText, 'Large text', 'Large text button should receive keyboard focus')
  await driver.keyboard.press('Space')
  assert.equal(await largeTextBtn.getAttribute('aria-pressed'), 'true', 'Space should toggle Large text')
  await driver.keyboard.press('Tab')
  const movedFocus = await driver.evaluate(() => document.activeElement !== document.body)
  assert.ok(movedFocus, 'Tab should move focus to another interactive element')
  console.log('PASS 7. Responsive viewports and keyboard operation')

  assert.deepEqual(errors, [], 'Expected no uncaught page errors')
  console.log('ALL NIGHT QA CHECKS PASSED')
} finally {
  await browser?.close()
  if (child.exitCode === null) {
    const end = once(child, 'exit')
    child.kill()
    await end
  }
  rmSync(dir, { recursive: true, force: true })
}
