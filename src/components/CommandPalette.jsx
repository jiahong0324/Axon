import {
  Award,
  Bell,
  BookOpen,
  Bot,
  CalendarDays,
  CheckSquare,
  CornerDownLeft,
  Flame,
  LayoutDashboard,
  Search,
  Settings,
  Users,
  X
} from 'lucide-react'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { readCache } from '../lib/cache'
import {
  computeRubberBand,
  computeTouchPullProgress,
  createWheelOverscrollState,
  isTargetExcludedFromSpotlight,
  noteScrolledAwayFromTop,
  processWheelOverscroll,
  SPOTLIGHT_REOPEN_COOLDOWN_MS
} from '../lib/spotlightGesture'
import { useLanguage } from './LanguageProvider'

const STUDENT_COMMANDS = [
  { id: 'nav-home', title: 'Home Dashboard', subtitle: 'Today overview, classes & streak', path: '/home', icon: LayoutDashboard, group: 'Navigate' },
  { id: 'nav-timetable', title: 'Timetable', subtitle: 'Weekly classes, OCR import & sharing', path: '/timetable', icon: CalendarDays, group: 'Navigate' },
  { id: 'nav-health', title: 'Health & Nutrition', subtitle: 'Exercise streaks, XP & AI food scanner', path: '/health', icon: Flame, group: 'Navigate' },
  { id: 'nav-assignments', title: 'Assignments', subtitle: 'Deadlines, priorities & status', path: '/assignments', icon: CheckSquare, group: 'Navigate' },
  { id: 'nav-exams', title: 'Exams', subtitle: 'Exam countdowns & venues', path: '/exams', icon: BookOpen, group: 'Navigate' },
  { id: 'nav-results', title: 'Exam Results & CGPA', subtitle: 'Semester GPA, CGPA & mark simulator', path: '/results', icon: Award, group: 'Navigate' },
  { id: 'nav-ai', title: 'AI Study Helper', subtitle: 'Ask Axon, voice input & multi-session chat', path: '/ai-helper', icon: Bot, group: 'Navigate' },
  { id: 'nav-reminders', title: 'Reminders', subtitle: 'Custom alerts & push schedule', path: '/reminders', icon: Bell, group: 'Navigate' },
  { id: 'nav-settings', title: 'Settings', subtitle: 'Profile, notifications, language & export', path: '/settings', icon: Settings, group: 'Navigate' }
]

const MANAGER_COMMANDS = [
  { id: 'mgr-dash', title: 'Manager Dashboard', subtitle: 'Platform KPIs & overview', path: '/manager', icon: LayoutDashboard, group: 'Manager' },
  { id: 'mgr-students', title: 'Students Directory', subtitle: 'Inspect & manage student accounts', path: '/manager/students', icon: Users, group: 'Manager' },
  { id: 'mgr-announce', title: 'Announcements', subtitle: '3-in-1 broadcast composer', path: '/manager/announcements', icon: Bell, group: 'Manager' },
  { id: 'mgr-ai', title: 'Manager AI Assistant', subtitle: 'Query cohort data with AI', path: '/manager/ai-helper', icon: Bot, group: 'Manager' },
  { id: 'mgr-settings', title: 'Manager Settings', subtitle: 'Account & system configuration', path: '/manager/settings', icon: Settings, group: 'Manager' }
]

const PULL_LABELS = {
  en: {
    wheelPull: 'Keep scrolling up for Search',
    touchPull: 'Pull down for Search',
    release: 'Release to open Search'
  },
  zh: {
    wheelPull: '继续上滑打开搜索',
    touchPull: '下拉打开搜索',
    release: '松手打开搜索'
  },
  bm: {
    wheelPull: 'Terus tatal ke atas untuk Carian',
    touchPull: 'Tarik ke bawah untuk Carian',
    release: 'Lepaskan untuk buka Carian'
  }
}

export default function CommandPalette({ user, role = 'student' }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { language } = useLanguage()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [pullState, setPullState] = useState({ progress: 0, mode: 'wheel' })
  const inputRef = useRef(null)
  const itemRefs = useRef([])
  const ignoreMouseSelectRef = useRef(false)
  const openRef = useRef(false)
  const wheelStateRef = useRef(createWheelOverscrollState())
  const resetTimerRef = useRef(null)
  const springCleanupTimerRef = useRef(null)
  const shiftedMainRef = useRef(null)

  openRef.current = open

  const applyMainShift = useCallback((offsetPx, animate = false) => {
    const mainEl = shiftedMainRef.current || document.querySelector('.main-content')
    if (!mainEl) return

    if (springCleanupTimerRef.current) {
      clearTimeout(springCleanupTimerRef.current)
      springCleanupTimerRef.current = null
    }

    if (offsetPx <= 0.5) {
      if (animate && mainEl.style.transform) {
        mainEl.style.transition = 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)'
        mainEl.style.transform = 'translate3d(0, 0px, 0)'
        springCleanupTimerRef.current = setTimeout(() => {
          mainEl.style.transition = ''
          mainEl.style.transform = ''
          shiftedMainRef.current = null
          springCleanupTimerRef.current = null
        }, 290)
      } else {
        mainEl.style.transition = ''
        mainEl.style.transform = ''
        shiftedMainRef.current = null
      }
      return
    }

    shiftedMainRef.current = mainEl
    mainEl.style.transition = animate ? 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none'
    mainEl.style.transform = `translate3d(0, ${offsetPx.toFixed(1)}px, 0)`
  }, [])

  const resetPull = useCallback((animate = true) => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current)
      resetTimerRef.current = null
    }
    wheelStateRef.current.pullValue = 0
    setPullState(prev => (prev.progress === 0 ? prev : { progress: 0, mode: prev.mode }))
    applyMainShift(0, animate)
  }, [applyMainShift])

  const openSpotlight = useCallback(() => {
    resetPull(true)
    wheelStateRef.current.cooldownUntil = Date.now() + SPOTLIGHT_REOPEN_COOLDOWN_MS
    setOpen(true)
  }, [resetPull])

  const closeSpotlight = useCallback(() => {
    wheelStateRef.current.cooldownUntil = Date.now() + SPOTLIGHT_REOPEN_COOLDOWN_MS
    setOpen(false)
  }, [])

  // Keyboard shortcut (Ctrl/⌘ + K) and custom event
  useEffect(() => {
    const handleKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (openRef.current) closeSpotlight()
        else openSpotlight()
      } else if (e.key === 'Escape' && openRef.current) {
        closeSpotlight()
      }
    }
    const handleOpenEvent = () => openSpotlight()

    window.addEventListener('keydown', handleKey)
    window.addEventListener('axon:open-command-palette', handleOpenEvent)
    return () => {
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('axon:open-command-palette', handleOpenEvent)
    }
  }, [openSpotlight, closeSpotlight])

  // Clean up any active pull when changing routes
  useEffect(() => {
    resetPull(false)
    wheelStateRef.current.momentumLocked = false
  }, [location.pathname, resetPull])

  // iOS / iPadOS overscroll-at-top gesture (Desktop Wheel/Trackpad + Mobile/iPad Touch)
  useEffect(() => {
    let touchArmed = false
    let touchDragging = false
    let touchStartY = 0
    let touchStartX = 0
    let touchProgress = 0

    const handleScroll = (e) => {
      const target = e.target
      if (target instanceof Element && target.classList.contains('main-content')) {
        if (target.scrollTop > 1) {
          noteScrolledAwayFromTop(wheelStateRef.current, Date.now())
          if (shiftedMainRef.current) {
            resetPull(false)
          }
        }
      }
    }

    const handleWheel = (e) => {
      if (openRef.current) return
      const mainEl = document.querySelector('.main-content')
      if (isTargetExcludedFromSpotlight(e.target, mainEl)) return

      const now = Date.now()
      const res = processWheelOverscroll(wheelStateRef.current, {
        deltaY: e.deltaY,
        deltaX: e.deltaX,
        scrollTop: mainEl.scrollTop,
        now
      })

      if (res.triggered) {
        openSpotlight()
        return
      }

      if (res.active && res.progress > 0) {
        const shiftPx = computeRubberBand(res.progress * 70, 28)
        applyMainShift(shiftPx, true)
        setPullState({ progress: res.progress, mode: 'wheel' })

        if (resetTimerRef.current) clearTimeout(resetTimerRef.current)
        resetTimerRef.current = setTimeout(() => {
          resetPull(true)
        }, 320)
      } else if (wheelStateRef.current.pullValue === 0) {
        setPullState(prev => (prev.progress > 0 ? { progress: 0, mode: 'wheel' } : prev))
        if (shiftedMainRef.current) applyMainShift(0, true)
      }
    }

    const handleTouchStart = (e) => {
      touchArmed = false
      touchDragging = false
      touchProgress = 0
      if (openRef.current || e.touches.length !== 1) return

      const target = e.target
      if (target instanceof Element && target.closest('input, textarea, select, [draggable="true"]')) return

      const mainEl = document.querySelector('.main-content')
      if (isTargetExcludedFromSpotlight(target, mainEl)) return
      if (mainEl.scrollTop > 1) return

      touchArmed = true
      touchStartY = e.touches[0].clientY
      touchStartX = e.touches[0].clientX
    }

    const handleTouchMove = (e) => {
      if (!touchArmed || openRef.current || e.touches.length !== 1) return
      const mainEl = document.querySelector('.main-content')
      if (!mainEl || mainEl.scrollTop > 1) {
        touchArmed = false
        if (touchDragging) {
          touchDragging = false
          resetPull(true)
        }
        return
      }

      const dy = e.touches[0].clientY - touchStartY
      const dx = Math.abs(e.touches[0].clientX - touchStartX)

      if (dy < -6 || (!touchDragging && dx > Math.max(dy, 0) * 0.85)) {
        touchArmed = false
        if (touchDragging) {
          touchDragging = false
          resetPull(true)
        }
        return
      }

      const { progress, offset, engaged } = computeTouchPullProgress(dy)
      if (!engaged) return

      touchDragging = true
      touchProgress = progress
      if (e.cancelable) e.preventDefault()

      applyMainShift(offset * 0.65, false)
      setPullState({ progress, mode: 'touch' })
    }

    const handleTouchEnd = () => {
      if (!touchArmed && !touchDragging) return
      const shouldOpen = touchDragging && touchProgress >= 1
      touchArmed = false
      touchDragging = false
      touchProgress = 0

      if (shouldOpen) {
        openSpotlight()
      } else {
        resetPull(true)
      }
    }

    window.addEventListener('scroll', handleScroll, { capture: true, passive: true })
    window.addEventListener('wheel', handleWheel, { passive: true })
    window.addEventListener('touchstart', handleTouchStart, { passive: true })
    window.addEventListener('touchmove', handleTouchMove, { passive: false })
    window.addEventListener('touchend', handleTouchEnd, { passive: true })
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true })

    return () => {
      window.removeEventListener('scroll', handleScroll, { capture: true })
      window.removeEventListener('wheel', handleWheel)
      window.removeEventListener('touchstart', handleTouchStart)
      window.removeEventListener('touchmove', handleTouchMove)
      window.removeEventListener('touchend', handleTouchEnd)
      window.removeEventListener('touchcancel', handleTouchEnd)
      resetPull(false)
    }
  }, [applyMainShift, openSpotlight, resetPull])

  useEffect(() => {
    if (open) {
      setQuery('')
      setSelectedIndex(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open])

  const cachedRecords = useMemo(() => {
    if (!open || !user?.id || role === 'manager') return []
    const items = []
    const dash = readCache(`axon_home_dashboard_${user.id}`, 7 * 24 * 60 * 60 * 1000)
    if (dash?.classes) {
      const seenSubjects = new Set()
      for (const cls of dash.classes) {
        if (!cls.subject || seenSubjects.has(cls.subject)) continue
        seenSubjects.add(cls.subject)
        items.push({
          id: `subj-${cls.subject}`,
          title: `Ask AI about ${cls.subject}`,
          subtitle: `${cls.day || ''} ${cls.start_time || ''} · ${cls.classroom || 'Timetable'}`.trim(),
          path: `/ai-helper?subject=${encodeURIComponent(cls.subject)}`,
          icon: Bot,
          group: 'Your Courses'
        })
      }
    }
    if (dash?.assignments) {
      for (const a of dash.assignments.slice(0, 6)) {
        items.push({
          id: `assign-${a.id}`,
          title: a.title,
          subtitle: `Assignment · ${a.subject || 'General'} · Due ${a.deadline || 'TBA'}`,
          path: '/assignments',
          icon: CheckSquare,
          group: 'Upcoming Assignments'
        })
      }
    }
    if (dash?.exams) {
      for (const ex of dash.exams.slice(0, 6)) {
        items.push({
          id: `exam-${ex.id}`,
          title: `${ex.subject} (${ex.exam_type || 'Exam'})`,
          subtitle: `Exam · ${ex.exam_date || ''} · ${ex.venue || 'TBA'}`,
          path: '/exams',
          icon: BookOpen,
          group: 'Upcoming Exams'
        })
      }
    }
    return items
  }, [open, user?.id, role])

  const allItems = useMemo(() => {
    const base = role === 'manager' ? MANAGER_COMMANDS : STUDENT_COMMANDS
    return [...base, ...cachedRecords]
  }, [role, cachedRecords])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return allItems.slice(0, 12)
    return allItems.filter(item =>
      `${item.title} ${item.subtitle} ${item.group}`.toLowerCase().includes(q)
    ).slice(0, 14)
  }, [allItems, query])

  useEffect(() => {
    setSelectedIndex(0)
  }, [query])

  function runItem(item) {
    if (!item) return
    closeSpotlight()
    if (item.path) navigate(item.path)
  }

  function handleInputKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      ignoreMouseSelectRef.current = true
      setSelectedIndex(prev => {
        const next = filtered.length ? (prev + 1) % filtered.length : 0
        itemRefs.current[next]?.scrollIntoView({ block: 'nearest' })
        return next
      })
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      ignoreMouseSelectRef.current = true
      setSelectedIndex(prev => {
        const next = filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        itemRefs.current[next]?.scrollIntoView({ block: 'nearest' })
        return next
      })
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault()
      runItem(filtered[selectedIndex])
    }
  }

  const labels = PULL_LABELS[language] || PULL_LABELS.en
  const showPullPreview = !open && pullState.progress > 0.02
  const pullText = pullState.progress >= 0.99
    ? labels.release
    : pullState.mode === 'touch'
      ? labels.touchPull
      : labels.wheelPull

  return createPortal(
    <>
      {showPullPreview && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[75] flex items-start justify-center"
        >
          <div
            className="absolute inset-0 bg-slate-900/15 dark:bg-slate-950/30 transition-opacity duration-75"
            style={{
              opacity: Math.min(1, pullState.progress * 0.85),
              backdropFilter: `blur(${(pullState.progress * 8).toFixed(1)}px)`,
              WebkitBackdropFilter: `blur(${(pullState.progress * 8).toFixed(1)}px)`
            }}
          />
          <div
            className="relative mt-[max(env(safe-area-inset-top,0px),14px)] flex items-center gap-2.5 rounded-full border border-slate-200/80 bg-white/85 px-4 py-2.5 text-slate-900 shadow-[0_14px_38px_-10px_rgba(15,23,42,0.3)] backdrop-blur-2xl backdrop-saturate-150 dark:border-white/20 dark:bg-slate-800/80 dark:text-white dark:shadow-[0_16px_40px_-10px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.14)]"
            style={{
              transform: `translate3d(0, ${(-22 + pullState.progress * 38).toFixed(1)}px, 0) scale(${(0.92 + pullState.progress * 0.08).toFixed(3)})`,
              opacity: Math.min(1, 0.25 + pullState.progress * 0.95)
            }}
          >
            <div className="relative grid h-6 w-6 place-items-center">
              <svg className="h-6 w-6 -rotate-90" viewBox="0 0 24 24">
                <circle
                  cx="12"
                  cy="12"
                  r="10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="text-slate-300/60 dark:text-white/15"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={62.83}
                  strokeDashoffset={(62.83 * (1 - pullState.progress)).toFixed(2)}
                  className="text-theme-500 dark:text-theme-400"
                />
              </svg>
              <Search className="absolute h-3 w-3 text-theme-600 dark:text-theme-300" />
            </div>
            <span className="text-xs font-semibold tracking-tight">{pullText}</span>
          </div>
        </div>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            key="spotlight-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Spotlight search"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="fixed inset-0 z-[80] flex items-start justify-center bg-slate-900/20 px-4 pt-[max(11vh,4.5rem)] backdrop-blur-md dark:bg-slate-950/35"
            onClick={e => { if (e.target === e.currentTarget) closeSpotlight() }}
          >
            <motion.div
              key="spotlight-panel"
              initial={{ opacity: 0, y: -26, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.78 }}
              className="w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white/90 shadow-[0_24px_70px_-15px_rgba(15,23,42,0.3)] backdrop-blur-2xl backdrop-saturate-150 dark:border-white/20 dark:bg-slate-800/80 dark:shadow-[0_24px_70px_-15px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.14)]"
            >
              <div className="flex items-center gap-3 border-b border-slate-200/70 bg-white/30 px-4 py-3.5 dark:border-white/15 dark:bg-white/[0.04]">
                <Search className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-300" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Jump to page or search courses, assignments & exams..."
                  aria-label="Search commands and workspace items"
                  className="w-full bg-transparent text-sm text-slate-900 placeholder-slate-400 outline-none dark:text-white dark:placeholder-slate-300/80"
                />
                <button
                  type="button"
                  onClick={closeSpotlight}
                  aria-label="Close Spotlight search"
                  className="!min-h-0 !min-w-0 rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-white/15 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div
                className="max-h-[55vh] overflow-y-auto p-2 scrollbar-hide"
                onMouseMove={() => { ignoreMouseSelectRef.current = false }}
              >
                {filtered.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-300">No matching pages or records.</p>
                ) : (
                  <LayoutGroup id="spotlight-list">
                    <div className="relative flex flex-col gap-0.5">
                      {filtered.map((item, idx) => {
                        const Icon = item.icon
                        const active = idx === selectedIndex
                        return (
                          <button
                            key={item.id}
                            ref={el => { itemRefs.current[idx] = el }}
                            type="button"
                            onMouseEnter={() => {
                              if (!ignoreMouseSelectRef.current) setSelectedIndex(idx)
                            }}
                            onClick={() => runItem(item)}
                            className={`relative flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left outline-none ${
                              active ? 'text-white' : 'text-slate-700 dark:text-slate-100'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="spotlight-active-pill"
                                transition={{ type: 'spring', stiffness: 650, damping: 44, mass: 0.7 }}
                                className="pointer-events-none absolute inset-0 rounded-2xl bg-theme-500 shadow-md shadow-theme-500/30"
                              />
                            )}
                            <div className="relative z-10 flex min-w-0 items-center gap-3">
                              <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl transition-colors duration-100 ${
                                active
                                  ? 'bg-white/20 text-white'
                                  : 'bg-slate-900/5 text-theme-600 dark:bg-white/10 dark:text-theme-300'
                              }`}>
                                <Icon className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">{item.title}</p>
                                <p className={`truncate text-xs transition-colors duration-100 ${active ? 'text-white/85' : 'text-slate-500 dark:text-slate-300'}`}>{item.subtitle}</p>
                              </div>
                            </div>
                            <div className="relative z-10 flex shrink-0 items-center gap-2">
                              <span className={`rounded-lg px-2 py-0.5 text-[10px] font-medium transition-colors duration-100 ${active ? 'bg-white/20 text-white' : 'bg-slate-900/5 text-slate-500 dark:bg-white/10 dark:text-slate-200'}`}>{item.group}</span>
                              {active && <CornerDownLeft className="h-3.5 w-3.5 text-white" />}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </LayoutGroup>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-200/70 bg-white/25 px-4 py-2 text-[11px] text-slate-500 dark:border-white/15 dark:bg-white/[0.04] dark:text-slate-300">
                <span>↑↓ Navigate · Enter Select · Esc Close</span>
                <span className="font-mono text-slate-400 dark:text-slate-300/80">Ctrl/⌘ K</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>,
    document.body
  )
}
