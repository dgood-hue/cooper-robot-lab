const CACHE_NAME = 'cooper-robot-lab-v2'
const APP_SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png']

function extractAssetPaths(htmlText) {
  const assets = new Set()
  const pattern = /(?:src|href)=["'](\/assets\/[^"']+)["']/g
  let match = pattern.exec(htmlText)
  while (match) {
    assets.add(match[1])
    match = pattern.exec(htmlText)
  }
  return Array.from(assets)
}

async function getBuiltAssetPaths() {
  try {
    const response = await fetch('/index.html', { cache: 'no-store' })
    if (!response.ok) return []
    const htmlText = await response.text()
    return extractAssetPaths(htmlText)
  } catch (_error) {
    return []
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(APP_SHELL)
      const assetPaths = await getBuiltAssetPaths()
      if (assetPaths.length > 0) {
        await cache.addAll(assetPaths)
      }
    })
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return

  const requestUrl = new URL(event.request.url)
  if (requestUrl.origin !== self.location.origin) return

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse

      return fetch(event.request).then((networkResponse) => {
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
          return networkResponse
        }

        const responseClone = networkResponse.clone()
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseClone)
        })

        return networkResponse
      })
    })
  )
})
