import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'

const outDir = join(process.cwd(), 'artifacts', 'arrival-release', 'screenshots')
mkdirSync(outDir, { recursive: true })

const server = createServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const port = server.address().port
server.close()
const base = 'http://127.0.0.1:' + port + '/'
const dir = mkdtempSync(join(tmpdir(), 'arrival-qa-'))
const child = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)],
  {
    env: { ...process.env, AW_DB: join(dir, 'qa.sqlite') },
    stdio: 'inherit',
  },
)

const report = {
  base,
  externalRequests: [],
  consoleErrors: [],
  pageErrors: [],
  checks: [],
  screenshots: [],
}

let browser
try {
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw Error('Server exited')
    if (await fetch(base + 'api?role=dispatch').then((r) => r.ok, () => false)) break
    await wait(250)
  }

  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  })
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    permissions: ['geolocation'],
    geolocation: { latitude: 19.065, longitude: 72.878, accuracy: 25 },
  })

  const attachListeners = (p) => {
    p.on('pageerror', (e) => report.pageErrors.push(e.message))
    p.on('console', (msg) => {
      if (msg.type() === 'error') report.consoleErrors.push(msg.text())
    })
    p.on('request', (req) => {
      const u = req.url()
      if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) {
        report.externalRequests.push(u)
      }
    })
  }

  const snap = async (p, name, fullPage = false) => {
    const file = join(outDir, name + '.png')
    await p.screenshot({ path: file, fullPage })
    report.screenshots.push(name + '.png')
  }

  // 1. Homepage 4 stages + Seat picker
  const home = await ctx.newPage()
  attachListeners(home)
  await home.goto(base)
  await home.getByText('The right hospital. Ready when you arrive.').waitFor()
  await snap(home, 'home-01-descend')
  await home.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.22))
  await wait(300)
  await snap(home, 'home-02-match')
  await home.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.44))
  await wait(300)
  await snap(home, 'home-03-adapt')
  await home.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.65))
  await wait(300)
  await snap(home, 'home-04-arrive')
  await home.locator('#seats').scrollIntoViewIfNeeded()
  await wait(200)
  await snap(home, 'home-05-seats')
  report.checks.push('Homepage 4 chapters + seats rendered')

  // 2. Command centre at 1366x768 & 1280x650 (Window above the fold check)
  const disp = await ctx.newPage()
  attachListeners(disp)
  await disp.setViewportSize({ width: 1366, height: 768 })
  await disp.goto(base + '?role=dispatch')
  await disp.locator('.ia-window-bar').waitFor()
  const winBox1366 = await disp.locator('.ia-window-bar').boundingBox()
  assert.ok(winBox1366 && winBox1366.y + winBox1366.height <= 768 + 60, 'Window visible near/above fold at 1366x768')
  await snap(disp, 'dispatch-1366-start')

  await disp.setViewportSize({ width: 1280, height: 650 })
  const overflow1280 = await disp.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(overflow1280 <= 1, 'No horizontal overflow at 1280x650: ' + overflow1280)
  await snap(disp, 'dispatch-1280-start')
  await disp.setViewportSize({ width: 1366, height: 768 })
  report.checks.push('Command centre 1366x768 & 1280x650 Window & overflow OK')

  // 3. Desk B at 1366x768
  const deskB = await ctx.newPage()
  attachListeners(deskB)
  await deskB.goto(base + '?role=desk&facility=B')
  await deskB.locator('.ia-sticky-actions').waitFor()
  const deskBox = await deskB.locator('.ia-sticky-actions').boundingBox()
  assert.ok(deskBox && deskBox.y + deskBox.height <= 768 + 10, 'Desk sticky actions above fold at 1366x768')
  await snap(deskB, 'desk-1366-idle')

  // Trigger Approve B -> Ack -> Accept 17:16 -> Flood -> Split Demo Director
  await disp.getByRole('button', { name: 'Approve B', exact: true }).click()
  await deskB.getByRole('button', { name: 'Acknowledge', exact: true }).waitFor()
  await deskB.getByRole('button', { name: 'Acknowledge', exact: true }).click()
  await deskB.getByRole('button', { name: 'Accept through 17:16', exact: true }).click()
  await disp.getByText('+3 min').waitFor()
  await snap(disp, 'dispatch-1366-covered')
  await snap(deskB, 'desk-1366-accepted')

  // Flood at 17:04 via Simulation Lab
  const sim = await ctx.newPage()
  attachListeners(sim)
  await sim.goto(base + '?role=simulation')
  await sim.getByRole('button', { name: 'Flood at 17:04', exact: true }).click()
  await disp.getByText('−5 min').waitFor()
  await snap(disp, 'dispatch-1366-breach')
  await snap(sim, 'simulation-1366-breach')

  // Split view Demo Director at 1366x768
  await disp.goto(base + '?role=dispatch&director=1&split=1')
  await disp.locator('.ia-director-bar').waitFor()
  await disp.locator('.ia-split-desk').waitFor()
  await snap(disp, 'dispatch-1366-split-director')
  report.checks.push('Canonical +3/-5, Desk sticky bar, Simulation stage checks & Split Director OK')

  // 4. Driver 390x844 + Device GPS override (inside & outside coverage)
  const driver = await ctx.newPage()
  attachListeners(driver)
  await driver.setViewportSize({ width: 390, height: 844 })
  await driver.goto(base + '?role=driver')
  await driver.locator('.ia-driver-signals').waitFor()
  const drvOverflow = await driver.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(drvOverflow <= 1, 'Driver 390x844 overflow: ' + drvOverflow)
  await snap(driver, 'driver-390-sim')

  // Opt-in Device GPS (inside Mumbai coverage)
  await driver.getByRole('button', { name: 'Enable Device GPS', exact: true }).click()
  await driver.getByText(/19\.0650, 72\.8780/).waitFor()
  await snap(driver, 'driver-390-gps-inside')

  // Override geolocation to outside simulated coverage (Delhi)
  await ctx.setGeolocation({ latitude: 28.6139, longitude: 77.209, accuracy: 30 })
  await driver.getByText('Outside simulated coverage').waitFor()
  await snap(driver, 'driver-390-gps-outside')
  report.checks.push('Driver 390x844, Device GPS inside & outside coverage OK')

  // 5. Family 390x844 (while case is still active)
  await disp.goto(base + '?role=dispatch')
  await disp.getByRole('button', { name: 'Create family link', exact: true }).click()
  const famHref = await disp.locator('a[href^="?token="]').first().getAttribute('href')
  const fam = await ctx.newPage()
  attachListeners(fam)
  await fam.setViewportSize({ width: 390, height: 844 })
  await fam.goto(base + famHref)
  await fam.getByText('Approved destination').waitFor()
  await snap(fam, 'family-390-active')
  report.checks.push('Family 390x844 restricted view OK')

  // 6. Clinical Crew at Tablet (768x1024) + Care-first handoff exception
  const crew = await ctx.newPage()
  attachListeners(crew)
  await crew.setViewportSize({ width: 768, height: 1024 })
  await crew.goto(base + '?role=crew')
  await crew.getByRole('tab', { name: 'Status' }).waitFor()
  await snap(crew, 'crew-768-status')
  await crew.getByRole('tab', { name: 'Needs' }).click()
  await snap(crew, 'crew-768-needs')
  await crew.getByRole('tab', { name: 'Handoff' }).click()
  await crew.getByRole('button', { name: 'Arrive', exact: true }).click()
  await crew.getByText('No active desk acceptance.').waitFor()
  await crew.getByRole('button', { name: 'Handoff', exact: true }).click()
  await crew.getByText(/Recorded exception:/).waitFor()
  await snap(crew, 'crew-768-care-first-handoff')
  report.checks.push('Crew tablet 768x1024 & Care-first handoff exception OK')

  assert.equal(report.externalRequests.length, 0, 'External requests detected: ' + report.externalRequests.join(', '))
  assert.equal(report.pageErrors.length, 0, 'Page errors detected: ' + report.pageErrors.join(', '))
  assert.equal(report.consoleErrors.length, 0, 'Console errors detected: ' + report.consoleErrors.join(', '))

  writeFileSync(
    join(process.cwd(), 'artifacts', 'arrival-release', 'qa-report.json'),
    JSON.stringify(report, null, 2),
  )
  console.log('QA_VERIFY_OK', JSON.stringify({ checks: report.checks.length, screenshots: report.screenshots.length }))
} finally {
  if (browser) await browser.close()
  child.kill()
  await wait(300)
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    // Windows SQLite WAL handle may linger briefly on exit
  }
}
