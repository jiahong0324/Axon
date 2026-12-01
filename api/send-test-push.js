import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { autoRefreshToken: false, persistSession: false }
})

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

  const authHeader = req.headers.authorization || ''
  const token = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!token) {
    return res.status(401).json({ error: 'Missing authorization token' })
  }

  const { data: { user: caller }, error: authErr } = await supabase.auth.getUser(token)
  if (authErr || !caller) {
    return res.status(401).json({ error: 'Unauthorized caller session' })
  }

  const userId = caller.id

  if (!vapidPublicKey || !vapidPrivateKey) {
    return res.status(500).json({ error: 'VAPID keys not configured on server' })
  }

  try {
    const { data: subscriptions, error } = await supabase
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', userId)

    if (error) {
      console.error('Supabase error fetching subscriptions:', error)
      return res.status(500).json({ error: error.message })
    }

    if (!subscriptions || subscriptions.length === 0) {
      return res.status(404).json({ error: 'No active push subscriptions found for this user.' })
    }

    const pushPromises = subscriptions.map(sub => {
      return webpush.sendNotification(
        sub.subscription,
        JSON.stringify({
          title: '🚀 Axon Test Notification',
          body: 'Success! Background push notifications are fully working on this device.',
          url: '/settings',
          id: `test_${Date.now()}`
        }),
        { TTL: 86400, urgency: 'high' }
      ).catch(async (err) => {
        console.error(`Failed to send test push to subscription ${sub.id}:`, err)
        if (err.statusCode === 410 || err.statusCode === 404) {
          await supabase.from('push_subscriptions').delete().eq('id', sub.id)
        }
      })
    })

    await Promise.all(pushPromises)
    return res.status(200).json({ success: true, message: `Test push sent to ${subscriptions.length} subscription(s).` })
  } catch (error) {
    console.error('Test push failed:', error)
    return res.status(500).json({ error: error.message })
  }
}
