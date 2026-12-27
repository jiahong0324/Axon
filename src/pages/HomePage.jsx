import { AlertCircle, BookOpen, Calendar, CheckCircle, Flame, Dumbbell, MapPin, RefreshCw, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import ClassTypeBadge from '../components/ClassTypeBadge'
import CountdownBadge from '../components/CountdownBadge'
import EmptyState from '../components/EmptyState'
import PriorityBadge from '../components/PriorityBadge'
import { useToast } from '../components/Toast'
import { askGroq } from '../lib/groq'
import { buildUserContext } from '../lib/buildUserContext'
import { calculateStreakAndStats, fetchExerciseData, getTodayStr } from '../lib/exerciseUtils'
import { SkeletonStats, SkeletonList } from '../components/SkeletonLoader'
import { supabase } from '../lib/supabase'
import { daysFromToday, dateLabel, formatTime } from '../lib/utils'
import { useLanguage } from '../components/LanguageProvider'
import { readCache, writeCache } from '../lib/cache'
import { compactSessionIfNeeded, isBadRequestError } from '../lib/sessionRepair'
import SEO from '../components/SEO'
import { NotificationBellButton } from '../components/NotificationTriggers'
import { parseAnnouncement } from '../lib/announcements'
import { registerPushSubscription } from '../lib/pushNotifications'
import { getCurrentSession } from '../lib/authSession'

function LiveClock({ className }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return <p className={className}>{format(now, 'EEEE, dd MMMM yyyy · hh:mm:ss a')}</p>
}

export default function HomePage() {
  const [user, setUser] = useState(null)
  const [classes, setClasses] = useState([])
  const [assignments, setAssignments] = useState([])
  const [exams, setExams] = useState([])
  const [tip, setTip] = useState('')
  const [tipLoading, setTipLoading] = useState(false)
  const [announcements, setAnnouncements] = useState([])
  const isStandalone = useMemo(() => {
    if (typeof window === 'undefined') return false
    return (
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
      window.navigator?.standalone === true
    )
  }, [])
  const devicePlatform = useMemo(() => {
    const ua = navigator.userAgent || ''
    if (/android/i.test(ua)) return 'android'
    if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      return 'ios'
    }
    return 'desktop'
  }, [])
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(() =>
    typeof window !== 'undefined' ? window.__axonDeferredInstallPrompt || null : null
  )
  const [banner, setBanner] = useState(() => {
    if (typeof window === 'undefined') return false
    const installed =
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
      window.navigator?.standalone === true
    return !installed && localStorage.getItem('axon_pwa_dismissed') !== 'true'
  })
  const [notificationPermission, setNotificationPermission] = useState('Notification' in window ? Notification.permission : 'unsupported')
  const [enablingNotifications, setEnablingNotifications] = useState(false)
  const [loading, setLoading] = useState(true)
  const { showToast } = useToast()
  const { t } = useLanguage()
  const [clockAnchor, setClockAnchor] = useState(() => new Date())
  const todayName = format(clockAnchor, 'EEEE')

  const [exerciseLogs, setExerciseLogs] = useState([])
  const [exerciseFreezes, setExerciseFreezes] = useState(5)
  const [exerciseFrozenDates, setExerciseFrozenDates] = useState([])

  const exTodayStr = getTodayStr()
  const exStats = useMemo(
    () => calculateStreakAndStats(exerciseLogs, 4, exerciseFreezes, exTodayStr, 0, exerciseFrozenDates),
    [exerciseLogs, exerciseFreezes, exTodayStr, exerciseFrozenDates]
  )

  useEffect(() => { fetchDashboard() }, [])
  useEffect(() => { if (localStorage.getItem('dailyTipEnabled') !== 'false') refreshTip({ force: false }) }, [])
  useEffect(() => {
    const handleUpdate = () => fetchDashboard()
    window.addEventListener('axon_announcements_updated', handleUpdate)
    return () => window.removeEventListener('axon_announcements_updated', handleUpdate)
  }, [])
  useEffect(() => {
    const syncInstallPrompt = () => {
      setDeferredInstallPrompt(window.__axonDeferredInstallPrompt || null)
    }
    const handleInstalled = () => {
      setDeferredInstallPrompt(null)
      setBanner(false)
    }
    window.addEventListener('axon-install-prompt-ready', syncInstallPrompt)
    window.addEventListener('axon-app-installed', handleInstalled)
    return () => {
      window.removeEventListener('axon-install-prompt-ready', syncInstallPrompt)
      window.removeEventListener('axon-app-installed', handleInstalled)
    }
  }, [])

  async function triggerPwaInstall() {
    const promptEvent = deferredInstallPrompt || window.__axonDeferredInstallPrompt
    if (!promptEvent) return
    try {
      promptEvent.prompt()
      const { outcome } = await promptEvent.userChoice
      if (outcome === 'accepted') {
        window.__axonDeferredInstallPrompt = null
        setDeferredInstallPrompt(null)
        setBanner(false)
      }
    } catch (err) {
      console.warn('PWA install prompt error:', err)
    }
  }

  useEffect(() => {
    const syncNotificationPermission = () => {
      if ('Notification' in window && document.visibilityState !== 'hidden') {
        setNotificationPermission(Notification.permission)
      }
    }
    window.addEventListener('focus', syncNotificationPermission)
    document.addEventListener('visibilitychange', syncNotificationPermission)
    return () => {
      window.removeEventListener('focus', syncNotificationPermission)
      document.removeEventListener('visibilitychange', syncNotificationPermission)
    }
  }, [])
  useEffect(() => {
    // Only refresh dashboard day/greeting anchor once per minute when hour/day changes
    const timer = setInterval(() => {
      const next = new Date()
      setClockAnchor(prev => (
        prev.getHours() !== next.getHours() || prev.getDate() !== next.getDate()
          ? next
          : prev
      ))
    }, 60_000)
    return () => clearInterval(timer)
  }, [])

  async function fetchDashboard(opts = {}) {
    const retried = opts?.retried === true
    try {
      const session = await getCurrentSession()
      const activeUser = session?.user || null
      if (!activeUser) {
        setLoading(false)
        return
      }
      setUser(activeUser)

      const cacheKey = `axon_home_dashboard_${activeUser.id}`
      const cachedDashboard = readCache(cacheKey, 10 * 60 * 1000)
      const fallbackDashboard = cachedDashboard || readCache(cacheKey, 7 * 24 * 60 * 60 * 1000)
      if (cachedDashboard) {
        setClasses(cachedDashboard.classes || [])
        setAssignments(cachedDashboard.assignments || [])
        setExams(cachedDashboard.exams || [])
        setAnnouncements(cachedDashboard.announcements || [])
        setLoading(false)
      }

      const today = format(new Date(), 'yyyy-MM-dd')
      const [classesRes, assignmentsRes, examsRes, announcementRowsRes] = await Promise.all([
        supabase.from('classes').select('*').eq('user_id', activeUser.id),
        supabase.from('assignments').select('*').eq('user_id', activeUser.id).neq('status', 'Done').order('deadline'),
        supabase.from('exams').select('*').eq('user_id', activeUser.id).gte('exam_date', today).order('exam_date'),
        supabase.from('announcements').select('*').or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order('created_at', { ascending: false })
      ])

      const coreErrors = [classesRes.error, assignmentsRes.error, examsRes.error].filter(Boolean)
      if (!retried && coreErrors.some(isBadRequestError)) {
        const compacted = await compactSessionIfNeeded(session, { force: true })
        if (compacted?.repaired) {
          return fetchDashboard({ retried: true })
        }
      }

      if (coreErrors.length > 0) {
        console.error('Error loading home dashboard data:', {
          classesError: classesRes.error,
          assignmentsError: assignmentsRes.error,
          examsError: examsRes.error
        })
        showToast('Some dashboard data could not be loaded from the server.', 'error')
      }

      let activeClasses = classesRes.error ? (fallbackDashboard?.classes || []) : (classesRes.data || [])
      const savedActive = localStorage.getItem(`axon_active_timetable_${activeUser.id}`) || 'account'
      if (savedActive !== 'account') {
        try {
          const rawProfiles = localStorage.getItem(`axon_linked_timetables_${activeUser.id}`)
          let profiles = rawProfiles
            ? JSON.parse(rawProfiles)
            : (Array.isArray(activeUser.user_metadata?.linked_timetables) ? activeUser.user_metadata.linked_timetables : [])
          if ((!Array.isArray(profiles) || profiles.length === 0) && coreErrors.length === 0) {
            const { data: actLinked } = await supabase
              .from('activity_log')
              .select('entity_name')
              .eq('user_id', activeUser.id)
              .eq('entity_type', 'axon_linked_timetables')
              .order('created_at', { ascending: false })
              .limit(1)
            if (actLinked?.[0]?.entity_name) {
              const parsed = JSON.parse(actLinked[0].entity_name)
              if (Array.isArray(parsed) && parsed.length > 0) {
                profiles = parsed
                localStorage.setItem(`axon_linked_timetables_${activeUser.id}`, JSON.stringify(parsed))
              }
            }
          }
          const activeProfile = profiles.find(p => p.id === savedActive)
          if (activeProfile && activeProfile.classes) {
            activeClasses = activeProfile.classes.filter(c => !c.profile_id || c.profile_id === savedActive)
          }
        } catch (e) {
          console.error('Failed to load linked timetable', e)
        }
      } else if (!classesRes.error) {
        const replacements = activeUser.user_metadata?.replacement_classes || []
        const validReplacements = replacements.filter(r => (!r.date || r.date >= today) && (!r.profile_id || r.profile_id === 'account' || r.profile_id === 'live'))
        activeClasses = [...activeClasses, ...validReplacements]
      }

      const { data: userProfile } = await supabase.from('profiles').select('course, university').eq('id', activeUser.id).maybeSingle()
      const validAnnouncements = announcementRowsRes.error
        ? (fallbackDashboard?.announcements || [])
        : (announcementRowsRes.data || [])
            .map(parseAnnouncement)
            .filter(a => {
              if (a.channels && a.channels.in_app === false) return false
              if (sessionStorage.getItem(`axon_ann_dismissed_${a.id}`)) return false
              if (localStorage.getItem(`axon_ann_read_${a.id}`)) return false

              const targetType = a.target_type || 'all'
              if (targetType === 'all') return true
              if (targetType === 'individual') return (a.target_ids || []).includes(activeUser.id)
              if (targetType === 'group' && a.target_group) {
                const grp = a.target_group.trim().toLowerCase()
                return grp === (userProfile?.course || '').trim().toLowerCase() || grp === (userProfile?.university || '').trim().toLowerCase()
              }
              return true
            })

      const nextAssignments = assignmentsRes.error ? (fallbackDashboard?.assignments || []) : (assignmentsRes.data || [])
      const nextExams = examsRes.error ? (fallbackDashboard?.exams || []) : (examsRes.data || [])

      setClasses(activeClasses)
      setAssignments(nextAssignments)
      setExams(nextExams)
      setAnnouncements(validAnnouncements)

      const exData = await fetchExerciseData(activeUser.id)
      setExerciseLogs(exData.logs || [])
      setExerciseFreezes(exData.freezesAvailable || 0)
      setExerciseFrozenDates(exData.frozenDates || [])

      if (coreErrors.length === 0 && !announcementRowsRes.error) {
        writeCache(cacheKey, {
          classes: activeClasses,
          assignments: nextAssignments,
          exams: nextExams,
          announcements: validAnnouncements
        })
      }
    } catch {
      showToast('Failed to load dashboard.', 'error')
    } finally {
      setLoading(false)
      window.hidePrerenderSplash?.()
    }
  }

  async function enableNotifications() {
    if (!user || !('Notification' in window)) return
    setEnablingNotifications(true)
    try {
      const permission = await Notification.requestPermission()
      setNotificationPermission(permission)
      if (permission !== 'granted') {
        if (permission === 'denied') showToast(t('settings.pushBlocked'), 'warning')
        return
      }

      const subscription = await registerPushSubscription(user)
      if (subscription) {
        showToast(t('settings.pushRegistered'), 'success')
      } else {
        showToast('Push registration failed. Please try again from Settings.', 'error')
      }
    } catch (error) {
      console.error('Could not enable push notifications:', error)
      showToast('Could not enable push notifications. Please try again from Settings.', 'error')
    } finally {
      setEnablingNotifications(false)
    }
  }

  async function refreshTip(arg = {}) {
    const force = arg?.force === true
    const session = await getCurrentSession().catch(() => null)
    const uid = session?.user?.id || user?.id || 'anon'
    const aiLang = localStorage.getItem('aiLanguage') || 'English'
    const tipCacheKey = `axon_daily_tip_${uid}_${getTodayStr()}_${aiLang}`

    if (!force) {
      try {
        const cached = localStorage.getItem(tipCacheKey)
        if (cached && cached.trim()) {
          setTip(cached)
          return
        }
      } catch {}
    }

    setTipLoading(true)
    try {
      const context = await buildUserContext()
      const generatedTip = await askGroq("Based on this student's full schedule and data, give ONE specific, encouraging study tip for today in 2 sentences max.", context)
      setTip(generatedTip)
      try {
        if (generatedTip && generatedTip.trim()) {
          localStorage.setItem(tipCacheKey, generatedTip)
        }
      } catch {}
    } catch {
      setTip('Review the nearest deadline first, then protect one focused study block for your hardest subject today.')
    } finally {
      setTipLoading(false)
    }
  }

  const todayStr = format(clockAnchor, 'yyyy-MM-dd')
  const todayClasses = useMemo(() => {
    let semesterEndDate = (localStorage.getItem('axon_semester_end_date') || '').trim()
    let semesterStartDate = (localStorage.getItem('axon_semester_start_date') || '').trim()

    if (user) {
      const savedActive = localStorage.getItem(`axon_active_timetable_${user.id}`) || 'account'
      if (savedActive !== 'account' && savedActive !== 'live') {
        try {
          const profiles = JSON.parse(localStorage.getItem(`axon_linked_timetables_${user.id}`) || '[]')
          const activeProfile = profiles.find(p => p.id === savedActive)
          if (activeProfile) {
            semesterStartDate = (activeProfile.startDate || activeProfile.start_date || '').trim()
            semesterEndDate = (activeProfile.endDate || activeProfile.end_date || '').trim()
          }
        } catch (e) {}
      }
    }

    const isSemesterEnded = Boolean(semesterEndDate && /^\d{4}-\d{2}-\d{2}$/.test(semesterEndDate) && todayStr > semesterEndDate)
    const isSemesterUpcoming = Boolean(semesterStartDate && /^\d{4}-\d{2}-\d{2}$/.test(semesterStartDate) && todayStr < semesterStartDate)
    if (isSemesterEnded || isSemesterUpcoming) return []
    return classes.filter(c => {
      if (c.is_replacement) {
        return c.date === todayStr
      }
      return c.day === todayName
    }).sort((a, b) => a.start_time.localeCompare(b.start_time))
  }, [classes, todayName, todayStr, user])
  const dueSoon = assignments.filter(a => a.status !== 'Done').slice(0, 3)
  const nextExamDays = exams[0] ? daysFromToday(exams[0].exam_date) : null
  const nextExamValue = nextExamDays === null ? '-' : nextExamDays === 0 ? 'Today!' : nextExamDays
  const hour = clockAnchor.getHours()
  const greeting = hour < 12 ? t('home.morning') : hour < 18 ? t('home.afternoon') : t('home.evening')

  if (loading) return (
    <>
      <SEO title="Home | Axon" description="Your student productivity overview and today's schedule." />
      <main className="home-dashboard main-content scrollbar-hide">
        <header className="mb-6 flex flex-col justify-between gap-2 md:flex-row md:items-end">
          <h1 className="font-heading text-2xl font-bold">{greeting}... 👋</h1>
          <LiveClock className="muted tabular-nums" />
        </header>
        <SkeletonStats />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
          <div className="card space-y-4">
            <h2 className="section-header">📚 {t('home.todayClasses')}</h2>
            <SkeletonList count={3} />
          </div>
          <div className="card space-y-4">
            <h2 className="section-header mb-0">📝 {t('home.dueSoon')}</h2>
            <SkeletonList count={3} />
          </div>
        </div>
      </main>
    </>
  )

  return (
    <>
      <SEO title="Home | Axon" description="View today's class schedule, active assignment deadlines, exam countdowns, and AI study tips." />
      <main className="home-dashboard main-content scrollbar-hide">
      {banner && !isStandalone && (devicePlatform !== 'desktop' || deferredInstallPrompt) && (
        <div className="card mb-5 flex items-center justify-between gap-3 border-theme-500/30">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm">
              {devicePlatform === 'ios'
                ? '📲 Add Axon to your home screen! Tap Share in Safari, then choose Add to Home Screen.'
                : deferredInstallPrompt
                  ? '📲 Install Axon on your device for full-screen access and instant notifications.'
                  : '📲 Install Axon as an app: tap the browser menu (⋮) and choose "Install app" or "Add to Home screen".'}
            </p>
            {deferredInstallPrompt && (
              <button
                type="button"
                className="btn-primary shrink-0 !min-h-[40px] px-4 py-2 text-xs"
                onClick={triggerPwaInstall}
              >
                Install App
              </button>
            )}
          </div>
          <button
            type="button"
            aria-label="Dismiss install banner"
            className="rounded-lg p-2 hover:bg-white/5 shrink-0"
            onClick={() => { localStorage.setItem('axon_pwa_dismissed', 'true'); setBanner(false) }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {notificationPermission === 'default' && 'serviceWorker' in navigator && 'PushManager' in window && (
        <div className="card mb-5 flex flex-col gap-3 border-theme-500/30 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">{t('settings.pushNotifications')}</p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{t('settings.pushDesc')}</p>
          </div>
          <button className="btn-primary shrink-0 py-2.5" onClick={enableNotifications} disabled={enablingNotifications || !user}>
            {enablingNotifications ? t('common.loading') : `🔔 ${t('settings.enablePush')}`}
          </button>
        </div>
      )}

      {announcements.map(a => (
        <div key={a.id} className={`glass mb-3 flex items-start justify-between gap-3 rounded-xl border-l-4 p-4 ${
          a.type === 'urgent' ? 'border-l-red-500' : a.type === 'warning' ? 'border-l-yellow-500' : 'border-l-theme-500'
        }`}>
          <div className="flex min-w-0 items-start gap-3">
            {a.type === 'urgent' && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-500 animate-pulse" />}
            <div className="min-w-0">
              <p className="font-semibold text-sm">Announcement: {a.title}</p>
              <p className="mt-0.5 text-sm" style={{ color: 'var(--text-muted)' }}>{a.message}</p>
            </div>
          </div>
          <button onClick={async () => {
            sessionStorage.setItem(`axon_ann_dismissed_${a.id}`, '1')
            localStorage.setItem(`axon_ann_read_${a.id}`, '1')
            setAnnouncements(prev => prev.filter(x => x.id !== a.id))
            try {
              if (user?.id) {
                await supabase.from('announcement_reads').upsert({
                  announcement_id: a.id,
                  user_id: user.id,
                  read_at: new Date().toISOString()
                }, { onConflict: 'announcement_id,user_id' })
              }
            } catch (_) {}
            window.dispatchEvent(new CustomEvent('axon_announcements_updated'))
          }} className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-white/5 hover:text-slate-300" title="Dismiss announcement"><X className="h-4 w-4" /></button>
        </div>
      ))}

      <header className="mb-6 flex flex-col justify-between gap-2 md:flex-row md:items-center">
        <div className="flex items-center justify-between w-full md:w-auto">
          <h1 className="font-heading text-xl md:text-2xl font-bold">{greeting}, {user?.user_metadata?.full_name || 'student'} 👋</h1>
          <NotificationBellButton className="md:hidden shrink-0" />
        </div>
        <div className="flex items-center gap-3">
          <LiveClock className="muted tabular-nums text-xs md:text-sm" />
          <NotificationBellButton className="hidden md:inline-flex shrink-0" />
        </div>
      </header>

      <section className="mb-6 grid gap-4 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-4">
        <Summary icon={BookOpen} label={t('home.todayClasses')} value={todayClasses.length} tone="text-theme-600 dark:text-theme-400" border="border-l-theme-500" to="/timetable" />
        <Summary icon={AlertCircle} label={t('home.dueSoon')} value={dueSoon.length} tone="text-amber-600 dark:text-yellow-400" border="border-l-yellow-500" to="/assignments" />
        <Summary icon={Calendar} label={t('home.daysToExam')} value={nextExamValue} valueClass={nextExamDays === 0 ? 'text-red-500' : ''} tone="text-violet-600 dark:text-purple-400" border="border-l-purple-500" to="/exams" />
        <Summary icon={Dumbbell} label={t('exercise.currentStreak')} value={`${exStats.currentStreak} 🔥`} tone="text-orange-600 dark:text-orange-400" border="border-l-orange-500" to="/health" />
      </section>

      <section className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
        <div className="flex h-full flex-col">
          <div className="home-panel card flex h-full flex-1 flex-col">
            <h2 className="section-header">📚 {t('home.todayClasses')}</h2>
            {todayClasses.length === 0 ? (
              <div className="flex flex-1 items-center justify-center py-10"><EmptyState emoji="🎉" message={t('home.noClasses')} /></div>
            ) : (
              <div className="space-y-3">{todayClasses.map(c => <ClassCard key={c.id} item={c} />)}</div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4 md:gap-6">
          <section className="home-panel card">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="section-header mb-0">📝 {t('home.dueSoon')}</h2>
              <Link to="/assignments" className="text-sm font-medium text-theme-400 hover:text-theme-300">{t('home.viewAll')}</Link>
            </div>
            {dueSoon.length === 0 ? (
              <div className="success-row flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm font-medium text-slate-300">
                <CheckCircle className="h-5 w-5 text-emerald-400" />
                {t('home.noUrgent')}
              </div>
            ) : (
              <div className="space-y-3">
                {dueSoon.map(a => (
                  <div key={a.id} className="home-list-card rounded-xl border border-white/10 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div><p className="font-semibold">{a.title}</p><p className="muted">{a.subject}</p></div>
                      <PriorityBadge priority={a.priority} />
                    </div>
                    <CountdownBadge deadline={a.deadline} />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="home-panel card">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="section-header mb-0">📖 {t('home.upcomingExams')}</h2>
              <Link to="/exams" className="text-sm font-medium text-theme-400 hover:text-theme-300">{t('home.viewAllExams')}</Link>
            </div>
            {exams.length === 0 ? <p className="muted">🎉 {t('home.noExams')}</p> : (
              <div className="space-y-3">{exams.slice(0, 3).map(exam => <ExamMiniCard key={exam.id} exam={exam} />)}</div>
            )}
          </section>
        </div>
      </section>

      <section className="ai-tip-card card border-l-4 border-l-purple-500 bg-[#1a1f35]">
        <div className="mb-4 flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Flame className="h-5 w-5 text-orange-400" /> {t('home.aiTip')}</h2>
          <button className="btn-ghost px-3 py-2" onClick={() => refreshTip({ force: true })}><RefreshCw className="h-4 w-4" /> {t('home.refresh')}</button>
        </div>
        {tipLoading ? <div className="space-y-3"><div className="skeleton h-4 rounded-full" /><div className="skeleton h-4 w-4/5 rounded-full" /><div className="skeleton h-4 w-2/3 rounded-full" /></div> : <p className="text-base leading-relaxed" style={{ color: 'var(--text-secondary, #dbe4f0)' }}>{tip}</p>}
      </section>

    </main>
  </>
  )
}

function Summary({ icon: Icon, label, value, tone, border, valueClass = '', to }) {
  const content = (
    <div className={`summary-card card flex items-center gap-4 border-l-4 ${border} ${to ? 'hover:bg-white/[0.07] transition-all cursor-pointer' : ''}`}>
      <span className="summary-icon-wrap"><Icon className={`h-7 w-7 ${tone}`} /></span>
      <div>
        <p className="muted">{label}</p>
        <p className={`text-2xl font-bold ${valueClass}`}>{value}</p>
      </div>
    </div>
  )
  return to ? <Link to={to} className="block no-underline">{content}</Link> : content
}

function ClassCard({ item }) {
  const border = item.class_type === 'T' ? 'border-l-green-500' : item.class_type === 'P' ? 'border-l-purple-500' : item.class_type === 'C' ? 'border-l-pink-500' : 'border-l-theme-500'
  return (
    <div className={`class-card rounded-xl border border-l-4 border-white/10 ${border} p-4`}>
      <div className="mb-2 flex items-center justify-between gap-3"><p className="font-semibold">{item.subject}</p><ClassTypeBadge type={item.class_type} /></div>
      <p className="muted">{formatTime(item.start_time)} - {formatTime(item.end_time)} · {item.classroom || 'TBA'} · {item.lecturer || 'TBA'}</p>
    </div>
  )
}

function ExamMiniCard({ exam }) {
  const days = daysFromToday(exam.exam_date)
  const tone = days <= 7 ? 'text-red-600 dark:text-red-400' : days <= 14 ? 'text-amber-600 dark:text-yellow-400' : 'text-emerald-600 dark:text-green-400'
  const badge = exam.exam_type === 'Quiz' ? 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/20 dark:text-cyan-400 dark:border-cyan-500/30' : exam.exam_type === 'Midterm' ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-yellow-500/20 dark:text-yellow-400 dark:border-yellow-500/30' : 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-purple-500/20 dark:text-purple-400 dark:border-purple-500/30'
  return (
    <article className="exam-mini-card rounded-xl border border-white/10 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <p className="font-semibold">{exam.subject}</p>
            <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${badge}`}>{exam.exam_type}</span>
          </div>
          <p className="muted flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {exam.venue || 'TBA'}</p>
          <p className="muted mt-1">📅 {dateLabel(exam.exam_date)}{exam.start_time && exam.end_time ? `  🕐 ${formatTime(exam.start_time)} \u2013 ${formatTime(exam.end_time)}` : ''}</p>
        </div>
        <div className="shrink-0 text-right"><span className={`text-xl font-bold ${tone}`}>{days === 0 ? 'Today!' : days}</span>{days !== 0 && <p className="text-xs text-slate-400">days</p>}</div>
      </div>
    </article>
  )
}
