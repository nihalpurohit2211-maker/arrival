// Cache only the read-only shell. No API, token, user input or live page enters Cache Storage.
const cacheName = 'arrival-mobile-shell-v2'
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      await cache.add(new Request('/offline.html', { cache: 'reload' }))
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.mode !== 'navigate' || req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || url.pathname !== '/' || url.searchParams.has('token'))
    return
  if (!['crew', 'driver'].includes(url.searchParams.get('role'))) return
  e.respondWith(
    fetch(req).catch(async () => {
      const cached = await (await caches.open(cacheName)).match('/offline.html')
      return cached || new Response('Offline. Contact dispatch.', { status: 503 })
    }),
  )
})
