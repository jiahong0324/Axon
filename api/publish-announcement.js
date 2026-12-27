import webpush from 'web-push'
import {
  PUSH_REQUEST_TIMEOUT_MS,
  authenticateActiveUser,
  getServiceSupabase,
  isValidPushEndpoint
} from './_security.js'

const adminSupabase = getServiceSupabase()

// Configure Web Push VAPID keys
const vapidPublicKey = process.env.VITE_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY

if (vapidPublicKey && vapidPrivateKey) {
  webpush.setVapidDetails('mailto:developer@axon-pwa.com', vapidPublicKey, vapidPrivateKey)
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const auth = await authenticateActiveUser(adminSupabase, req, { requireManager: true })
    if (auth.error) {
      return res.status(auth.status).json({ error: auth.error })
    }
    const caller = auth.user

    const {
      title,
      message,
      type = 'info',
      expires_at = null,
      target_type = 'all', // 'all' | 'individual'
      target_ids = [],
      channels = { in_app: true, push: true, email: false }
    } = req.body || {}

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Announcement title is required' })
    }
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Announcement message is required' })
    }

    // 1. Always insert announcement record into Supabase so it is stored in student Notification Center
    const announcementPayload = {
      manager_id: caller.id,
      title: title.trim(),
      message: message.trim(),
      type,
      expires_at: expires_at ? new Date(expires_at).toISOString() : null,
      target_type,
      target_ids: target_type === 'individual' ? target_ids : null,
      channels
    }

    let insertedAnnouncement = null
    const { data: inserted, error: insertError } = await adminSupabase
      .from('announcements')
      .insert(announcementPayload)
      .select()
      .maybeSingle()

    if (insertError) {
      // If table lacks new columns yet, fallback to inserting core columns with encoded metadata
      console.warn('Inserting announcement with full schema failed, trying core columns fallback:', insertError.message)
      const metaClean = {
        channels: {
          in_app: Boolean(channels?.in_app),
          push: Boolean(channels?.push),
          email: Boolean(channels?.email)
        },
        target_type: target_type || 'all',
        target_ids: target_type === 'individual' ? target_ids : []
      }
      const encodedMessage = `<!--AXON_META:${JSON.stringify(metaClean)}-->\n${message.trim()}`

      const fallbackPayload = {
        manager_id: caller.id,
        title: title.trim(),
        message: encodedMessage,
        type,
        expires_at: expires_at ? new Date(expires_at).toISOString() : null
      }
      const { data: fallbackInserted, error: fallbackError } = await adminSupabase
        .from('announcements')
        .insert(fallbackPayload)
        .select()
        .maybeSingle()

      if (fallbackError) {
        return res.status(500).json({ error: fallbackError.message })
      }
      insertedAnnouncement = fallbackInserted
    } else {
      insertedAnnouncement = inserted
    }

    let pushStats = { sent: 0, failed: 0, totalSubscriptions: 0 }

    // 2. Dispatch Web Push notifications if channel 'push' is enabled
    if (channels.push && vapidPublicKey && vapidPrivateKey) {
      try {
        let subscriptions = []
        let subError = null

        if (target_type === 'individual') {
          if (Array.isArray(target_ids) && target_ids.length > 0) {
            const resSub = await adminSupabase
              .from('push_subscriptions')
              .select('*')
              .in('user_id', target_ids)
            subscriptions = resSub.data || []
            subError = resSub.error
          }
        } else {
          const resSub = await adminSupabase.from('push_subscriptions').select('*')
          subscriptions = resSub.data || []
          subError = resSub.error
        }

        if (!subError && subscriptions.length > 0) {
          // Deduplicate subscriptions by user_id and deviceId/endpoint and reject non-allowlisted endpoints
          const deduped = new Map()
          for (const sub of subscriptions) {
            if (!isValidPushEndpoint(sub.subscription?.endpoint)) continue
            const deviceId = sub.subscription?.deviceId || sub.endpoint || sub.id
            const key = `${sub.user_id}_${deviceId}`
            const existing = deduped.get(key)
            if (!existing || (sub.updated_at || '') > (existing.updated_at || '')) {
              deduped.set(key, sub)
            }
          }
          const uniqueSubs = Array.from(deduped.values())
          pushStats.totalSubscriptions = uniqueSubs.length

          const annId = insertedAnnouncement?.id || ''
          const pushBody = message.trim().length > 200
            ? `${message.trim().slice(0, 197)}...`
            : message.trim()
          const pushPayload = JSON.stringify({
            id: `announcement_${annId || Date.now()}`,
            announcement_id: annId,
            title: title.trim(),
            body: pushBody,
            url: annId ? `/home?open_announcement=${annId}` : '/home'
          })

          const sendPromises = uniqueSubs.map(async sub => {
            try {
              await webpush.sendNotification(
                sub.subscription,
                pushPayload,
                { TTL: 86400, urgency: 'high', timeout: PUSH_REQUEST_TIMEOUT_MS }
              )
              pushStats.sent++
            } catch (err) {
              pushStats.failed++
              if (err.statusCode === 410 || err.statusCode === 404) {
                // Subscription has expired / uninstalled
                await adminSupabase.from('push_subscriptions').delete().eq('id', sub.id).catch(() => {})
              }
            }
          })

          await Promise.allSettled(sendPromises)
        }
      } catch (pushErr) {
        console.error('Push dispatch error:', pushErr)
      }
    }

    return res.status(200).json({
      success: true,
      announcement: insertedAnnouncement,
      pushStats
    })
  } catch (error) {
    console.error('Publish announcement error:', error)
    return res.status(500).json({ error: error.message || 'Internal server error' })
  }
}
