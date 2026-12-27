import { useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { registerPushSubscription } from '../lib/pushNotifications'
import { getCurrentUser } from '../lib/authSession'

async function showLocalNotification(title, options) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const normalizedOptions = {
    icon: '/icons/logo-colored.png',
    badge: '/icons/badge.png',
    ...options
  }
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready
      if (reg?.showNotification) {
        await reg.showNotification(title, normalizedOptions)
        return
      }
    } catch (err) {
      console.warn('ServiceWorker showNotification failed, falling back:', err)
    }
  }
  try {
    // Fallback for desktop browsers without an active SW (Android Chrome throws Illegal constructor)
    new Notification(title, normalizedOptions)
  } catch (err) {
    console.warn('Local Notification constructor unsupported on this device:', err)
  }
}

export default function NotificationManager() {
  useEffect(() => {
    // Clean up historical notification tracking keys to prevent key bloat
    try {
      const localNow = new Date()
      const year = localNow.getFullYear()
      const month = String(localNow.getMonth() + 1).padStart(2, '0')
      const day = String(localNow.getDate()).padStart(2, '0')
      const todayDate = `${year}-${month}-${day}`
      const keysToRemove = []
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && (
          key.startsWith('notified_reminder_') || 
          key.startsWith('notified_class_') || 
          key.startsWith('notified_exam_') ||
          key.startsWith('notified_attendance_') ||
          key.startsWith('notified_assignment_due_') ||
          key.startsWith('notified_exam_countdown_') ||
          key.startsWith('axon_last_checked_')
        )) {
          // If the key is from a previous day, queue it for removal
          if (!key.includes(todayDate)) {
            keysToRemove.push(key)
          }
        }
      }
      keysToRemove.forEach(k => localStorage.removeItem(k))
    } catch (e) {
      console.error('Error cleaning up historical notification keys:', e)
    }

    let interval = null
    let resumeTimeout = null
    let registrationPromise = null
    let lastRegistrationAttempt = 0

    async function syncPushRegistration() {
      if (!('Notification' in window) || Notification.permission !== 'granted') return
      if (registrationPromise) return registrationPromise

      lastRegistrationAttempt = Date.now()
      registrationPromise = (async () => {
        const user = await getCurrentUser()
        if (user) await registerPushSubscription(user)
      })().catch(error => {
        console.error('Error syncing web push subscription:', error)
      }).finally(() => {
        registrationPromise = null
      })

      return registrationPromise
    }

    function handleAppResume() {
      if (document.visibilityState === 'hidden') return
      if (resumeTimeout) clearTimeout(resumeTimeout)
      resumeTimeout = setTimeout(() => {
        resumeTimeout = null
        if (Date.now() - lastRegistrationAttempt < 3000) return
        syncPushRegistration()
      }, 250)
    }

    function handleSwMessage(event) {
      if (event.data?.type === 'PUSH_SUBSCRIPTION_CHANGED') {
        syncPushRegistration()
      }
    }

    window.addEventListener('focus', handleAppResume)
    document.addEventListener('visibilitychange', handleAppResume)
    navigator.serviceWorker?.addEventListener('message', handleSwMessage)

    syncPushRegistration().finally(() => {
      interval = checkNotifications()
    })

    return () => {
      if (interval) clearInterval(interval)
      if (resumeTimeout) clearTimeout(resumeTimeout)
      window.removeEventListener('focus', handleAppResume)
      document.removeEventListener('visibilitychange', handleAppResume)
      navigator.serviceWorker?.removeEventListener('message', handleSwMessage)
    }
  }, [])

  function checkNotifications() {
    const runCheck = async () => {
      if (!('Notification' in window) || Notification.permission !== 'granted') return

      const now = new Date()
      const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      const year = now.getFullYear()
      const month = String(now.getMonth() + 1).padStart(2, '0')
      const day = String(now.getDate()).padStart(2, '0')
      const todayDate = `${year}-${month}-${day}`
      const minuteLockKey = `axon_last_checked_${todayDate}_${currentTime}`

      // Acquire Lock: Since localStorage reads and writes are synchronous, the very first tab
      // to enter this interval will set the lock. All other tabs will read the lock, see '1',
      // and immediately exit before performing any asynchronous operations or network calls.
      if (localStorage.getItem(minuteLockKey)) {
        return
      }
      localStorage.setItem(minuteLockKey, '1')

      // If the browser supports Web Push, permission is granted, and it is successfully registered
      // on the backend, rely 100% on the server-side push service. Otherwise, fall back to this local thread.
      if ('serviceWorker' in navigator && 'PushManager' in window) {
        if (Notification.permission === 'granted' && localStorage.getItem('axon_push_registered') === 'true') {
          return
        }
      }

      const user = await getCurrentUser()
      if (!user) return

      const { data: reminders } = await supabase
        .from('reminders')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .eq('reminder_time', currentTime)

      reminders?.forEach(async r => {
        if ((r.repeat_type || '').toLowerCase() === 'weekly' && r.created_at) {
          const createdDay = new Date(r.created_at).getDay()
          if (createdDay !== now.getDay()) return
        }

        const key = `notified_reminder_${r.id}_${todayDate}_${currentTime}`
        if (localStorage.getItem(key)) return
        await showLocalNotification('📚 Axon Reminder', {
          body: r.title,
          vibrate: [200, 100, 200],
          data: { url: '/reminders' },
          tag: `reminder_${r.id}_${todayDate}_${Date.now()}`,
          renotify: true
        })
        localStorage.setItem(key, '1')

        if ((r.repeat_type || '').toLowerCase() === 'once') {
          try {
            await supabase
              .from('reminders')
              .update({ is_active: false })
              .eq('id', r.id)
            window.dispatchEvent(new CustomEvent('axon_reminder_updated', { detail: { id: r.id, is_active: false } }))
          } catch (err) {
            console.error('Failed to auto-close once reminder:', err)
          }
        }
      })

      const notifyMinutes = parseInt(localStorage.getItem('axon_notify_minutes') || '10', 10)
      const classNotify = localStorage.getItem('axon_class_notify') !== 'false'
      const examNotify = localStorage.getItem('axon_exam_notify') !== 'false'
      const semesterEndDate = (localStorage.getItem('axon_semester_end_date') || '').trim()
      const semesterStartDate = (localStorage.getItem('axon_semester_start_date') || '').trim()
      const isSemesterEnded = Boolean(semesterEndDate && /^\d{4}-\d{2}-\d{2}$/.test(semesterEndDate) && todayDate > semesterEndDate)
      const isSemesterUpcoming = Boolean(semesterStartDate && /^\d{4}-\d{2}-\d{2}$/.test(semesterStartDate) && todayDate < semesterStartDate)
      const isSemesterActive = !isSemesterEnded && !isSemesterUpcoming
      const targetTime = new Date(now.getTime() + notifyMinutes * 60000)
      const targetTimeStr = `${String(targetTime.getHours()).padStart(2, '0')}:${String(targetTime.getMinutes()).padStart(2, '0')}`
      const todayDay = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][now.getDay()]

      if (classNotify && isSemesterActive) {
        const { data: upcomingClasses } = await supabase
          .from('classes')
          .select('*')
          .eq('user_id', user.id)
          .eq('day', todayDay)
          .eq('start_time', targetTimeStr)

        upcomingClasses?.forEach(cls => {
          const key = `notified_class_${cls.id}_${todayDate}_${targetTimeStr}`
          if (localStorage.getItem(key)) return
          showLocalNotification(`Class starting in ${notifyMinutes} min!`, {
            body: `${cls.subject} [${cls.class_type}] at ${cls.classroom || 'TBA'}`,
            vibrate: [200, 100, 200],
            data: { url: '/timetable' },
            tag: `class_${cls.id}_${todayDate}_${Date.now()}`,
            renotify: true
          })
          localStorage.setItem(key, '1')
        })
      }

      const attendanceNotify = localStorage.getItem('axon_attendance_notify') !== 'false'
      const attendanceMinutes = parseInt(localStorage.getItem('axon_attendance_minutes') || '10', 10)
      const targetEndTime = new Date(now.getTime() + attendanceMinutes * 60000)
      const targetEndTimeStr = `${String(targetEndTime.getHours()).padStart(2, '0')}:${String(targetEndTime.getMinutes()).padStart(2, '0')}`

      if (attendanceNotify && isSemesterActive) {
        const { data: endingClasses } = await supabase
          .from('classes')
          .select('*')
          .eq('user_id', user.id)
          .eq('day', todayDay)
          .eq('end_time', targetEndTimeStr)

        endingClasses?.forEach(cls => {
          const key = `notified_attendance_${cls.id}_${todayDate}_${targetEndTimeStr}`
          if (localStorage.getItem(key)) return
          showLocalNotification(`Attendance Reminder!`, {
            body: `${cls.subject} is ending in ${attendanceMinutes} min. Don't forget to take the attendance code!`,
            vibrate: [200, 100, 200],
            data: { url: '/timetable' },
            tag: `attendance_${cls.id}_${todayDate}_${Date.now()}`,
            renotify: true
          })
          localStorage.setItem(key, '1')
        })
      }

      if (examNotify) {
        const { data: upcomingExams } = await supabase
          .from('exams')
          .select('*')
          .eq('user_id', user.id)
          .eq('exam_date', todayDate)

        const fallbackExamTime = new Date(now)
        fallbackExamTime.setHours(8, 0, 0, 0)
        const fallbackTargetTime = new Date(fallbackExamTime.getTime() - notifyMinutes * 60000)
        const fallbackTargetTimeStr = `${String(fallbackTargetTime.getHours()).padStart(2, '0')}:${String(fallbackTargetTime.getMinutes()).padStart(2, '0')}`

        upcomingExams?.forEach(exam => {
          const isFallbackMatch = !exam.start_time && currentTime === fallbackTargetTimeStr
          const isStandardMatch = exam.start_time === targetTimeStr

          if (isFallbackMatch || isStandardMatch) {
            const key = `notified_exam_${exam.id}_${todayDate}_${currentTime}`
            if (localStorage.getItem(key)) return
            showLocalNotification(exam.start_time ? `Exam starting in ${notifyMinutes} min!` : `Exam Today!`, {
              body: `${exam.subject} ${exam.exam_type} at ${exam.venue || 'TBA'}`,
              vibrate: [300, 100, 300, 100, 300],
              data: { url: '/exams' },
              tag: `exam_${exam.id}_${todayDate}_${Date.now()}`,
              renotify: true
            })
            localStorage.setItem(key, '1')
          }
        })
      }

      if (currentTime === '09:00') {
        const assignmentReminders = localStorage.getItem('assignmentReminders') !== 'false'
        const examAlertsLocal = localStorage.getItem('examAlerts') !== 'false'
        const leadTimeStr = localStorage.getItem('reminderLeadTime') || '3 days'
        const leadDays = leadTimeStr === '1 day' ? 1 : leadTimeStr === '1 week' ? 7 : 3
        
        const targetDateObj = new Date(year, parseInt(month) - 1, parseInt(day) + leadDays)
        const ty = targetDateObj.getFullYear()
        const tm = String(targetDateObj.getMonth() + 1).padStart(2, '0')
        const td = String(targetDateObj.getDate()).padStart(2, '0')
        const targetDateStr = `${ty}-${tm}-${td}`

        if (assignmentReminders) {
          const { data: assignments } = await supabase
            .from('assignments')
            .select('*')
            .eq('user_id', user.id)
            .neq('status', 'Done')
            .eq('deadline', targetDateStr)

          assignments?.forEach(a => {
            const key = `notified_assignment_due_${a.id}_${todayDate}`
            if (localStorage.getItem(key)) return
            showLocalNotification(`Assignment due in ${leadDays} ${leadDays === 1 ? 'day' : 'days'}!`, {
              body: `${a.title} (${a.subject})`,
              vibrate: [200, 100, 200],
              data: { url: '/assignments' },
              tag: `assignment_due_${a.id}_${todayDate}_${Date.now()}`,
              renotify: true
            })
            localStorage.setItem(key, '1')
          })
        }

        if (examAlertsLocal) {
          const { data: exams } = await supabase
            .from('exams')
            .select('*')
            .eq('user_id', user.id)
            .eq('exam_date', targetDateStr)

          exams?.forEach(e => {
            const key = `notified_exam_countdown_${e.id}_${todayDate}`
            if (localStorage.getItem(key)) return
            showLocalNotification(`Exam in ${leadDays} ${leadDays === 1 ? 'day' : 'days'}!`, {
              body: `${e.subject} ${e.exam_type} is coming up.`,
              vibrate: [300, 100, 300, 100, 300],
              data: { url: '/exams' },
              tag: `exam_countdown_${e.id}_${todayDate}_${Date.now()}`,
              renotify: true
            })
            localStorage.setItem(key, '1')
          })
        }
      }
    }

    // Delay first run slightly, then poll
    setTimeout(runCheck, 500)
    return setInterval(runCheck, 60000)
  }

  return null
}
