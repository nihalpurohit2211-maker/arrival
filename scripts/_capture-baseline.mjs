import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import { mkdirSync } from 'node:fs'

const SHOT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'artifacts', 'arrival-release', 'baseline')
mkdirSync(SHOT_DIR, { recursive: true })

const server = createServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const port = server.address().port
server.close()
const base = 'http://127.0.0.1:' + port + '/'
const dir = mkdtempSync(join(tmpdir(), 'arrival-baseline-'))
const child = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)],
  { env: { ...process.env, AW_DB: join(dir, 'temp.sqlite') }, stdio: 'inherit' },
)
let browser
try {
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw Error('Server exited')
    if (await fetch(base + 'api?role=dispatch').then((r) => r.ok, () => false)) break
    await wait(250)
  }
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  const errors = []
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)))
  async function open(query) {
    const p = await ctx.newPage()
    p.setDefaultTimeout(18000)
    await p.goto(base + query)
    return p
  }
  const shot = async (p, name) => {
    await p.screenshot({ path: join(SHOT_DIR, name + '.png'), fullPage: true })
    console.log('SHOT', name)
  }

  // Home
  const home = await open('/')
  await shot(home, '01-home')
  await home.close()

  // Dispatch fresh
  const d = await open('?role=dispatch')
  await shot(d, '02-dispatch-fresh')
  await d.close()

  // Desk B fresh (no alert yet)
  const b = await open('?role=desk&facility=B')
  await shot(b, '03-desk-B-fresh')
  await b.close()

  // Crew fresh
  const crew = await open('?role=crew')
  await shot(crew, '04-crew-fresh')
  await crew.close()

  // Driver fresh
  const driver = await open('?role=driver')
  await shot(driver, '05-driver-fresh')
  await driver.close()

  // Simulation fresh
  const sim = await open('?role=simulation')
  await shot(sim, '06-simulation-fresh')
  await sim.close()

  // Family link
  const d2 = await open('?role=dispatch')
  await d2.getByRole('button', { name: 'Create family link' }).click()
  await d2.waitForTimeout(1000)
  const link = await d2.locator('a[href^="?token="]').getAttribute('href')
  await d2.close()
  const fam = await open(link)
  await shot(fam, '07-family-link')
  await fam.close()

  // Mobile views (390x844)
  const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const mhome = await mobileCtx.newPage()
  await mhome.goto(base + '/')
  await mhome.screenshot({ path: join(SHOT_DIR, '08-mobile-home.png'), fullPage: true })
  await mhome.close()
  const md = await mobileCtx.newPage()
  await md.goto(base + '?role=dispatch')
  await md.screenshot({ path: join(SHOT_DIR, '09-mobile-dispatch.png'), fullPage: true })
  await md.close()
  await mobileCtx.close()

  console.log('BASELINE SHOTS DONE. Errors:', errors.length)
  if (errors.length) console.log(errors)
} finally {
  await browser?.close()
  if (child.exitCode === null) {
    const end = once(child, 'exit')
    child.kill()
    await end
  }
  rmSync(dir, { recursive: true, force: true })
}
