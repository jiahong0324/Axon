import { useState, useEffect } from 'react'
import { Link, Outlet, useNavigate, useLocation } from 'react-router-dom'
import { ChevronRight, Globe, Menu, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import SplashLoading from '../../components/SplashLoading'
import { useLanguage } from '../../components/LanguageProvider'

const LANDING_NAV_COPY = {
  en: { home: 'Home', helo: 'Helo', blog: 'Blog', faq: 'FAQ', contact: 'Contact', dashboard: 'Go to Dashboard', signIn: 'Sign In', getStarted: 'Get Started', footerDesc: 'A student productivity platform for timetables, assignments, exams, CGPA tracking, health & nutrition, and streaming AI study support.' },
  zh: { home: '首页', helo: '关于', blog: '博客', faq: '常见问题', contact: '联系我们', dashboard: '进入工作台', signIn: '登录', getStarted: '立即开始', footerDesc: '集课表管理、作业追踪、考试倒计时、CGPA 模拟、运动饮食与流式 AI 学习助手于一体的大学生效率平台。' },
  bm: { home: 'Utama', helo: 'Helo', blog: 'Blog', faq: 'Soalan Lazim', contact: 'Hubungi', dashboard: 'Ke Papan Pemuka', signIn: 'Log Masuk', getStarted: 'Mula Sekarang', footerDesc: 'Platform produktiviti pelajar untuk jadual waktu, tugasan, peperiksaan, CGPA, kesihatan dan pembantu belajar AI.' }
}

function FooterGroup({ title, links, searchStr = '' }) {
  return (
    <div>
      <h3 className="text-sm font-extrabold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">{title}</h3>
      <div className="mt-4 grid gap-3">
        {links.map(([label, href]) => (
          <Link key={`${title}-${label}`} to={`${href}${searchStr}`} className="text-sm font-semibold text-slate-700 transition hover:text-theme-600 dark:text-slate-300 dark:hover:text-white">
            {label}
          </Link>
        ))}
      </div>
    </div>
  )
}

export default function LandingLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const { language, changeLanguage } = useLanguage()
  const copy = LANDING_NAV_COPY[language] || LANDING_NAV_COPY.en
  const [hasSession, setHasSession] = useState(false)
  const [sessionLoading, setSessionLoading] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)

  const isViewing = new URLSearchParams(location.search).get('view') === 'true'
  const searchStr = isViewing ? '?view=true' : ''

  useEffect(() => {
    // Safety fallback: ensure loading screen is dismissed after 1.5 seconds maximum
    const timer = setTimeout(() => {
      console.warn("LandingLayout auth check timed out, forcing load screen to clear");
      setSessionLoading(false)
    }, 1500)

    try {
      supabase.auth.getSession().then(({ data }) => {
        clearTimeout(timer)
        const session = data?.session || null
        setHasSession(!!session)
        if (session && !isViewing) {
          navigate(`/home${location.search || ''}`, { replace: true })
        } else {
          setSessionLoading(false)
        }
      }).catch((err) => {
        console.error("LandingLayout getSession error:", err)
        clearTimeout(timer)
        setSessionLoading(false)
      })

      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        setHasSession(!!session)
        if (session && !isViewing) {
          navigate(`/home${location.search || ''}`, { replace: true })
        }
      })

      return () => {
        clearTimeout(timer)
        if (subscription && typeof subscription.unsubscribe === 'function') {
          subscription.unsubscribe()
        }
      }
    } catch (err) {
      console.error("LandingLayout auth init error:", err)
      clearTimeout(timer)
      setSessionLoading(false)
    }
  }, [navigate, isViewing, location.search])

  useEffect(() => {
    if (!sessionLoading && (!hasSession || isViewing)) {
      window.hidePrerenderSplash?.()
    }
  }, [sessionLoading, hasSession, isViewing])

  useEffect(() => {
    // Close menu when route changes
    setMenuOpen(false)
    // Reset scroll position for the main container
    const container = document.getElementById('main-scroll-container')
    if (container) container.scrollTo(0, 0)
  }, [location.pathname])

  if (sessionLoading && !isViewing) return <SplashLoading />

  const navLinks = [
    [copy.home, '/'],
    [copy.helo, '/helo'],
    [copy.blog, '/blog'],
    [copy.faq, '/faq'],
    [copy.contact, '/contact']
  ]

  return (
    <div id="main-scroll-container" className="h-screen h-[100dvh] overflow-y-auto bg-slate-50 text-slate-950 scrollbar-hide dark:bg-slate-950 dark:text-white">
      <header className="pt-safe sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/90">
        <nav className="relative mx-auto flex max-w-7xl items-center justify-between px-5 py-4 md:px-8">
          <Link to="/" className="flex items-center gap-3" aria-label="Axon home">
            <img src="/icons/logo.png" alt="Axon Logo" className="h-10 w-10 rounded-xl shadow-sm" />
            <span className="font-heading text-2xl font-bold tracking-tight text-slate-950 dark:text-white">Axon</span>
          </Link>

          <div className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-7 lg:flex">
            {navLinks.map(([label, href]) => (
              <Link key={href} to={`${href}${searchStr}`} className={`text-sm font-semibold transition-colors hover:text-theme-600 dark:hover:text-white ${location.pathname === href ? 'text-theme-600 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                {label}
              </Link>
            ))}
          </div>

          <div className="hidden items-center gap-3 lg:flex">
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/70 p-1 dark:border-white/10 dark:bg-white/5" role="group" aria-label="Language switcher">
              <Globe className="ml-1.5 h-3.5 w-3.5 text-slate-400" />
              {[['en', 'EN'], ['zh', '中文'], ['bm', 'BM']].map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => changeLanguage(code)}
                  className={`!min-h-0 !min-w-0 rounded-lg px-2 py-1 text-xs font-bold transition-colors ${
                    language === code ? 'bg-theme-600 text-white' : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {hasSession ? (
              <Link to="/onboarding" className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-theme-600 px-5 text-sm font-semibold text-white shadow-lg shadow-theme-600/20 transition hover:bg-theme-700">
                {copy.dashboard}
              </Link>
            ) : (
              <>
                <Link to="/login" className="inline-flex min-h-[44px] items-center justify-center rounded-xl px-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10">
                  {copy.signIn}
                </Link>
                <Link to="/register" className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-theme-600 px-5 text-sm font-semibold text-white shadow-lg shadow-theme-600/20 transition hover:bg-theme-700">
                  {copy.getStarted}
                </Link>
              </>
            )}
          </div>

          <button
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-700 dark:border-white/10 dark:text-slate-200 lg:hidden"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle navigation"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </nav>

        <div className={`absolute inset-x-4 top-[calc(100%+0.5rem)] overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl transition-all duration-300 dark:border-white/10 dark:bg-slate-950 lg:hidden ${menuOpen ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-8 opacity-0'}`}>
          <div className="flex flex-col gap-1">
            {navLinks.map(([label, href]) => (
              <Link key={href} to={`${href}${searchStr}`} onClick={() => setMenuOpen(false)} className="group flex items-center justify-between rounded-2xl px-4 py-4 text-base font-bold text-slate-900 transition-all hover:bg-slate-100/50 hover:pl-6 dark:text-white dark:hover:bg-white/10">
                {label}
                <ChevronRight className="h-5 w-5 opacity-40 transition-transform group-hover:translate-x-1 group-hover:opacity-100" />
              </Link>
            ))}
            <div className="my-3 h-px bg-slate-200/50 dark:bg-white/10" />
            <div className="mb-3 flex items-center justify-center gap-2">
              {[['en', 'English'], ['zh', '中文'], ['bm', 'BM']].map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => changeLanguage(code)}
                  className={`flex-1 rounded-xl py-2 text-xs font-bold transition-colors ${
                    language === code ? 'bg-theme-600 text-white' : 'border border-slate-200 text-slate-600 dark:border-white/10 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {hasSession ? (
                <Link to="/onboarding" className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-2xl bg-theme-600 px-5 text-sm font-bold text-white shadow-lg shadow-theme-600/30 transition hover:bg-theme-700">
                  {copy.dashboard}
                </Link>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMenuOpen(false)} className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-2xl border border-slate-200 px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5">
                    {copy.signIn}
                  </Link>
                  <Link to="/register" onClick={() => setMenuOpen(false)} className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-2xl bg-theme-600 px-4 text-sm font-bold text-white shadow-lg shadow-theme-600/30 transition hover:bg-theme-700">
                    {copy.getStarted}
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <main>
        <Outlet context={{ hasSession, searchStr }} />
      </main>

      <footer className="border-t border-slate-200 bg-white dark:border-white/10 dark:bg-slate-950 mt-16">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 md:grid-cols-[1.2fr_1fr_1fr] md:px-8">
          <div>
            <div className="flex items-center gap-3">
              <img src="/icons/logo.png" alt="Axon Logo" className="h-9 w-9 rounded-xl" />
              <span className="font-heading text-xl font-bold">Axon</span>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-6 text-slate-600 dark:text-slate-400">
              {copy.footerDesc}
            </p>
          </div>
          <FooterGroup title="Product" links={navLinks} searchStr={searchStr} />
          <FooterGroup title="Account" links={hasSession ? [['Dashboard', '/onboarding'], ['Terms and Conditions', '/terms'], ['Privacy Policy', '/privacy']] : [['Sign In', '/login'], ['Get Started', '/register'], ['Terms and Conditions', '/terms'], ['Privacy Policy', '/privacy']]} searchStr="" />
        </div>
        <div className="border-t border-slate-200 px-5 py-5 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-500 flex flex-wrap items-center justify-between gap-4 max-w-7xl mx-auto md:px-8">
          <div>&copy; {new Date().getFullYear()} Axon App. All rights reserved.</div>
          <div className="flex items-center gap-6 text-xs">
            <Link to="/terms" className="hover:text-theme-600 dark:hover:text-white transition-colors">Terms of Service</Link>
            <Link to="/privacy" className="hover:text-theme-600 dark:hover:text-white transition-colors">Privacy Policy</Link>
            <Link to="/contact" className="hover:text-theme-600 dark:hover:text-white transition-colors">Support</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
