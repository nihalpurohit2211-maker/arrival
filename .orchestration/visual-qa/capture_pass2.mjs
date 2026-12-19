import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

const PORT = 3199
const BASE = `http://127.0.0.1:${PORT}/`
const SHOTS_DIR = join(process.cwd(), 'evidence', 'night')
const METRICS_PATH = join(process.cwd(), '.orchestration', 'visual-qa', 'pass2_metrics.json')

mkdirSync(SHOTS_DIR, { recursive: true })
const tempDir = mkdtempSync(join(tmpdir(), 'aw-vis-p2-'))
const dbPath = join(tempDir, 'aw_visual_p2.sqlite')

const child = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(PORT)],
  {
    env: { ...process.env, AW_DB: dbPath },
    stdio: ['ignore', 'pipe', 'pipe'],
  },
)

let serverLogs = ''
child.stdout.on('data', (d) => { serverLogs += d.toString() })
child.stderr.on('data', (d) => { serverLogs += d.toString() })

let browser
const metrics = {
  port: PORT,
  dbPath,
  captures: [],
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
}

async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early with code ${child.exitCode}:\n${serverLogs}`)
    }
    try {
      const res = await fetch(BASE + 'api?role=dispatch')
      if (res.ok) return
    } catch {
      // retry
    }
    await wait(250)
  }
  throw new Error('Timed out waiting for Next.js server on port ' + PORT)
}

async function measureAndShot(page, name, width, height, opts = {}) {
  await page.setViewportSize({ width, height })
  await wait(opts.waitMs ?? 700)

  const info = await page.evaluate(() => {
    const docEl = document.documentElement
    const bodyText = document.body?.innerText || ''
    const rawCodes = Array.from(
      new Set(
        (bodyText.match(/\b(icu_bed|ct_scan|cath_lab|trauma_bay|blood_bank|stroke_unit|burn_unit|ventilator|ot_suite|neuro_icu|pediatric_icu)\b/g) || []),
      ),
    )

    const mapEl = document.querySelector('.leaflet-container, [class*="mapFrame"], [class*="mapWrap"], [data-testid="route-map"]')
    const mapRect = mapEl ? mapEl.getBoundingClientRect() : null
    const hasLeaflet = Boolean(document.querySelector('.leaflet-container'))
    const hasTiles = document.querySelectorAll('.leaflet-tile-loaded, .leaflet-tile').length
    const svgPaths = document.querySelectorAll('.leaflet-container svg path').length
    const leafletMarkers = document.querySelectorAll('.leaflet-marker-icon, .leaflet-div-icon').length
    const tileSampleUrls = Array.from(document.querySelectorAll('.leaflet-tile')).slice(0, 2).map((t) => t.getAttribute('src') || '')

    const activeTabEl = document.querySelector('.subnav-tab.is-active')
    const activeTabStyle = activeTabEl
      ? (() => {
          const st = window.getComputedStyle(activeTabEl)
          return {
            text: (activeTabEl.textContent || '').trim(),
            color: st.color,
            backgroundColor: st.backgroundColor,
          }
        })()
      : null

    const smallTouchTargets = []
    const interactive = document.querySelectorAll('button, a, [role="tab"], [role="button"], input[type="checkbox"], input[type="radio"], select')
    for (const el of interactive) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      const style = window.getComputedStyle(el)
      if (style.visibility === 'hidden' || style.display === 'none') continue
      if (r.height < 44 || r.width < 44) {
        smallTouchTargets.push({
          tag: el.tagName.toLowerCase(),
          text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40),
          w: Math.round(r.width),
          h: Math.round(r.height),
        })
      }
    }

    const clippedElements = []
    for (const el of document.querySelectorAll('button, [role="tab"], h1, h2, h3')) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      if (el.scrollWidth > el.clientWidth + 2) {
        clippedElements.push({
          tag: el.tagName.toLowerCase(),
          text: (el.textContent || '').trim().slice(0, 40),
          scrollW: el.scrollWidth,
          clientW: el.clientWidth,
        })
      }
    }

    const clippedTables = []
    for (const tbl of document.querySelectorAll('table')) {
      const wrap = tbl.parentElement
      if (tbl.scrollWidth > tbl.clientWidth + 2 && (!wrap || window.getComputedStyle(wrap).overflowX === 'visible')) {
        clippedTables.push({ scrollW: tbl.scrollWidth, clientW: tbl.clientWidth })
      }
    }

    const overflowPx = docEl.scrollWidth - window.innerWidth

    const scrollContainers = []
    for (const el of document.querySelectorAll('*')) {
      const st = window.getComputedStyle(el)
      if ((st.overflowY === 'auto' || st.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 8) {
        scrollContainers.push({
          tag: el.tagName.toLowerCase(),
          cls: (el.className && typeof el.className === 'string') ? el.className.slice(0, 50) : '',
          clientH: el.clientHeight,
          scrollH: el.scrollHeight,
        })
      }
    }

    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollWidth: docEl.scrollWidth,
      scrollHeight: docEl.scrollHeight,
      overflowPx,
      hasLeaflet,
      hasTiles,
      svgPaths,
      leafletMarkers,
      tileSampleUrls,
      activeTabStyle,
      mapHeight: mapRect ? Math.round(mapRect.height) : null,
      mapWidth: mapRect ? Math.round(mapRect.width) : null,
      rawCodes,
      smallTouchTargetCount: smallTouchTargets.length,
      smallTouchTargets: smallTouchTargets.slice(0, 12),
      clippedCount: clippedElements.length,
      clippedElements: clippedElements.slice(0, 8),
      clippedTables,
      scrollContainerCount: scrollContainers.length,
      scrollContainers: scrollContainers.slice(0, 8),
    }
  })

  const outPath = join(SHOTS_DIR, `${name}.png`)
  await page.screenshot({ path: outPath, fullPage: Boolean(opts.fullPage) })
  metrics.captures.push({ name, viewport: `${width}x${height}`, fullPage: Boolean(opts.fullPage), ...info })
  console.log(`Captured ${name}.png (${width}x${height}) | overflow=${info.overflowPx}px | mapH=${info.mapHeight} | svgPaths=${info.svgPaths} | markers=${info.leafletMarkers} | smallTargets=${info.smallTouchTargetCount} | scrollContainers=${info.scrollContainerCount}`)
}

async function clickPostButton(page, name) {
  const btn = page.getByRole('button', { name, exact: true }).first()
  await btn.waitFor({ state: 'visible' })
  const resPromise = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/api'))
  await btn.click()
  const res = await resPromise
  if (res.status() !== 200) {
    throw new Error(`POST ${name} failed with ${res.status()}: ${await res.text()}`)
  }
}

try {
  await waitForServer()
  const candidatePaths = [
    process.env.CHROMIUM_PATH,
    join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium_headless_shell-1248', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean)
  const executablePath = candidatePaths.find((p) => existsSync(p))
  browser = await chromium.launch({ executablePath })
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })

  ctx.on('page', (p) => {
    p.on('console', (msg) => {
      if (msg.type() === 'error') {
        metrics.consoleErrors.push({ url: p.url(), text: msg.text() })
      }
    })
    p.on('pageerror', (err) => {
      metrics.pageErrors.push({ url: p.url(), message: err.message })
    })
    p.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('tile.openstreetmap.org')) {
        metrics.failedRequests.push({ url: res.url(), status: res.status() })
      }
    })
  })

  const open = async (query) => {
    const p = await ctx.newPage()
    p.setDefaultTimeout(15000)
    await p.goto(BASE + query, { waitUntil: 'domcontentloaded' })
    await p.locator('header, .family-shell, main').first().waitFor()
    await wait(800)
    return p
  }

  // 1. Initial state across 1920x1080, 1440x900, 1366x768
  const dispatch = await open('?role=dispatch')
  await dispatch.locator('header').getByText(/v1$/).waitFor()
  await measureAndShot(dispatch, 'p2-command-1920x1080-initial', 1920, 1080)
  await measureAndShot(dispatch, 'p2-command-1440x900-initial', 1440, 900)
  await measureAndShot(dispatch, 'p2-command-1366x768-initial', 1366, 768)

  // 2. Dispatch sub-sections at 1366x768
  await dispatch.getByRole('tab', { name: /^Incidents/ }).click()
  await measureAndShot(dispatch, 'p2-incidents-1366x768', 1366, 768, { fullPage: true })

  await dispatch.getByRole('tab', { name: /^Hospital network/ }).click()
  await measureAndShot(dispatch, 'p2-network-1366x768', 1366, 768, { fullPage: true })

  await dispatch.getByRole('tab', { name: /^Fleet/ }).click()
  await measureAndShot(dispatch, 'p2-fleet-1366x768', 1366, 768, { fullPage: true })

  await dispatch.getByRole('tab', { name: /^Audit/ }).click()
  await measureAndShot(dispatch, 'p2-audit-1366x768', 1366, 768, { fullPage: true })

  await dispatch.getByRole('tab', { name: 'Command centre' }).click()

  // 3. Empty Receiving Desk (facility A before any approval)
  const deskEmpty = await open('?role=desk&facility=A')
  await measureAndShot(deskEmpty, 'p2-desk-empty-1366x768', 1366, 768)

  // 4. Simulation Lab & Performance Lab at 1366x768
  const sim = await open('?role=simulation')
  await measureAndShot(sim, 'p2-simulation-1366x768', 1366, 768, { fullPage: true })

  const perfTab = sim.getByRole('tab', { name: /Performance/i })
  await perfTab.click()
  await wait(800)
  await measureAndShot(sim, 'p2-performance-1366x768', 1366, 768, { fullPage: true })
  await sim.getByRole('tab', { name: /Simulation/i }).click()

  // 5. Accepted state (+3 min): Approve B -> Desk B Acknowledge Receipt -> Accept through 17:16
  await clickPostButton(dispatch, 'Approve & Pre-Alert (B)')
  const deskB = await open('?role=desk&facility=B')
  await clickPostButton(deskB, 'Acknowledge Receipt')
  await clickPostButton(deskB, 'Accept through 17:16')
  await dispatch.getByText('+3 min', { exact: true }).first().waitFor()
  await measureAndShot(dispatch, 'p2-command-1366x768-accepted', 1366, 768)
  await measureAndShot(deskB, 'p2-desk-active-1366x768', 1366, 768)
  await measureAndShot(deskB, 'p2-desk-mobile-390x844', 390, 844, { fullPage: true })

  // 6. Breached state (-5 min): Flood at 17:04
  await clickPostButton(sim, 'Flood at 17:04')
  await dispatch.getByText('−5 min', { exact: true }).first().waitFor()
  await measureAndShot(dispatch, 'p2-command-1366x768-breached', 1366, 768)

  // 7. Recovered state (+7 min): Desk B Decline -> Approve C -> Desk C Accept through 17:25
  await clickPostButton(deskB, 'Decline')
  await dispatch.locator('header').getByText(/v6$/).waitFor()
  await clickPostButton(dispatch, /^(Approve|Switch) & Pre-Alert \(C\)$/)
  const deskC = await open('?role=desk&facility=C')
  await clickPostButton(deskC, 'Accept through 17:25')
  await dispatch.getByText('+7 min', { exact: true }).first().waitFor()
  await measureAndShot(dispatch, 'p2-command-1366x768-recovered', 1366, 768)

  // 8. Schematic fallback state on Command Centre
  const schematicBtn = dispatch.getByRole('button', { name: 'Schematic', exact: true })
  if (await schematicBtn.count()) {
    await schematicBtn.click()
    await measureAndShot(dispatch, 'p2-command-1366x768-schematic', 1366, 768)
    await dispatch.getByRole('button', { name: 'Geographic', exact: true }).click().catch(() => {})
  }

  // 9. Family link & Mobile Viewports (390x844 & 320x568)
  await dispatch.getByRole('tab', { name: /Case Controls & Family/i }).click()
  await clickPostButton(dispatch, 'Create family link')
  const familyHref = await dispatch.locator('a[href^="?token="]').getAttribute('href')
  const family = await open(familyHref)
  await measureAndShot(family, 'p2-family-390x844', 390, 844, { fullPage: true })
  await measureAndShot(family, 'p2-family-320x568', 320, 568, { fullPage: true })

  const crew = await open('?role=crew')
  await measureAndShot(crew, 'p2-crew-390x844', 390, 844, { fullPage: true })
  await measureAndShot(crew, 'p2-crew-320x568', 320, 568, { fullPage: true })

  const driver = await open('?role=driver')
  await measureAndShot(driver, 'p2-driver-390x844', 390, 844, { fullPage: true })
  await measureAndShot(driver, 'p2-driver-320x568', 320, 568, { fullPage: true })

  // 10. Offline state on Driver (390x844)
  await driver.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 10000 }).catch(() => {})
  await ctx.setOffline(true)
  const reportBtn = driver.getByRole('button', { name: /Report at/ }).first()
  if (await reportBtn.count()) {
    await reportBtn.click()
    await wait(500)
  }
  await measureAndShot(driver, 'p2-driver-offline-390x844', 390, 844, { fullPage: true })
  await ctx.setOffline(false)

  writeFileSync(METRICS_PATH, JSON.stringify(metrics, null, 2))
  console.log('Saved metrics to', METRICS_PATH)
} finally {
  if (browser) await browser.close().catch(() => {})
  child.kill()
  await wait(300)
  rmSync(tempDir, { recursive: true, force: true })
}
