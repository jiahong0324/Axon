import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || ''
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

const ALLOWED_PUSH_EXACT_HOSTS = new Set([
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com'
])

const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.push.apple.com',
  '.notify.windows.com',
  '.push.services.mozilla.com',
  '.push.samsungosp.com'
]

export const PUSH_REQUEST_TIMEOUT_MS = 5000
export const MAX_PUSH_SUBSCRIPTIONS_PER_USER = 10

const memoryRateLimits = new Map()

export function getServiceSupabase() {
  if (!supabaseUrl || !serviceRoleKey) {
    return null
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  })
}

export function extractBearerToken(req) {
  const authHeader = req.headers?.authorization || ''
  return authHeader.replace(/^Bearer\s+/i, '').trim()
}

export async function authenticateActiveUser(adminSupabase, req, { requireManager = false } = {}) {
  if (!adminSupabase) {
    return { status: 500, error: 'Server authentication credentials are not configured' }
  }

  const token = extractBearerToken(req)
  if (!token) {
    return { status: 401, error: 'Missing authorization token' }
  }

  const { data: { user: caller }, error: authErr } = await adminSupabase.auth.getUser(token)
  if (authErr || !caller) {
    return { status: 401, error: 'Unauthorized caller session' }
  }

  const { data: profile, error: profileErr } = await adminSupabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', caller.id)
    .maybeSingle()

  if (profileErr) {
    return { status: 500, error: 'Failed to verify account status' }
  }

  if (profile?.is_active === false) {
    return { status: 403, error: 'Account has been deactivated' }
  }

  const role = profile?.role || 'student'
  if (requireManager && role !== 'manager') {
    return { status: 403, error: 'Forbidden: manager privilege required' }
  }

  return { user: caller, profile, role }
}

export function isValidPushEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length === 0 || endpoint.length > 2048) {
    return false
  }
  try {
    const parsed = new URL(endpoint)
    if (parsed.protocol !== 'https:') return false
    if (parsed.username || parsed.password) return false
    if (parsed.port && parsed.port !== '443') return false

    const host = parsed.hostname.toLowerCase().replace(/\.$/, '')
    if (!host || host.includes('[') || host.includes(']') || host.includes(':')) {
      return false
    }

    if (ALLOWED_PUSH_EXACT_HOSTS.has(host)) return true

    for (const suffix of ALLOWED_PUSH_HOST_SUFFIXES) {
      if (host.endsWith(suffix) && host.length > suffix.length) {
        const prefix = host.slice(0, -suffix.length)
        if (/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(prefix)) {
          return true
        }
      }
    }

    return false
  } catch {
    return false
  }
}

export function isValidPushSubscription(subscription) {
  if (!subscription || typeof subscription !== 'object' || Array.isArray(subscription)) {
    return false
  }
  if (!isValidPushEndpoint(subscription.endpoint)) {
    return false
  }
  const keys = subscription.keys
  if (!keys || typeof keys !== 'object') {
    return false
  }
  if (
    typeof keys.p256dh !== 'string' ||
    keys.p256dh.length < 16 ||
    keys.p256dh.length > 256 ||
    typeof keys.auth !== 'string' ||
    keys.auth.length < 8 ||
    keys.auth.length > 128
  ) {
    return false
  }
  return true
}

function checkMemoryRateLimit(bucket, limit, windowSeconds) {
  const now = Date.now()
  const windowMs = windowSeconds * 1000
  const entry = memoryRateLimits.get(bucket)
  if (!entry || now >= entry.resetAt) {
    memoryRateLimits.set(bucket, { count: 1, resetAt: now + windowMs })
    return true
  }
  if (entry.count >= limit) return false
  entry.count += 1
  return true
}

export async function checkPersistentRateLimit(adminSupabase, bucket, limit, windowSeconds) {
  if (adminSupabase) {
    try {
      const { data, error } = await adminSupabase.rpc('check_api_rate_limit', {
        p_bucket: bucket,
        p_limit: limit,
        p_window_seconds: windowSeconds
      })
      if (!error && typeof data === 'boolean') {
        return data
      }
    } catch (_) {
      // Fallback below if migration has not been applied yet
    }
  }
  return checkMemoryRateLimit(bucket, limit, windowSeconds)
}
