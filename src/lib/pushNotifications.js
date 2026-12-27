import { supabase } from './supabase'

const registrationsInFlight = new Map()

export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4)
  const base64 = (base64String + padding)
    .replace(/\-/g, '+')
    .replace(/_/g, '/')

  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export async function saveSubscriptionToServer(subscription, userId) {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.access_token) return false
    const response = await fetch('/api/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify({ subscription, userId })
    })
    return response.ok
  } catch (error) {
    console.error('Error saving subscription to API:', error)
    return false
  }
}

function getPushPreferences() {
  let detectedTimeZone = 'Asia/Kuala_Lumpur'
  try {
    detectedTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || detectedTimeZone
  } catch (_) {}
  return {
    timeZone: detectedTimeZone,
    axon_notify_minutes: localStorage.getItem('axon_notify_minutes') || '10',
    axon_class_notify: localStorage.getItem('axon_class_notify') !== 'false',
    axon_exam_notify: localStorage.getItem('axon_exam_notify') !== 'false',
    axon_attendance_notify: localStorage.getItem('axon_attendance_notify') !== 'false',
    axon_attendance_minutes: localStorage.getItem('axon_attendance_minutes') || '10',
    assignmentReminders: localStorage.getItem('assignmentReminders') !== 'false',
    examAlerts: localStorage.getItem('examAlerts') !== 'false',
    reminderLeadTime: localStorage.getItem('reminderLeadTime') || '3 days',
    axon_semester_start_date: localStorage.getItem('axon_semester_start_date') || '',
    axon_semester_end_date: localStorage.getItem('axon_semester_end_date') || ''
  }
}

export function registerPushSubscription(user) {
  if (!user?.id) return Promise.resolve(null)
  const pendingRegistration = registrationsInFlight.get(user.id)
  if (pendingRegistration) return pendingRegistration

  let trackedRegistration
  trackedRegistration = registerPushSubscriptionOnce(user).finally(() => {
    if (registrationsInFlight.get(user.id) === trackedRegistration) {
      registrationsInFlight.delete(user.id)
    }
  })
  registrationsInFlight.set(user.id, trackedRegistration)
  return trackedRegistration
}

async function registerPushSubscriptionOnce(user) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    localStorage.setItem('axon_push_registered', 'false')
    return null
  }
  try {
    const reg = await navigator.serviceWorker.ready
    const existingSubscription = await reg.pushManager.getSubscription()
    
    // Generate or retrieve a persistent client device ID
    let deviceId = localStorage.getItem('axon_device_id')
    if (!deviceId) {
      deviceId = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2) + Date.now().toString(36)
      localStorage.setItem('axon_device_id', deviceId)
    }

    if (existingSubscription) {
      const subObj = existingSubscription.toJSON()
      subObj.deviceId = deviceId
      subObj.preferences = getPushPreferences()
      const ok = await saveSubscriptionToServer(subObj, user.id)
      if (ok) {
        localStorage.setItem('axon_push_registered', 'true')
        return existingSubscription
      } else {
        localStorage.setItem('axon_push_registered', 'false')
      }
    }

    const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY
    if (!vapidPublicKey) {
      console.warn('VITE_VAPID_PUBLIC_KEY is not defined in frontend env.')
      localStorage.setItem('axon_push_registered', 'false')
      return null
    }

    const convertedVapidKey = urlBase64ToUint8Array(vapidPublicKey)
    const newSubscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: convertedVapidKey
    })

    const subObj = newSubscription.toJSON()
    subObj.deviceId = deviceId
    subObj.preferences = getPushPreferences()
    const ok = await saveSubscriptionToServer(subObj, user.id)
    if (ok) {
      localStorage.setItem('axon_push_registered', 'true')
      return newSubscription
    }
    localStorage.setItem('axon_push_registered', 'false')
    return null
  } catch (error) {
    console.error('Error registering web push subscription:', error)
    localStorage.setItem('axon_push_registered', 'false')
    throw error
  }
}

export async function unregisterPushSubscription({ all = false } = {}) {
  try {
    const deviceId = localStorage.getItem('axon_device_id') || ''
    let endpoint = ''
    let existingSubscription = null

    if ('serviceWorker' in navigator && 'PushManager' in window) {
      try {
        const reg = await navigator.serviceWorker.getRegistration()
        if (reg?.pushManager) {
          existingSubscription = await reg.pushManager.getSubscription()
          endpoint = existingSubscription?.endpoint || ''
        }
      } catch (err) {
        console.warn('Could not inspect push subscription during logout:', err)
      }
    }

    const { data: { session } } = await supabase.auth.getSession()
    if (session?.access_token && (all || endpoint || deviceId)) {
      await fetch('/api/subscribe', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify(all ? { all: true } : { endpoint, deviceId })
      }).catch(err => {
        console.warn('Could not delete server push subscription:', err)
      })
    }

    if (existingSubscription) {
      await existingSubscription.unsubscribe().catch(() => {})
    }
  } catch (error) {
    console.warn('Error unregistering push subscription:', error)
  } finally {
    try {
      localStorage.setItem('axon_push_registered', 'false')
    } catch (_) {}
  }
}
