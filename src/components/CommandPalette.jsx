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
  Timer,
  Users,
  X
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { readCache } from '../lib/cache'

const STUDENT_COMMANDS = [
  { id: 'nav-home', title: 'Home Dashboard', subtitle: 'Today overview, classes & streak', path: '/home', icon: LayoutDashboard, group: 'Navigate' },
  { id: 'nav-timetable', title: 'Timetable', subtitle: 'Weekly classes, OCR import & .ics export', path: '/timetable', icon: CalendarDays, group: 'Navigate' },
  { id: 'nav-health', title: 'Health & Nutrition', subtitle: 'Exercise streaks, XP & AI food scanner', path: '/health', icon: Flame, group: 'Navigate' },
  { id: 'nav-assignments', title: 'Assignments', subtitle: 'Deadlines, priorities & status', path: '/assignments', icon: CheckSquare, group: 'Navigate' },
  { id: 'nav-exams', title: 'Exams', subtitle: 'Exam countdowns, venues & calendar export', path: '/exams', icon: BookOpen, group: 'Navigate' },
  { id: 'nav-results', title: 'Exam Results & CGPA', subtitle: 'Semester GPA, CGPA & mark simulator', path: '/results', icon: Award, group: 'Navigate' },
  { id: 'nav-ai', title: 'AI Study Helper', subtitle: 'Ask Axon, voice input & multi-session chat', path: '/ai-helper', icon: Bot, group: 'Navigate' },
  { id: 'nav-reminders', title: 'Reminders', subtitle: 'Custom alerts & push schedule', path: '/reminders', icon: Bell, group: 'Navigate' },
  { id: 'nav-settings', title: 'Settings', subtitle: 'Profile, notifications, language & export', path: '/settings', icon: Settings, group: 'Navigate' },
  { id: 'act-focus', title: 'Start Focus Timer (Pomodoro)', subtitle: '25m / 50m distraction-free study block (+XP)', action: 'focus', icon: Timer, group: 'Quick Actions' }
]

const MANAGER_COMMANDS = [
  { id: 'mgr-dash', title: 'Manager Dashboard', subtitle: 'Platform KPIs & overview', path: '/manager', icon: LayoutDashboard, group: 'Manager' },
  { id: 'mgr-students', title: 'Students Directory', subtitle: 'Inspect & manage student accounts', path: '/manager/students', icon: Users, group: 'Manager' },
  { id: 'mgr-announce', title: 'Announcements', subtitle: '3-in-1 broadcast composer', path: '/manager/announcements', icon: Bell, group: 'Manager' },
  { id: 'mgr-ai', title: 'Manager AI Assistant', subtitle: 'Query cohort data with AI', path: '/manager/ai-helper', icon: Bot, group: 'Manager' },
  { id: 'mgr-settings', title: 'Manager Settings', subtitle: 'Account & system configuration', path: '/manager/settings', icon: Settings, group: 'Manager' }
]

export default function CommandPalette({ user, role = 'student', onOpenFocusTimer }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef(null)

  useEffect(() => {
    const handleKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(prev => !prev)
      } else if (e.key === 'Escape' && open) {
        setOpen(false)
      }
    }
    const handleOpenEvent = () => setOpen(true)

    window.addEventListener('keydown', handleKey)
    window.addEventListener('axon:open-command-palette', handleOpenEvent)
    return () => {
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('axon:open-command-palette', handleOpenEvent)
    }
  }, [open])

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
    setOpen(false)
    if (item.action === 'focus') {
      onOpenFocusTimer?.()
      return
    }
    if (item.path) navigate(item.path)
  }

  function handleInputKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex(prev => (filtered.length ? (prev + 1) % filtered.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex(prev => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0))
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault()
      runItem(filtered[selectedIndex])
    }
  }

  if (!open) return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-[80] flex items-start justify-center bg-black/75 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-[#0F172A] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Jump to page, search courses/exams, or start focus timer..."
            aria-label="Search commands and workspace items"
            className="w-full bg-transparent text-sm text-white placeholder-slate-400 outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close command palette"
            className="!min-h-0 !min-w-0 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 scrollbar-hide">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">No matching pages or records.</p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon
              const active = idx === selectedIndex
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => runItem(item)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    active ? 'bg-theme-500/20 text-white' : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${active ? 'bg-theme-500 text-white' : 'bg-white/5 text-theme-300'}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{item.title}</p>
                      <p className="truncate text-xs text-slate-400">{item.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-medium text-slate-400">{item.group}</span>
                    {active && <CornerDownLeft className="h-3.5 w-3.5 text-theme-300" />}
                  </div>
                </button>
              )
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 px-4 py-2 text-[11px] text-slate-400">
          <span>↑↓ Navigate · Enter Select · Esc Close</span>
          <span className="font-mono text-slate-500">Ctrl/⌘ K</span>
        </div>
      </div>
    </div>,
    document.body
  )
}
