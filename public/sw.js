const CACHE_NAME = 'axon-v34-pwa-cache'
const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/icons/logo.png',
  '/icons/logo-colored.png',
  '/icons/badge.png',
  '/icons/icon-192.png'
]

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(STATIC_ASSETS.map(url => cache.add(url)))
    )
  )
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return

  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  const isHtml =
    event.request.mode === 'navigate' ||
    event.request.headers.get('accept')?.includes('text/html')

  if (isHtml) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          if (response.ok && response.type === 'basic') {
            const clone = response.clone()
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone))
          }
          return response
        })
        .catch(() => caches.match(event.request).then(cached => cached || caches.match('/')))
    )
    return
  }

  const isCacheableStatic =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.json' ||
    url.pathname === '/favicon.ico' ||
    url.pathname === '/favicon.svg'

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached
      return fetch(event.request)
        .then(response => {
          if (isCacheableStatic && response.ok && response.type === 'basic') {
            const clone = response.clone()
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone))
          }
          return response
        })
        .catch(() => new Response('', { status: 503, statusText: 'Offline' }))
    })
  )
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const rawData = event.notification.data || {}
  const targetUrl = typeof rawData === 'string' ? rawData : rawData.url || '/home'
  const announcementId = typeof rawData === 'object' ? rawData.announcement_id : null

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async clientList => {
      const targetAbsolute = new URL(targetUrl, self.location.origin)

      for (const client of clientList) {
        if (!('focus' in client)) continue

        if (announcementId && 'postMessage' in client) {
          // If the app is already open on a protected route, open the announcement drawer in place
          // without forcing a full-page reload that drops postMessage state.
          const currentPath = new URL(client.url).pathname
          const isAuthProtectedRoute =
            currentPath.startsWith('/home') ||
            currentPath.startsWith('/timetable') ||
            currentPath.startsWith('/health') ||
            currentPath.startsWith('/exercise') ||
            currentPath.startsWith('/assignments') ||
            currentPath.startsWith('/exams') ||
            currentPath.startsWith('/results') ||
            currentPath.startsWith('/ai-helper') ||
            currentPath.startsWith('/reminders') ||
            currentPath.startsWith('/settings')

          if (isAuthProtectedRoute) {
            client.postMessage({
              type: 'OPEN_ANNOUNCEMENT',
              announcementId
            })
            return client.focus()
          }
        }

        if ('navigate' in client && client.url !== targetAbsolute.href) {
          const navigated = await client.navigate(targetAbsolute.href).catch(() => null)
          return navigated ? navigated.focus() : client.focus()
        }
        return client.focus()
      }

      if (clients.openWindow) {
        return clients.openWindow(targetAbsolute.href)
      }
    })
  )
})

self.addEventListener('push', event => {
  let data = { title: 'Axon Notification', body: 'You have an update!' }

  try {
    data = event.data ? { ...data, ...event.data.json() } : data
  } catch {
    data = { ...data, body: event.data ? event.data.text() : data.body }
  }

  const announcementId = data.announcement_id || null
  const targetUrl = data.url || (announcementId ? `/home?open_announcement=${announcementId}` : '/home')

  // The server persists an event id, and this unique tag ensures Android treats
  // each arrival as a brand-new notification instead of a silent text update.
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icons/logo-colored.png',
      badge: '/icons/badge.png',
      vibrate: data.vibrate || [200, 100, 200],
      data: {
        url: targetUrl,
        announcement_id: announcementId
      },
      tag: `${data.id || 'axon'}_${Date.now()}`,
      renotify: true
    })
  )
})

self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil(
    (async () => {
      try {
        const options = event.oldSubscription?.options
        if (options?.applicationServerKey) {
          await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: options.applicationServerKey
          })
        }
      } catch (err) {
        console.warn('Automatic push resubscribe in SW failed:', err)
      }

      const clientList = await clients.matchAll({ type: 'window', includeUncontrolled: true })
      clientList.forEach(client => {
        if ('postMessage' in client) {
          client.postMessage({ type: 'PUSH_SUBSCRIPTION_CHANGED' })
        }
      })
    })()
  )
})
