// Isolated, ephemeral origin. Exercise the actual service worker and IndexedDB in Chromium.
// The HTTP fixture presents a minimal mobile client, deliberately independent of Next.js.
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const js = stripTypeScriptTypes(readFileSync('src/offline.ts', 'utf8'))
const server = createServer((req, res) => {
  if (req.url === '/sw.js' || req.url === '/offline.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' })
    res.end(req.url === '/sw.js' ? readFileSync('public/sw.js') : js)
  } else if (req.url === '/api') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ caseId: 'aw02', version: 4 }))
  } else {
    res.writeHead(200, { 'content-type': 'text/html' })
    res.end(req.url === '/offline.html' ? readFileSync('public/offline.html') : '<h1>Connected</h1>')
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  })
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  await page.goto('http://127.0.0.1:' + server.address().port + '/?role=driver&caseId=aw02')
  await page.evaluate(async () => {
    const { cacheView, enqueue } = await import('/offline.js')
    await navigator.serviceWorker.register('/sw.js')
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
      )
    const common = { role: 'driver', caseId: 'aw02', version: 3, epoch: 'one' }
    await cacheView(
      { ...common, journey: 'enroute', destination: 'B', route: { path: ['K', 'J', 'B'] } },
      'driver',
      'aw02',
    )
    await enqueue({ ...common, key: 'move1', type: 'position', position: 'J' })
  })
  await context.setOffline(true)
  await page.reload()
  await page.getByText('Pending updates · 1').waitFor()
  assert.match(await page.locator('#card').innerText(), /Kurla → Kurla Jct → B · Sion/)
  await context.setOffline(false)
  await page.getByText('Connected').waitFor()
  const result = await page.evaluate(async () => (await import('/offline.js')).replay('driver', 'aw02'))
  assert.deepEqual(result, { pending: 0 })
  console.log(
    'Chromium passed offline shell, route, pending count, automatic reconnect and replay to HTTP fixture',
  )
} finally {
  await browser?.close()
  server.close()
}
