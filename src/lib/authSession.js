import { supabase } from './supabase'

let cachedSession = null
let inFlightSessionPromise = null
let authListenerInitialized = false

function ensureAuthListener() {
  if (authListenerInitialized || typeof window === 'undefined') return
  authListenerInitialized = true
  try {
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        cachedSession = null
      } else if (session) {
        cachedSession = session
      }
    })
  } catch {
    // Ignore listener setup errors in non-browser/test environments.
  }
}

function isSessionFresh(session) {
  if (!session?.user) return false
  if (!session.expires_at) return true
  // Refresh if within 30 seconds of expiry
  return session.expires_at * 1000 > Date.now() + 30_000
}

export function setCachedSession(session) {
  cachedSession = session || null
}

export function clearCachedSession() {
  cachedSession = null
}

/**
 * Fast, deduplicated session lookup.
 * Uses in-memory cache synced with onAuthStateChange, falling back to supabase.auth.getSession().
 */
export async function getCurrentSession({ forceRefresh = false } = {}) {
  ensureAuthListener()

  if (!forceRefresh && isSessionFresh(cachedSession)) {
    return cachedSession
  }

  if (!forceRefresh && inFlightSessionPromise) {
    return inFlightSessionPromise
  }

  const promise = (async () => {
    try {
      const { data } = await supabase.auth.getSession()
      const session = data?.session || null
      cachedSession = session
      return session
    } catch {
      return cachedSession
    } finally {
      if (inFlightSessionPromise === promise) {
        inFlightSessionPromise = null
      }
    }
  })()

  inFlightSessionPromise = promise
  return promise
}

/**
 * Fast current user lookup that avoids redundant /auth/v1/user network round-trips.
 * Pass { forceRemote: true } only when fresh server-verified user metadata is explicitly required.
 */
export async function getCurrentUser({ forceRemote = false } = {}) {
  if (forceRemote) {
    try {
      const { data } = await supabase.auth.getUser()
      if (data?.user && cachedSession) {
        cachedSession = { ...cachedSession, user: data.user }
      }
      return data?.user || null
    } catch {
      return cachedSession?.user || null
    }
  }

  const session = await getCurrentSession()
  return session?.user || null
}
