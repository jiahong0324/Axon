import {
  MAX_PUSH_SUBSCRIPTIONS_PER_USER,
  authenticateActiveUser,
  checkPersistentRateLimit,
  getServiceSupabase,
  isValidPushSubscription
} from './_security.js'

const supabase = getServiceSupabase()

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const auth = await authenticateActiveUser(supabase, req)
  if (auth.error) {
    return res.status(auth.status).json({ error: auth.error })
  }

  const userId = auth.user.id
  const allowed = await checkPersistentRateLimit(supabase, `subscribe:${userId}`, 20, 60 * 10)
  if (!allowed) {
    return res.status(429).json({ error: 'Too many subscription updates. Please wait a few minutes.' })
  }

  const { subscription } = req.body || {}
  if (!isValidPushSubscription(subscription)) {
    return res.status(400).json({ error: 'Missing or invalid push subscription' })
  }

  try {
    const endpoint = subscription.endpoint
    const deviceId = subscription.deviceId

    // 1. If a deviceId is provided, delete all other push subscription records for this user
    // on the same device/browser context but with a different endpoint.
    // Also, delete legacy subscriptions for this user that have no deviceId.
    if (deviceId) {
      const deleteSameDevice = supabase
        .from('push_subscriptions')
        .delete()
        .eq('user_id', userId)
        .neq('endpoint', endpoint)
        .eq('subscription->>deviceId', deviceId)

      const deleteLegacyDevices = supabase
        .from('push_subscriptions')
        .delete()
        .eq('user_id', userId)
        .neq('endpoint', endpoint)
        .is('subscription->>deviceId', null)

      const results = await Promise.all([deleteSameDevice, deleteLegacyDevices])

      results.forEach((r, i) => {
        if (r.error) {
          console.error(`Supabase error in subscription cleanup step ${i}:`, r.error)
        }
      })
    }

    // 2. Preserve server-side delivery history when the app refreshes an
    // existing browser subscription. The client intentionally sends only the
    // Web Push keys and preferences, so it must not reset deduplication state.
    const { data: existing, error: existingError } = await supabase
      .from('push_subscriptions')
      .select('subscription')
      .eq('user_id', userId)
      .eq('endpoint', endpoint)
      .maybeSingle()

    if (existingError) {
      console.error('Supabase error reading existing push subscription:', existingError)
      return res.status(500).json({ error: existingError.message })
    }

    const existingState = existing?.subscription?._notification_state
    const subscriptionToStore = existingState && !subscription._notification_state
      ? { ...subscription, _notification_state: existingState }
      : subscription

    // 3. Enforce per-user subscription cap (prune oldest excess rows)
    const { data: existingRows } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })

    const otherRows = (existingRows || []).filter(r => r.endpoint !== endpoint)
    if (otherRows.length >= MAX_PUSH_SUBSCRIPTIONS_PER_USER) {
      const idsToPrune = otherRows.slice(MAX_PUSH_SUBSCRIPTIONS_PER_USER - 1).map(r => r.id)
      if (idsToPrune.length > 0) {
        await supabase.from('push_subscriptions').delete().in('id', idsToPrune)
      }
    }

    // 4. Store or update subscription. We use an upsert matching on user_id and endpoint.
    const { error } = await supabase
      .from('push_subscriptions')
      .upsert({
        user_id: userId,
        endpoint: endpoint,
        subscription: subscriptionToStore,
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id,endpoint' })

    if (error) {
      console.error('Supabase error saving subscription:', error)
      return res.status(500).json({ error: error.message })
    }

    return res.status(200).json({ success: true })
  } catch (error) {
    console.error('Error handling subscription:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
