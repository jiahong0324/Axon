import { lazy } from 'react'

const RELOAD_GUARD_KEY = 'axon_chunk_reload_ts'
const RELOAD_COOLDOWN_MS = 15_000

export function isChunkLoadError(error) {
  const msg = String(error?.message || error || '').toLowerCase()
  const name = String(error?.name || '').toLowerCase()
  return (
    name.includes('chunkloaderror') ||
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('loading chunk') ||
    msg.includes('unable to preload css')
  )
}

export function attemptChunkRecovery() {
  if (typeof window === 'undefined') return false
  try {
    const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || '0')
    const now = Date.now()
    if (now - last < RELOAD_COOLDOWN_MS) {
      return false
    }
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(now))
  } catch {
    // Even if sessionStorage is unavailable, still attempt a single reload.
  }
  window.location.reload()
  return true
}

export function lazyWithRetry(importer) {
  return lazy(() =>
    importer().catch(error => {
      if (isChunkLoadError(error) && attemptChunkRecovery()) {
        // Keep Suspense pending while browser reloads fresh index.html
        return new Promise(() => {})
      }
      throw error
    })
  )
}
