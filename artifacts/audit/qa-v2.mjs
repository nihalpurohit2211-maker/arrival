import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'

const outDir = join(process.cwd(), 'artifacts', 'audit', 'screenshots-v2')
mkdirSync(outDir, { recursive: true })

const server = createServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const port = server.address().port
server.close()
const base = 'http://127.0.0.1:' + port + '/'
const dir = mkdtempSync(join(tmpdir(), 'arrival-qa-v2-'))
const child = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)],
  {
    env: { ...process.env, AW_DB: join(dir, 'qa-v2.sqlite') },
    stdio: 'inherit',
  },
)

const report = {
  base,
  externalRequests: [],
  consoleErrors: [],
  pageErrors: [],
  overflowChecks: [],
  foldChecks: [],
  adversarial: [],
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

  const attach = (p) => {
    p.on('pageerror', (e) => report.pageErrors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') report.consoleErrors.push(m.text())
    })
    p.on('request', (req) => {
      const u = req.url()
      if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) {
        report.externalRequests.push(u)
      }
    })
  }
  const snap = async (p, name, fullPage = false) => {
    await p.screenshot({ path: join(outDir, name + '.png'), fullPage })
    report.screenshots.push(name + '.png')
  }
  const checkOverflow = async (p, label, width, height) => {
    await p.setViewportSize({ width, height })
    await wait(180)
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    report.overflowChecks.push({ label, width, height, overflow: ov })
    assert.ok(ov <= 1, `${label} overflow ${ov} at ${width}x${height}`)
  }

  // 1. Homepage 4 stages + seats + 1920 & 390
  const home = await ctx.newPage()
  attach(home)
  await home.setViewportSize({ width: 1366, height: 768 })
  await home.goto(base)
  await home.getByText('The right hospital. Ready when you arrive.').first().waitFor()
  await wait(350)
  await snap(home, 'home-01-descend-1366')
  const storyH = await home.locator('#story').evaluate((el) => el.offsetHeight)
  await home.evaluate((y) => window.scrollTo(0, y), Math.round(storyH * 0.25))
  await wait(350)
  await snap(home, 'home-02-match-1366')
  await home.evaluate((y) => window.scrollTo(0, y), Math.round(storyH * 0.48))
  await wait(350)
  await snap(home, 'home-03-adapt-1366')
  await home.evaluate((y) => window.scrollTo(0, y), Math.round(storyH * 0.72))
  await wait(350)
  await snap(home, 'home-04-arrive-1366')
  await home.locator('#seats').scrollIntoViewIfNeeded()
  await wait(250)
  await snap(home, 'home-05-seats-1366')
  await checkOverflow(home, 'home', 1920, 1080)
  await home.evaluate(() => window.scrollTo(0, 0))
  await wait(250)
  await snap(home, 'home-1920-hero')
  await checkOverflow(home, 'home', 390, 844)
  await snap(home, 'home-390-mobile')

  // 2. Dispatch across viewports + WindowBar above-the-fold checks
  const disp = await ctx.newPage()
  attach(disp)
  await disp.setViewportSize({ width: 1366, height: 768 })
  await disp.goto(base + '?role=dispatch')
  await disp.locator('.ia-window-bar').waitFor()
  await wait(300)
  await snap(disp, 'dispatch-1366-start')
  const box1366 = await disp.locator('.ia-window-bar').boundingBox()
  report.foldChecks.push({ label: 'dispatch-1366', bottom: box1366 ? Math.round(box1366.y + box1366.height) : null, vh: 768 })

  await checkOverflow(disp, 'dispatch', 1280, 650)
  const box1280 = await disp.locator('.ia-window-bar').boundingBox()
  report.foldChecks.push({ label: 'dispatch-1280x650', bottom: box1280 ? Math.round(box1280.y + box1280.height) : null, vh: 650 })
  await snap(disp, 'dispatch-1280-start')

  await checkOverflow(disp, 'dispatch', 1440, 900)
  await snap(disp, 'dispatch-1440-start')
  await checkOverflow(disp, 'dispatch', 1920, 1080)
  await snap(disp, 'dispatch-1920-start')
  await disp.setViewportSize({ width: 1366, height: 768 })

  // 3. Desk B idle + canonical +3 -> -5 -> +7 flow
  const deskB = await ctx.newPage()
  attach(deskB)
  await deskB.goto(base + '?role=desk&facility=B')
  await deskB.locator('.ia-sticky-actions').waitFor()
  await snap(deskB, 'desk-1366-idle')

  await disp.getByRole('button', { name: 'Approve B', exact: true }).click()
  await deskB.getByRole('button', { name: 'Acknowledge', exact: true }).click()
  await deskB.getByRole('button', { name: 'Accept through 17:16', exact: true }).click()
  await disp.getByText('+3 min').first().waitFor()
  await wait(750)
  await snap(disp, 'dispatch-1366-covered')
  await snap(deskB, 'desk-1366-accepted')

  // Sim breach
  const sim = await ctx.newPage()
  attach(sim)
  await sim.goto(base + '?role=simulation')
  await sim.getByRole('button', { name: 'Flood at 17:04', exact: true }).click()
  await disp.getByText('−5 min').first().waitFor()
  await wait(500)
  await snap(disp, 'dispatch-1366-breach')
  await snap(sim, 'simulation-1366-breach')

  // Split Demo Director must NOT say "1/6 Reset normal fixture" during v5 BREACH!
  await disp.goto(base + '?role=dispatch&director=1&split=1')
  await disp.locator('.ia-director-bar').waitFor()
  await disp.locator('.ia-split-desk').waitFor()
  const dirText = await disp.locator('.ia-director-bar').innerText()
  assert.ok(!dirText.includes('Reset normal fixture'), 'DemoDirector showed stale step 1 during live breach: ' + dirText)
  await snap(disp, 'dispatch-1366-split-director')
  report.adversarial.push('DemoDirector synced to live v5 breach state (not stuck at 1/6)')

  // Family link active (under_review -> amber badge + filled dot)
  await disp.getByRole('button', { name: 'Create family link', exact: true }).click()
  const famHref = await disp.locator('a[href^="?token="]').first().getAttribute('href')
  const fam = await ctx.newPage()
  attach(fam)
  await fam.setViewportSize({ width: 390, height: 844 })
  await fam.goto(base + famHref)
  await fam.getByText('Destination under review').waitFor()
  const famBadgeCls = await fam.locator('.ia-family-status .ia-band').getAttribute('class')
  assert.ok(famBadgeCls?.includes('ia-band-warn'), 'Family under_review should be amber: ' + famBadgeCls)
  await snap(fam, 'family-390-under-review')
  report.adversarial.push('Family under_review renders amber badge without fake frozen state')

  // Audit & Claims drawer (scroll into view so screenshot shows actual drawer!)
  await disp.getByRole('button', { name: /Audit \(/ }).click()
  const drawer = disp.locator('.ia-drawer')
  await drawer.waitFor()
  await drawer.scrollIntoViewIfNeeded()
  await wait(250)
  await snap(disp, 'dispatch-1366-audit')
  await drawer.getByRole('button', { name: /Claims/i }).first().click()
  await wait(250)
  await snap(disp, 'dispatch-1366-claims')
  await drawer.getByRole('button', { name: 'Close', exact: true }).click()
  await disp.evaluate(() => window.scrollTo(0, 0))

  // Decline B -> Approve C -> Accept C (+7 min RECOVERED)
  await deskB.getByRole('button', { name: 'Decline', exact: true }).click()
  await wait(350)
  await disp.getByRole('button', { name: 'Approve C', exact: true }).first().click()
  const deskC = await ctx.newPage()
  attach(deskC)
  await deskC.goto(base + '?role=desk&facility=C')
  await deskC.getByRole('button', { name: 'Accept through 17:25', exact: true }).click()
  await disp.getByText('+7 min').first().waitFor()
  await wait(450)
  await snap(disp, 'dispatch-1366-recovered')

  // 4. Driver 390x844 + GPS inside & outside
  const drv = await ctx.newPage()
  attach(drv)
  await drv.setViewportSize({ width: 390, height: 844 })
  await drv.goto(base + '?role=driver')
  await drv.locator('.ia-driver-signals').waitFor()
  await checkOverflow(drv, 'driver', 390, 844)
  await snap(drv, 'driver-390-sim')
  await drv.getByRole('button', { name: 'Enable Device GPS', exact: true }).click()
  await drv.getByText(/19\.0650, 72\.8780/).waitFor()
  await wait(300)
  await snap(drv, 'driver-390-gps-inside')
  await ctx.setGeolocation({ latitude: 28.6139, longitude: 77.209, accuracy: 30 })
  await drv.getByText(/Outside simulated coverage/).first().waitFor()
  await snap(drv, 'driver-390-gps-outside')

  // 5. Crew Tablet 768x1024 (Status milestones lit, Needs 6 groups)
  const crew = await ctx.newPage()
  attach(crew)
  await crew.setViewportSize({ width: 768, height: 1024 })
  await crew.goto(base + '?role=crew')
  await crew.getByRole('tab', { name: 'Status' }).waitFor()
  await checkOverflow(crew, 'crew', 768, 1024)
  await snap(crew, 'crew-768-status-accepted')
  await crew.getByRole('tab', { name: 'Needs' }).click()
  await wait(250)
  await snap(crew, 'crew-768-needs')

  assert.equal(report.externalRequests.length, 0, 'External requests: ' + report.externalRequests.join(','))
  assert.equal(report.pageErrors.length, 0, 'Page errors: ' + report.pageErrors.join(','))
  assert.equal(report.consoleErrors.length, 0, 'Console errors: ' + report.consoleErrors.join(','))

  writeFileSync(join(process.cwd(), 'artifacts', 'audit', 'qa-v2-report.json'), JSON.stringify(report, null, 2))
  console.log('QA_V2_OK', JSON.stringify({
    screenshots: report.screenshots.length,
    foldChecks: report.foldChecks,
    overflowMax: Math.max(...report.overflowChecks.map((x) => x.overflow)),
    adversarial: report.adversarial.length,
  }))
} finally {
  if (browser) await browser.close()
  child.kill()
  await wait(300)
  try { rmSync(dir, { recursive: true, force: true }) } catch {}
}
