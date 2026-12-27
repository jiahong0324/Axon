import { describe, expect, it, vi } from 'vitest'
import {
  authenticateActiveUser,
  checkPersistentRateLimit,
  isValidPushEndpoint,
  isValidPushSubscription
} from '../../../api/_security.js'

describe('api/_security Web Push endpoint allowlist', () => {
  it('accepts official browser Web Push endpoints', () => {
    expect(isValidPushEndpoint('https://fcm.googleapis.com/fcm/send/abc123')).toBe(true)
    expect(isValidPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/xyz')).toBe(true)
    expect(isValidPushEndpoint('https://web.push.apple.com/QABCD1234')).toBe(true)
    expect(isValidPushEndpoint('https://wns2-sg2p.notify.windows.com/w/?token=123')).toBe(true)
    expect(isValidPushEndpoint('https://ap1.push.samsungosp.com/v1/send/abc')).toBe(true)
  })

  it('rejects arbitrary external hosts, IPv6/IPv4 loopback, metadata IPs, non-HTTPS, credentials, and non-443 ports', () => {
    expect(isValidPushEndpoint('https://evil.example/hook')).toBe(false)
    expect(isValidPushEndpoint('https://fcm.googleapis.com.evil.example/send')).toBe(false)
    expect(isValidPushEndpoint('https://evilpush.apple.com/send')).toBe(false)
    expect(isValidPushEndpoint('https://[::1]/')).toBe(false)
    expect(isValidPushEndpoint('https://[::ffff:127.0.0.1]/')).toBe(false)
    expect(isValidPushEndpoint('https://127.0.0.1/')).toBe(false)
    expect(isValidPushEndpoint('https://169.254.169.254/latest/meta-data/')).toBe(false)
    expect(isValidPushEndpoint('http://fcm.googleapis.com/fcm/send/abc')).toBe(false)
    expect(isValidPushEndpoint('https://user:pass@fcm.googleapis.com/fcm/send/abc')).toBe(false)
    expect(isValidPushEndpoint('https://fcm.googleapis.com:8443/fcm/send/abc')).toBe(false)
    expect(isValidPushEndpoint('')).toBe(false)
  })

  it('validates push subscription keys alongside endpoint', () => {
    expect(
      isValidPushSubscription({
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
        keys: {
          p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
          auth: 'tBHItJI5svbpez7KI4CCXg'
        }
      })
    ).toBe(true)

    expect(
      isValidPushSubscription({
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
        keys: { p256dh: 'short', auth: 'x' }
      })
    ).toBe(false)
  })
})

describe('api/_security authenticateActiveUser & checkPersistentRateLimit', () => {
  function mockSupabase({ user, profile, rpcResult }) {
    return {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user }, error: user ? null : new Error('invalid') })
      },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: profile, error: null })
          })
        })
      }),
      rpc: vi.fn().mockResolvedValue(rpcResult ?? { data: true, error: null })
    }
  }

  it('rejects deactivated users and deactivated managers', async () => {
    const sb = mockSupabase({
      user: { id: 'u1', email: 'mgr@example.com' },
      profile: { role: 'manager', is_active: false }
    })
    const res = await authenticateActiveUser(sb, { headers: { authorization: 'Bearer tok' } }, { requireManager: true })
    expect(res.status).toBe(403)
    expect(res.error).toMatch(/deactivated/i)
  })

  it('rejects non-manager callers when requireManager is true', async () => {
    const sb = mockSupabase({
      user: { id: 'u2', email: 'student@example.com' },
      profile: { role: 'student', is_active: true }
    })
    const res = await authenticateActiveUser(sb, { headers: { authorization: 'Bearer tok' } }, { requireManager: true })
    expect(res.status).toBe(403)
  })

  it('fails closed when service Supabase client is unconfigured', async () => {
    const res = await authenticateActiveUser(null, { headers: { authorization: 'Bearer tok' } })
    expect(res.status).toBe(500)
  })

  it('enforces persistent RPC rate limits and falls back to memory if RPC is unavailable', async () => {
    const sbDeny = mockSupabase({ user: null, profile: null, rpcResult: { data: false, error: null } })
    expect(await checkPersistentRateLimit(sbDeny, 'test:bucket', 1, 60)).toBe(false)

    const sbFallback = mockSupabase({ user: null, profile: null, rpcResult: { data: null, error: new Error('not migrated') } })
    const bucket = `fallback:${Date.now()}`
    expect(await checkPersistentRateLimit(sbFallback, bucket, 2, 60)).toBe(true)
    expect(await checkPersistentRateLimit(sbFallback, bucket, 2, 60)).toBe(true)
    expect(await checkPersistentRateLimit(sbFallback, bucket, 2, 60)).toBe(false)
  })
})
