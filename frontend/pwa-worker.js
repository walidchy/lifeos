self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(
    PUBLIC_FILES.map(path => new Request(path, { credentials: 'omit', cache: 'reload' })),
  )))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith('lifeos-static-') && name !== CACHE_NAME).map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (event.data === 'activate-lifeos-update') event.waitUntil(self.skipWaiting())
})

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || /^\/(?:api|sanctum)(?:\/|$)/.test(url.pathname)) return
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(async () => {
      const cache = await caches.open(CACHE_NAME)
      return await cache.match('/offline.html') ?? new Response('LifeOS is offline. Reconnect and try again.', { status: 503 })
    }))
  } else if (!url.search && STATIC_FILES.has(url.pathname)) {
    event.respondWith(staticAsset(event.request))
  }
})

async function staticAsset(request) {
  const cache = await caches.open(CACHE_NAME)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request, { credentials: 'omit' })
  const mime = response.headers.get('content-type') ?? ''
  if (response.ok && !response.redirected && /^(?:text\/css|(?:text|application)\/(?:java|ecma)script|font\/|image\/)/i.test(mime)) {
    await cache.put(request, response.clone()).catch(() => undefined)
  }
  return response
}
