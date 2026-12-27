import { Award, Bell, BookOpen, Bot, CalendarDays, CheckSquare, Flame, LayoutDashboard, LogOut, MoreHorizontal, Search, Settings, Timer, X, MessageSquare, Globe } from 'lucide-react'
import { Suspense, lazy, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { initials } from '../lib/utils'
import { useLanguage } from './LanguageProvider'
import { markExplicitLogout } from '../lib/authEvents'
import { unregisterPushSubscription } from '../lib/pushNotifications'
import { prefetchRoute } from '../lib/routePrefetch'

const FeedbackModal = lazy(() => import('./FeedbackModal'))

const navItems = [
  { label: 'Home', tKey: 'sidebar.home', path: '/home', icon: LayoutDashboard },
  { label: 'Timetable', tKey: 'sidebar.timetable', path: '/timetable', icon: CalendarDays },
  { label: 'Health', tKey: 'sidebar.exercise', path: '/health', icon: Flame },
  { label: 'Assignments', tKey: 'sidebar.assignments', path: '/assignments', icon: CheckSquare },
  { label: 'Exams', tKey: 'sidebar.exams', path: '/exams', icon: BookOpen },
  { label: 'Results', tKey: 'sidebar.results', path: '/results', icon: Award },
  { label: 'AI Helper', tKey: 'sidebar.aiHelper', path: '/ai-helper', icon: Bot },
  { label: 'Reminders', tKey: 'sidebar.reminders', path: '/reminders', icon: Bell },
  { label: 'Settings', tKey: 'sidebar.settings', path: '/settings', icon: Settings }
]

export default function Sidebar({ user }) {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const [moreOpen, setMoreOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const name = user?.user_metadata?.full_name || user?.email || 'Student'
  const mainMobile = navItems.filter(item => ['Home', 'Timetable', 'Health', 'AI Helper'].includes(item.label))
  const moreItems = navItems.filter(item => ['Assignments', 'Exams', 'Results', 'Reminders', 'Settings'].includes(item.label))

  async function logout() {
    await unregisterPushSubscription()
    markExplicitLogout()
    await supabase.auth.signOut()
    navigate('/login')
  }

  const linkClass = ({ isActive }) => `student-nav-link flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-150 ${
    isActive ? 'is-active bg-theme-500 text-white shadow-lg shadow-theme-500/20 font-semibold' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
  }`

  return (
    <>
      <aside className="student-sidebar hidden w-60 shrink-0 border-r border-slate-200 dark:border-white/10 bg-white dark:bg-[#1E293B] p-4 md:flex md:flex-col">
        <div className="mb-4 flex items-center justify-between px-2 shrink-0">
          <div className="flex items-center gap-3">
            <img src="/icons/logo.png" alt="Axon logo" className="h-8 w-8 rounded-lg object-contain" />
            <div>
              <p className="font-heading text-lg font-bold gradient-text">Axon</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('sidebar.tagline')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('axon:open-command-palette'))}
            aria-label="Quick search (Ctrl+K)"
            title="Quick search (Ctrl/⌘ K)"
            className="!min-h-0 !min-w-0 flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <Search className="h-3.5 w-3.5" />
            <span>⌘K</span>
          </button>
        </div>
        <nav className="flex flex-1 flex-col gap-1.5 overflow-y-auto scrollbar-hide py-1">
          {navItems.map(item => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/home'}
              className={linkClass}
              onMouseEnter={() => prefetchRoute(item.path)}
              onFocus={() => prefetchRoute(item.path)}
              onTouchStart={() => prefetchRoute(item.path)}
            >
              <item.icon className="h-5 w-5 shrink-0" />
              <span className="truncate">{item.tKey ? t(item.tKey) : item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-white/10 flex flex-col gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('axon:open-focus-timer'))}
            className="flex min-h-[42px] w-full items-center gap-3 rounded-xl border border-purple-500/25 bg-purple-500/10 px-3.5 py-2 text-sm font-semibold text-purple-300 transition-all duration-200 hover:bg-purple-500/20"
          >
            <Timer className="h-4.5 w-4.5 shrink-0" />
            <span>Focus Timer</span>
          </button>
          <button
            onClick={() => setFeedbackOpen(true)}
            className="feedback-button flex min-h-[44px] w-full items-center gap-3 rounded-xl border border-theme-500/25 bg-theme-500/10 px-3.5 py-2.5 text-sm font-semibold text-theme-500 dark:text-theme-400 transition-all duration-200 hover:bg-theme-500/20 hover:shadow-md hover:shadow-theme-500/10"
          >
            <MessageSquare className="h-5 w-5 shrink-0" />
            <span>{t('common.feedback')}</span>
          </button>
          <div className="student-profile-card rounded-2xl border border-slate-200 dark:border-white/10 p-3">
            <div className="mb-3 flex items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-theme-500 font-semibold text-white">{initials(name)}</div>
              <div className="min-w-0 dd-privacy-mask">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{name}</p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
              </div>
            </div>
            <NavLink to="/?view=true" className="mb-2 flex w-fit items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white">
              <Globe className="h-3.5 w-3.5" /> {t('common.officialWebsite')}
            </NavLink>
            <button onClick={logout} className="btn-ghost w-full justify-start text-red-400 hover:bg-red-500/10 hover:text-red-300">
              <LogOut className="h-4 w-4" /> {t('sidebar.logout')}
            </button>
          </div>
        </div>
      </aside>
      <nav className="bottom-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 gap-1 rounded-t-2xl border-t border-slate-200 dark:border-white/10 bg-white/85 dark:bg-navy-950/85 px-2 pt-2 backdrop-blur-xl md:hidden">
        {mainMobile.map(item => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/home'}
            onMouseEnter={() => prefetchRoute(item.path)}
            onTouchStart={() => prefetchRoute(item.path)}
            className={({ isActive }) => `nav-item relative flex min-h-[56px] flex-col items-center justify-center rounded-xl text-[11px] font-medium ${isActive ? 'text-theme-500 dark:text-theme-400' : 'text-slate-500 dark:text-slate-400'}`}
          >
            {({ isActive }) => <>
              {isActive && <span className="absolute top-1 h-1 w-1 rounded-full bg-theme-400" />}
              <item.icon className="mb-1 h-6 w-6" />
              <span className="max-w-full truncate">{item.tKey ? t(item.tKey) : item.label}</span>
            </>}
          </NavLink>
        ))}
        <button onClick={() => setMoreOpen(true)} className="nav-item flex min-h-[56px] flex-col items-center justify-center rounded-xl text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <MoreHorizontal className="mb-1 h-6 w-6" />
          <span>{t('common.more')}</span>
        </button>
      </nav>
      {moreOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 md:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white dark:bg-navy-900 p-4 pb-safe" onClick={e => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between text-slate-900 dark:text-white">
              <p className="font-semibold">{t('common.more')}</p>
              <button onClick={() => setMoreOpen(false)} className="rounded-lg p-2"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid gap-2">
              {moreItems.map(item => (
                <NavLink key={item.path} to={item.path} onClick={() => setMoreOpen(false)} className="flex min-h-[52px] items-center gap-3 rounded-xl px-3 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5">
                  <item.icon className="h-5 w-5 text-theme-500 dark:text-theme-400" />
                  {item.tKey ? t(item.tKey) : item.label}
                </NavLink>
              ))}
              <div className="my-2 h-px bg-slate-200 dark:bg-white/10" />
              <NavLink to="/?view=true" onClick={() => setMoreOpen(false)} className="flex min-h-[52px] items-center gap-3 rounded-xl px-3 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5">
                <Globe className="h-5 w-5 text-slate-500 dark:text-slate-400" />
                {t('common.officialWebsite')}
              </NavLink>
              <button onClick={logout} className="flex min-h-[52px] items-center gap-3 rounded-xl px-3 text-red-400 hover:bg-red-500/10">
                <LogOut className="h-5 w-5 text-red-400" />
                {t('sidebar.logout')}
              </button>
              <button
                type="button"
                onClick={() => { setMoreOpen(false); window.dispatchEvent(new CustomEvent('axon:open-focus-timer')) }}
                className="flex min-h-[52px] items-center gap-3 rounded-xl px-3 text-purple-300 hover:bg-white/5 font-medium"
              >
                <Timer className="h-5 w-5" />
                Focus Timer (Pomodoro)
              </button>
              <button onClick={() => { setMoreOpen(false); setFeedbackOpen(true) }} className="flex min-h-[52px] items-center gap-3 rounded-xl px-3 text-theme-500 dark:text-theme-400 hover:bg-slate-100 dark:hover:bg-white/5 font-medium">
                <MessageSquare className="h-5 w-5" />
                {t('common.feedback')}
              </button>
            </div>
          </div>
        </div>
      )}
      {feedbackOpen && (
        <Suspense fallback={null}>
          <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
        </Suspense>
      )}
    </>
  )
}
