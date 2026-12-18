import webpush from 'web-push'
import {
  MAX_PUSH_SUBSCRIPTIONS_PER_USER,
  PUSH_REQUEST_TIMEOUT_MS,
  authenticateActiveUser,
  checkPersistentRateLimit,
  getServiceSupabase,
  isValidPushEndpoint
} from './_security.js'

const supabase = getServiceSupabase()

// Configure VAPID keys
const vapidPublicKey = process.env.VITE_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY

if (vapidPublicKey && vapidPrivateKey) {
  webpush.setVapidDetails(
    'mailto:developer@axon-pwa.com',
    vapidPublicKey,
    vapidPrivateKey
  )
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const auth = await authenticateActiveUser(supabase, req)
  if (auth.error) {
    return res.status(auth.status).json({ error: auth.error })
  }

  const userId = auth.user.id
  const allowed = await checkPersistentRateLimit(supabase, `test_push:${userId}`, 5, 60 * 10)
  if (!allowed) {
    return res.status(429).json({ error: 'Too many test push requests. Please wait a few minutes.' })
  }

  if (!vapidPublicKey || !vapidPrivateKey) {
    return res.status(500).json({ error: 'VAPID keys not configured on server' })
  }

  try {
    const { data: subscriptions, error } = await supabase
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(MAX_PUSH_SUBSCRIPTIONS_PER_USER)

    if (error) {
      console.error('Supabase error fetching subscriptions:', error)
      return res.status(500).json({ error: 'Failed to load push subscriptions' })
    }

    const validSubscriptions = (subscriptions || []).filter(sub =>
      isValidPushEndpoint(sub.subscription?.endpoint)
    )

    if (validSubscriptions.length === 0) {
      return res.status(404).json({ error: 'No active valid push subscriptions found for this user.' })
    }

    const pushPromises = validSubscriptions.map(sub => {
      return webpush.sendNotification(
        sub.subscription,
        JSON.stringify({
          title: '🚀 Axon Test Notification',
          body: 'Success! Background push notifications are fully working on this device.',
          url: '/settings',
          id: `test_${Date.now()}`
        }),
        { TTL: 86400, urgency: 'high', timeout: PUSH_REQUEST_TIMEOUT_MS }
      ).catch(async (err) => {
        console.error(`Failed to send test push to subscription ${sub.id}:`, err)
        if (err.statusCode === 410 || err.statusCode === 404) {
          await supabase.from('push_subscriptions').delete().eq('id', sub.id)
        }
      })
    })

    await Promise.all(pushPromises)
    return res.status(200).json({ success: true, message: `Test push sent to ${validSubscriptions.length} subscription(s).` })
  } catch (error) {
    console.error('Test push failed:', error)
    return res.status(500).json({ error: 'Failed to send test notification' })
  }
}
