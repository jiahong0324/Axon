import crypto from 'node:crypto'
import webpush from 'web-push'
import { PUSH_REQUEST_TIMEOUT_MS, getServiceSupabase, isValidPushEndpoint } from './_security.js'

const supabase = getServiceSupabase()

export const DEFAULT_TIME_ZONE = 'Asia/Kuala_Lumpur'
const configuredLateMinutes = Number(process.env.PUSH_MAX_LATE_MINUTES || 10)
const MAX_LATE_MINUTES = Number.isFinite(configuredLateMinutes) ? Math.max(1, configuredLateMinutes) : 10
const NOTIFICATION_STATE_RETENTION_MS = 8 * 24 * 60 * 60 * 1000
const PUSH_BATCH_CONCURRENCY = Math.max(1, Number(process.env.PUSH_BATCH_CONCURRENCY || 20) || 20)
const USER_IN_CHUNK_SIZE = 200

const vapidPublicKey = process.env.VITE_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY

if (vapidPublicKey && vapidPrivateKey) {
  webpush.setVapidDetails('mailto:developer@axon-pwa.com', vapidPublicKey, vapidPrivateKey)
}

export function resolveSafeTimeZone(tz) {
  if (typeof tz !== 'string' || !tz.trim()) return DEFAULT_TIME_ZONE
  const candidate = tz.trim()
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date())
    return candidate
  } catch {
    return DEFAULT_TIME_ZONE
  }
}

export function getZonedParts(date = new Date(), timeZone = DEFAULT_TIME_ZONE) {
  const safeTz = resolveSafeTimeZone(timeZone)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    hour12: false,
    hourCycle: 'h23',
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).formatToParts(date)

  const get = type => parts.find(part => part.type === type)?.value
  const year = get('year')
  const month = get('month')
  const day = get('day')
  const hour = get('hour')
  const minute = get('minute')

  return {
    year,
    month,
    day,
    hour,
    minute,
    weekday: get('weekday'),
    date: `${year}-${month}-${day}`,
    time: `${hour}:${minute}`,
    minutes: Number(hour) * 60 + Number(minute),
    timeZone: safeTz
  }
}

export function zonedDate(dateString, timeString, timeZone = DEFAULT_TIME_ZONE) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString || '') || !/^\d{2}:\d{2}$/.test(timeString || '')) {
    return null
  }
  const [y, m, d] = dateString.split('-').map(Number)
  const [hh, mm] = timeString.split(':').map(Number)
  const safeTz = resolveSafeTimeZone(timeZone)

  const guessUtc = Date.UTC(y, m - 1, d, hh, mm, 0)
  const p = getZonedParts(new Date(guessUtc), safeTz)
  const wallUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), 0)
  const offsetMs = wallUtc - guessUtc
  const resolved = new Date(guessUtc - offsetMs)
  return Number.isNaN(resolved.getTime()) ? null : resolved
}

export function isDue(nowMs, scheduledAt, maxLateMinutes = MAX_LATE_MINUTES) {
  if (!scheduledAt) return false
  const lateByMs = nowMs - scheduledAt.getTime()
  return lateByMs >= 0 && lateByMs <= maxLateMinutes * 60 * 1000
}

export function addDays(dateString, days) {
  const [year, month, day] = dateString.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  return date.toISOString().slice(0, 10)
}

export async function runInBatches(items, batchSize, worker) {
  const results = []
  const size = Math.max(1, Number(batchSize) || 1)
  for (let i = 0; i < items.length; i += size) {
    const slice = items.slice(i, i + size)
    const batchResults = await Promise.all(slice.map(worker))
    results.push(...batchResults)
  }
  return results
}

function preferenceEnabled(value, fallback = true) {
  if (value === undefined || value === null) return fallback
  return value !== false && value !== 'false'
}

function getNotificationState(subscription) {
  const current = subscription._notification_state
  const state = current && typeof current === 'object' && !Array.isArray(current) ? { ...current } : {}
  const cutoff = Date.now() - NOTIFICATION_STATE_RETENTION_MS

  Object.entries(state).forEach(([key, sentAt]) => {
    if (!Number.isFinite(Number(sentAt)) || Number(sentAt) < cutoff) delete state[key]
  })

  return state
}

function notificationKey(id, date) {
  return `${id}_${date}`
}

function groupByUserId(rows = []) {
  const map = new Map()
  for (const row of rows) {
    if (!row?.user_id) continue
    const list = map.get(row.user_id)
    if (list) list.push(row)
    else map.set(row.user_id, [row])
  }
  return map
}

async function fetchByUserIds(buildQuery, userIds) {
  const rows = []
  for (let i = 0; i < userIds.length; i += USER_IN_CHUNK_SIZE) {
    const chunk = userIds.slice(i, i + USER_IN_CHUNK_SIZE)
    const { data, error } = await buildQuery(chunk)
    if (error) return { data: null, error }
    if (Array.isArray(data)) rows.push(...data)
  }
  return { data: rows, error: null }
}

async function processSubscription(sub, context) {
  const subObject = sub.subscription || {}
  if (!isValidPushEndpoint(subObject.endpoint)) {
    return { sentCount: 0, expired: false }
  }
  const prefs = subObject.preferences || {}
  const userTimeZone = resolveSafeTimeZone(prefs.timeZone || prefs.axon_timezone)
  const userNowParts = context.zonedByTz.get(userTimeZone) || getZonedParts(context.now, userTimeZone)
  const todayDate = userNowParts.date
  const todayDay = userNowParts.weekday

  const notifyMinutes = Math.max(0, parseInt(prefs.axon_notify_minutes || '10', 10) || 10)
  const attendanceMinutes = Math.max(0, parseInt(prefs.axon_attendance_minutes || '10', 10) || 10)
  const classNotify = preferenceEnabled(prefs.axon_class_notify)
  const examNotify = preferenceEnabled(prefs.axon_exam_notify)
  const attendanceNotify = preferenceEnabled(prefs.axon_attendance_notify)
  const semesterEndDate = (prefs.axon_semester_end_date || '').trim()
  const semesterStartDate = (prefs.axon_semester_start_date || '').trim()
  const isSemesterEnded = Boolean(semesterEndDate && /^\d{4}-\d{2}-\d{2}$/.test(semesterEndDate) && todayDate > semesterEndDate)
  const isSemesterUpcoming = Boolean(semesterStartDate && /^\d{4}-\d{2}-\d{2}$/.test(semesterStartDate) && todayDate < semesterStartDate)
  const isSemesterActive = !isSemesterEnded && !isSemesterUpcoming
  const subPayloads = []

  const pushPayload = (payload, key) => subPayloads.push({ ...payload, key })

  const userReminders = context.remindersByUser.get(sub.user_id) || []
  userReminders.forEach(reminder => {
    const reminderAt = zonedDate(todayDate, reminder.reminder_time, userTimeZone)
    if (!isDue(context.nowMs, reminderAt)) return

    if ((reminder.repeat_type || '').toLowerCase() === 'weekly' && reminder.created_at) {
      const createdWeekday = new Intl.DateTimeFormat('en-US', {
        timeZone: userTimeZone,
        weekday: 'long'
      }).format(new Date(reminder.created_at))
      if (createdWeekday !== todayDay) return
    }

    pushPayload({
      title: '📚 Axon Reminder',
      body: reminder.title,
      url: '/reminders',
      reminderObj: reminder
    }, notificationKey(`reminder_${reminder.id}`, todayDate))
  })

  const userTodayClasses = (context.classesByUser.get(sub.user_id) || []).filter(cls => cls.day === todayDay)

  if (classNotify && isSemesterActive) {
    userTodayClasses.forEach(cls => {
      const classAt = zonedDate(todayDate, cls.start_time, userTimeZone)
      if (!classAt) return
      const notifyAt = new Date(classAt.getTime() - notifyMinutes * 60 * 1000)
      if (!isDue(context.nowMs, notifyAt)) return

      pushPayload({
        title: `Class starting in ${notifyMinutes} min!`,
        body: `${cls.subject} [${cls.class_type}] at ${cls.classroom || 'TBA'}`,
        url: '/'
      }, notificationKey(`class_${cls.id}`, todayDate))
    })
  }

  const userExams = context.examsByUser.get(sub.user_id) || []

  if (examNotify) {
    userExams
      .filter(exam => exam.exam_date === todayDate)
      .forEach(exam => {
        const examAt = zonedDate(todayDate, exam.start_time || '08:00', userTimeZone)
        if (!examAt) return
        const notifyAt = new Date(examAt.getTime() - notifyMinutes * 60 * 1000)
        if (!isDue(context.nowMs, notifyAt)) return

        pushPayload({
          title: exam.start_time ? `Exam starting in ${notifyMinutes} min!` : 'Exam Today!',
          body: `${exam.subject} ${exam.exam_type} at ${exam.venue || 'TBA'}`,
          url: '/exams'
        }, notificationKey(`exam_${exam.id}`, todayDate))
      })
  }

  if (attendanceNotify && isSemesterActive) {
    userTodayClasses.forEach(cls => {
      const classEndAt = zonedDate(todayDate, cls.end_time, userTimeZone)
      if (!classEndAt) return
      const notifyAt = new Date(classEndAt.getTime() - attendanceMinutes * 60 * 1000)
      if (!isDue(context.nowMs, notifyAt)) return

      pushPayload({
        title: 'Attendance Reminder!',
        body: `${cls.subject} is ending in ${attendanceMinutes} min. Don't forget to take the attendance code!`,
        url: '/'
      }, notificationKey(`attendance_${cls.id}`, todayDate))
    })
  }

  const dailyDigestAt = zonedDate(todayDate, '09:00', userTimeZone)
  if (isDue(context.nowMs, dailyDigestAt)) {
    const leadTime = prefs.reminderLeadTime || '3 days'
    const leadDays = leadTime === '1 day' ? 1 : leadTime === '1 week' ? 7 : 3
    const targetDate = addDays(todayDate, leadDays)

    if (preferenceEnabled(prefs.assignmentReminders)) {
      const userAssignments = context.assignmentsByUser.get(sub.user_id) || []
      userAssignments
        .filter(assignment => assignment.deadline === targetDate)
        .forEach(assignment => pushPayload({
          title: `Assignment due in ${leadDays} ${leadDays === 1 ? 'day' : 'days'}!`,
          body: `${assignment.title} (${assignment.subject})`,
          url: '/assignments'
        }, notificationKey(`assignment_due_${assignment.id}`, todayDate)))
    }

    if (preferenceEnabled(prefs.examAlerts)) {
      userExams
        .filter(exam => exam.exam_date === targetDate)
        .forEach(exam => pushPayload({
          title: `Exam in ${leadDays} ${leadDays === 1 ? 'day' : 'days'}!`,
          body: `${exam.subject} ${exam.exam_type} is coming up.`,
          url: '/exams'
        }, notificationKey(`exam_countdown_${exam.id}`, todayDate)))
    }
  }

  const sentState = getNotificationState(subObject)
  const unsentPayloads = subPayloads.filter(payload => !sentState[payload.key])
  if (unsentPayloads.length === 0) return { sentCount: 0, expired: false }

  let sentCount = 0
  let expired = false

  for (const payload of unsentPayloads) {
    try {
      await webpush.sendNotification(
        subObject,
        JSON.stringify({
          id: payload.key,
          title: payload.title,
          body: payload.body,
          url: payload.url
        }),
        { TTL: 86400, urgency: 'high', timeout: PUSH_REQUEST_TIMEOUT_MS }
      )

      sentState[payload.key] = Date.now()
      sentCount += 1

      if (payload.reminderObj && (payload.reminderObj.repeat_type || '').toLowerCase() === 'once') {
        await supabase
          .from('reminders')
          .update({ is_active: false })
          .eq('id', payload.reminderObj.id)
      }
    } catch (error) {
      console.error(`Failed to send push to subscription ${sub.id}:`, error)
      if (error.statusCode === 404 || error.statusCode === 410) expired = true
    }
  }

  if (expired) {
    await supabase.from('push_subscriptions').delete().eq('id', sub.id)
    return { sentCount, expired: true }
  }

  if (sentCount > 0) {
    subObject._notification_state = sentState
    const { error: updateError } = await supabase
      .from('push_subscriptions')
      .update({ subscription: subObject, updated_at: new Date().toISOString() })
      .eq('id', sub.id)

    if (updateError) console.error(`Failed to persist notification state for ${sub.id}:`, updateError)
  }

  return { sentCount, expired: false }
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const authHeader = req.headers.authorization || ''
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    return res.status(500).json({ error: 'CRON_SECRET is not configured on server' })
  }
  const expectedHeader = `Bearer ${cronSecret}`
  const providedBuf = Buffer.from(authHeader)
  const expectedBuf = Buffer.from(expectedHeader)
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return res.status(401).json({ error: 'Unauthorized trigger' })
  }

  if (!supabase) {
    return res.status(500).json({ error: 'SUPABASE_SERVICE_ROLE_KEY is not configured on server' })
  }

  if (!vapidPublicKey || !vapidPrivateKey) {
    return res.status(500).json({ error: 'VAPID keys not configured on server' })
  }

  try {
    const now = new Date()
    const { data: subscriptions, error: subError } = await supabase
      .from('push_subscriptions')
      .select('id, user_id, endpoint, subscription, updated_at')

    if (subError) {
      console.error('Supabase error fetching subscriptions:', subError)
      return res.status(500).json({ error: subError.message })
    }

    if (!subscriptions?.length) {
      return res.status(200).json({ success: true, sentCount: 0, message: 'No active push subscriptions found' })
    }

    // Deduplicate subscriptions per user+device before querying user tables
    const deduped = new Map()
    for (const sub of subscriptions) {
      const deviceId = sub.subscription?.deviceId || sub.endpoint || sub.id
      const key = `${sub.user_id}_${deviceId}`
      const existing = deduped.get(key)
      if (!existing || (sub.updated_at || '') > (existing.updated_at || '')) {
        deduped.set(key, sub)
      }
    }
    const uniqueSubscriptions = Array.from(deduped.values())
    const subscribedUserIds = Array.from(new Set(uniqueSubscriptions.map(s => s.user_id).filter(Boolean)))

    // Compute per-timezone current date/weekday windows across active subscribers
    const zonedByTz = new Map()
    const activeWeekdays = new Set()
    let minDate = null
    for (const sub of uniqueSubscriptions) {
      const tz = resolveSafeTimeZone(sub.subscription?.preferences?.timeZone || sub.subscription?.preferences?.axon_timezone)
      if (!zonedByTz.has(tz)) {
        const parts = getZonedParts(now, tz)
        zonedByTz.set(tz, parts)
        activeWeekdays.add(parts.weekday)
        if (!minDate || parts.date < minDate) minDate = parts.date
      }
    }
    const weekdayList = Array.from(activeWeekdays)
    const fallbackDate = getZonedParts(now, DEFAULT_TIME_ZONE).date
    const queryMinDate = minDate || fallbackDate

    // SQL-filtered queries scoped strictly to subscribed users and active date/day windows
    const [remindersResult, classesResult, examsResult, assignmentsResult] = await Promise.all([
      fetchByUserIds(
        ids => supabase.from('reminders').select('id, user_id, title, reminder_time, repeat_type, created_at').eq('is_active', true).in('user_id', ids),
        subscribedUserIds
      ),
      fetchByUserIds(
        ids => supabase.from('classes').select('id, user_id, subject, class_type, classroom, day, start_time, end_time').in('day', weekdayList).in('user_id', ids),
        subscribedUserIds
      ),
      fetchByUserIds(
        ids => supabase.from('exams').select('id, user_id, subject, exam_type, exam_date, start_time, venue').gte('exam_date', queryMinDate).in('user_id', ids),
        subscribedUserIds
      ),
      fetchByUserIds(
        ids => supabase.from('assignments').select('id, user_id, title, subject, deadline').neq('status', 'Done').gte('deadline', queryMinDate).in('user_id', ids),
        subscribedUserIds
      )
    ])

    const queryError = [remindersResult, classesResult, examsResult, assignmentsResult]
      .map(result => result.error)
      .find(Boolean)
    if (queryError) {
      console.error('Supabase error fetching notification data:', queryError)
      return res.status(500).json({ error: queryError.message })
    }

    const context = {
      now,
      nowMs: now.getTime(),
      zonedByTz,
      remindersByUser: groupByUserId(remindersResult.data || []),
      classesByUser: groupByUserId(classesResult.data || []),
      examsByUser: groupByUserId(examsResult.data || []),
      assignmentsByUser: groupByUserId(assignmentsResult.data || [])
    }

    const results = await runInBatches(uniqueSubscriptions, PUSH_BATCH_CONCURRENCY, sub => processSubscription(sub, context))
    const sentCount = results.reduce((total, result) => total + result.sentCount, 0)
    const expiredCount = results.filter(result => result.expired).length

    return res.status(200).json({
      success: true,
      sentCount,
      expiredCount,
      subscriptionsChecked: uniqueSubscriptions.length,
      timeZonesActive: Array.from(zonedByTz.keys()),
      checkedAt: now.toISOString(),
      maxLateMinutes: MAX_LATE_MINUTES
    })
  } catch (error) {
    console.error('Push notification cron failed:', error)
    return res.status(500).json({ error: error.message })
  }
}
