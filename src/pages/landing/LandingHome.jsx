import { useState, useEffect } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { ArrowRight, Award, Calendar, CheckCircle, Flame, Play, Sparkles, Bell, BookOpen, Smartphone, AlertCircle, Dumbbell } from 'lucide-react'
import { SectionIntro } from './LandingShared'
import { supabase, createProfile } from '../../lib/supabase'
import { useToast } from '../../components/Toast'
import { useLanguage } from '../../components/LanguageProvider'
import SEO from '../../components/SEO'
import Modal from '../../components/Modal'
import PromoVideoSection from './PromoVideoSection'
import LandingShowcase from './LandingShowcase'
import LandingTestimonials from './LandingTestimonials'

const LANDING_COPY = {
  en: {
    eyebrow: 'All-in-one AI student platform',
    heroTitle: 'Your academic life, organized in one place.',
    heroDesc: 'Import timetables from screenshots, share free slots with friends, track assignments, exams, CGPA, health streaks, and meals — backed by a streaming AI study helper.',
    ctaDashboard: 'Go to Dashboard',
    ctaStart: 'Get Started',
    ctaWatch: 'Watch 45s Demo',
    ctaInstall: 'Install App',
    stat1Label: 'Core Modules',
    stat2Label: 'Streaming AI',
    stat3Label: 'Multi-device',
    featuresEyebrow: 'Features',
    featuresTitle: 'Everything students need to stay ahead',
    featuresDesc: 'Built for real campus routines — from screenshot timetable import and CGPA simulation to AI food scanning and focus blocks.',
    howEyebrow: 'How it works',
    howTitle: 'Start simple, then let Axon keep you steady',
    howDesc: 'Quick setup, clear tracking, and fewer forgotten deadlines across every semester.'
  },
  zh: {
    eyebrow: '一体化 AI 大学生效率平台',
    heroTitle: '你的大学生活，一个平台全搞定。',
    heroDesc: '支持截图导入课表、好友找共同空档、导出日历、追踪作业与考试、多高校 CGPA 模拟、运动连胜与 AI 拍照识餐，还有流式 AI 学习助手随时待命。',
    ctaDashboard: '进入工作台',
    ctaStart: '立即免费开始',
    ctaWatch: '看 45 秒宣传片',
    ctaInstall: '安装到手机',
    stat1Label: '核心学习模块',
    stat2Label: '流式 AI 助手',
    stat3Label: '多端云同步',
    featuresEyebrow: '核心功能',
    featuresTitle: '覆盖大学日常的每一环',
    featuresDesc: '从截图一键建课表、多高校 GPA 模拟到 AI 识餐打卡与番茄专注计时，告别在五六个 App 间来回切换。',
    howEyebrow: '上手流程',
    howTitle: '三步开启井井有条的新学期',
    howDesc: '极简配置、清晰追踪，让每门课的作业与考试都尽在掌握。'
  },
  bm: {
    eyebrow: 'Platform pelajar AI serba lengkap',
    heroTitle: 'Kehidupan akademik anda, tersusun di satu tempat.',
    heroDesc: 'Import jadual daripada tangkapan skrin, cari masa lapang bersama rakan, jejak tugasan, peperiksaan, CGPA, kesihatan & pemakanan, serta pembantu belajar AI masa nyata.',
    ctaDashboard: 'Ke Papan Pemuka',
    ctaStart: 'Mula Sekarang',
    ctaWatch: 'Tonton Demo 45s',
    ctaInstall: 'Pasang Aplikasi',
    stat1Label: 'Modul Utama',
    stat2Label: 'AI Masa Nyata',
    stat3Label: 'Segerak Awan',
    featuresEyebrow: 'Ciri Utama',
    featuresTitle: 'Semua keperluan pelajar untuk kekal teratur',
    featuresDesc: 'Direka untuk rutin kampus sebenar — daripada import jadual & simulator CGPA hingga pengimbas makanan AI dan pemasa fokus.',
    howEyebrow: 'Cara ia berfungsi',
    howTitle: 'Mula dengan mudah, kekal konsisten setiap semester',
    howDesc: 'Persediaan pantas, penjejakan jelas, dan tiada lagi tarikh akhir yang terlepas.'
  }
}

const features = [
  {
    icon: Calendar,
    title: 'Smart Timetable, OCR & Free-Slot Sharing',
    desc: 'Import schedules from screenshots, export .ics to Apple/Google Calendar, share read-only links, and find common free slots with classmates.',
    tone: 'bg-theme-100 text-theme-700 dark:bg-theme-500/15 dark:text-theme-300'
  },
  {
    icon: Flame,
    title: 'Health Streaks & AI Food Scanner',
    desc: 'Build workout consistency with XP, 5-slot streak freeze shields, and snap meal photos to log calories and macros automatically with Vision AI.',
    tone: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300'
  },
  {
    icon: Award,
    title: 'Multi-University CGPA & Mark Simulator',
    desc: 'Switch between TAR UMT, Malaysian Public, Private, or International 4.0 grading scales, import result slips, and simulate course marks live.',
    tone: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
  },
  {
    icon: Sparkles,
    title: 'Streaming AI Study Helper (Voice & Vision)',
    desc: 'Organize chats by subject with instant streaming answers, LaTeX math, Whisper voice input, and safe one-click account actions with Undo.',
    tone: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
  },
  {
    icon: CheckCircle,
    title: 'Assignments, Exams & Focus Timer',
    desc: 'Track deadlines, exam venues, and countdowns alongside a built-in Pomodoro focus timer that rewards XP for deep study blocks.',
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
  },
  {
    icon: Bell,
    title: 'Timezone-Aware Push Reminders',
    desc: 'Get background Web Push alerts before lectures, attendance codes, exams, and coursework deadlines — even when the browser is closed.',
    tone: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
  }
]

function FeatureCard({ feature }) {
  const Icon = feature.icon
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md dark:border-white/10 dark:bg-slate-900">
      <div className={`inline-flex h-12 w-12 items-center justify-center rounded-xl ${feature.tone}`}>
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-5 font-heading text-xl font-extrabold text-slate-950 dark:text-white">{feature.title}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{feature.desc}</p>
    </div>
  )
}

function Step({ number, title, desc }) {
  return (
    <div className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900">
      <p className="font-heading text-3xl font-extrabold text-theme-600 dark:text-theme-400">{number}</p>
      <h3 className="mt-4 font-heading text-xl font-extrabold text-slate-950 dark:text-white">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{desc}</p>
    </div>
  )
}

function DashboardPreview() {
  return (
    <div className="relative mx-auto w-full max-w-xl rounded-3xl border border-slate-200/80 bg-white/90 p-4 shadow-2xl backdrop-blur-md dark:border-white/10 dark:bg-slate-900/90">
      <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-white/10">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-rose-500" />
          <span className="h-3 w-3 rounded-full bg-amber-500" />
          <span className="h-3 w-3 rounded-full bg-emerald-500" />
          <span className="ml-2 text-xs font-semibold text-slate-400">axon-dashboard-preview</span>
        </div>
        <span className="rounded-full bg-theme-100 px-3 py-1 text-xs font-bold text-theme-700 dark:bg-theme-500/20 dark:text-theme-300">
          Semester 1
        </span>
      </div>
      <div className="mt-4 space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MiniMetric
            icon={BookOpen}
            label="Today's Classes"
            value="3"
            tone="text-theme-600 dark:text-theme-400"
            border="border-l-theme-500"
          />
          <MiniMetric
            icon={AlertCircle}
            label="Due Soon"
            value="4"
            tone="text-amber-500 dark:text-yellow-400"
            border="border-l-yellow-500"
          />
          <MiniMetric
            icon={Calendar}
            label="Days to Next Exam"
            value="7d"
            tone="text-violet-500 dark:text-purple-400"
            border="border-l-purple-500"
          />
          <MiniMetric
            icon={Dumbbell}
            label="Current Streak"
            value="12 🔥"
            tone="text-orange-500 dark:text-orange-400"
            border="border-l-orange-500"
          />
        </div>
        <div className="grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-slate-900">
            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">Today's Schedule</p>
            <div className="mt-3 space-y-2.5">
              <ScheduleRow time="09:00" title="Data Structures" meta="Lecture Hall A" />
              <ScheduleRow time="13:30" title="Web Development" meta="Practical Lab" />
              <ScheduleRow time="16:00" title="Revision Block" meta="Library" />
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-slate-900">
            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">AI study prompt</p>
            <p className="mt-4 rounded-xl bg-theme-50 p-4 text-sm leading-6 text-theme-900 dark:bg-theme-500/10 dark:text-theme-100">
              Summarize my networking notes and create a 20-minute revision plan.
            </p>
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-800 dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-200">
              Exam countdown: 7 days
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function HeroStat({ value, label }) {
  return (
    <div>
      <p className="font-heading text-2xl font-extrabold text-slate-950 dark:text-white">{value}</p>
      <p className="mt-1 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  )
}

function MiniMetric({ icon: Icon, label, value, tone, border }) {
  return (
    <div className={`rounded-2xl border border-slate-200 ${border ? `border-l-4 ${border}` : ''} bg-white p-3 sm:p-3.5 shadow-sm dark:border-white/10 dark:bg-slate-900 flex flex-col justify-between`}>
      <div className="flex items-center justify-between gap-1">
        <p className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 leading-tight">{label}</p>
        {Icon && <Icon className={`h-4 w-4 shrink-0 ${tone}`} />}
      </div>
      <p className={`mt-2 font-heading text-2xl sm:text-3xl font-extrabold ${tone}`}>{value}</p>
    </div>
  )
}

function ScheduleRow({ time, title, meta }) {
  return (
    <div className="flex items-center gap-3">
      <div className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700 dark:bg-white/10 dark:text-slate-200">{time}</div>
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{title}</p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{meta}</p>
      </div>
    </div>
  )
}

export default function LandingHome() {
  const { hasSession } = useOutletContext()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { language } = useLanguage()
  const copy = LANDING_COPY[language] || LANDING_COPY.en
  const [guestLoading, setGuestLoading] = useState(false)
  const [showInstallGuide, setShowInstallGuide] = useState(false)
  const [activeTab, setActiveTab] = useState('ios')
  const [deferredPrompt, setDeferredPrompt] = useState(() =>
    typeof window !== 'undefined' ? window.__axonDeferredInstallPrompt || null : null
  )

  useEffect(() => {
    const ua = navigator.userAgent || ''
    if (/android/i.test(ua)) {
      setActiveTab('android')
    } else if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      setActiveTab('ios')
    } else {
      setActiveTab('ios')
    }

    const syncPrompt = () => setDeferredPrompt(window.__axonDeferredInstallPrompt || null)
    const handler = (e) => {
      e.preventDefault()
      window.__axonDeferredInstallPrompt = e
      setDeferredPrompt(e)
    }
    window.addEventListener('beforeinstallprompt', handler)
    window.addEventListener('axon-install-prompt-ready', syncPrompt)
    return () => {
      window.removeEventListener('beforeinstallprompt', handler)
      window.removeEventListener('axon-install-prompt-ready', syncPrompt)
    }
  }, [])

  const handleInstallClick = async (tabPreference) => {
    const targetTab = tabPreference || activeTab
    if (tabPreference) {
      setActiveTab(tabPreference)
    }

    if (targetTab === 'android' && deferredPrompt) {
      try {
        deferredPrompt.prompt()
        const { outcome } = await deferredPrompt.userChoice
        if (outcome === 'accepted') {
          setDeferredPrompt(null)
          return
        }
      } catch (err) {
        console.warn('Native install prompt error:', err)
      }
    }

    setShowInstallGuide(true)
  }

  async function handleGuestDemo() {
    setGuestLoading(true)
    try {
      let result = await supabase.auth.signInAnonymously({
        options: { data: { full_name: 'Guest Student' } }
      })
      if (result.error && result.error.message.toLowerCase().includes('anonymous')) {
        const dummyEmail = `guest_${Date.now()}_${Math.random().toString(36).substring(2, 7)}@guest.local`
        const randomBytes = new Uint8Array(16)
        crypto.getRandomValues(randomBytes)
        const randomHex = Array.from(randomBytes, b => b.toString(16).padStart(2, '0')).join('')
        const dummyPassword = `AxonG!${randomHex}`
        result = await supabase.auth.signUp({
          email: dummyEmail,
          password: dummyPassword,
          options: { data: { full_name: 'Guest Student' } }
        })
      }
      if (result.error) throw result.error
      if (result.data?.user) {
        await createProfile(result.data.user, 'student')
        await supabase.from('profiles').update({
          university: 'Guest University',
          course: 'Guest Demo',
          student_id: `GUEST-${result.data.user.id.substring(0, 8)}`
        }).eq('id', result.data.user.id)
      }
      showToast('Welcome to Axon! Exploring as Guest Student.', 'success')
      navigate('/home')
    } catch (err) {
      console.warn('Guest demo error:', err)
      navigate('/login?guest=true')
    } finally {
      setGuestLoading(false)
    }
  }

  return (
    <>
      <SEO
        title="Axon - Your Academic Life, Finally Organized | Smart Student Dashboard"
        description="Plan your timetable, track coursework, prepare for exams, and get 24/7 AI study help in one unified dashboard. Try instantly as guest with no signup required."
        keywords="student planner, academic dashboard, timetable app, assignment tracker, exam countdown, student productivity, AI study helper, university planner"
      />
      <section className="relative overflow-hidden border-b border-slate-200 bg-white dark:border-white/10 dark:bg-slate-950">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,0.14),transparent_34rem),radial-gradient(circle_at_80%_20%,rgba(16,185,129,0.1),transparent_24rem)] dark:bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,0.2),transparent_34rem),radial-gradient(circle_at_80%_20%,rgba(168,85,247,0.14),transparent_24rem)]" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-5 py-16 md:px-8 md:py-20 lg:grid-cols-[1fr_0.9fr] lg:items-center">
          <div>
            <p className="mb-5 inline-flex rounded-full border border-theme-200 bg-theme-50 px-4 py-2 text-sm font-semibold text-theme-700 dark:border-theme-400/20 dark:bg-theme-500/10 dark:text-theme-300">
              {copy.eyebrow}
            </p>
            <h1 className="font-heading text-4xl font-extrabold leading-tight tracking-tight text-slate-950 md:text-6xl dark:text-white">
              {copy.heroTitle}
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-600 dark:text-slate-300">
              {copy.heroDesc}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:flex-wrap">
              {hasSession ? (
                <Link to="/onboarding" className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl bg-theme-600 px-7 text-base font-bold text-white shadow-xl shadow-theme-600/20 transition hover:bg-theme-700">
                  {copy.ctaDashboard} <ArrowRight className="h-5 w-5" />
                </Link>
              ) : (
                <>
                  <Link to="/register" className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl bg-theme-600 px-7 text-base font-bold text-white shadow-xl shadow-theme-600/20 transition hover:bg-theme-700">
                    {copy.ctaStart} <ArrowRight className="h-5 w-5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('axon:play-promo-video'))}
                    className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl border border-theme-500/30 bg-theme-500/10 px-6 text-base font-bold text-theme-200 transition hover:bg-theme-500/20"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {copy.ctaWatch}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInstallClick()}
                    className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-6 text-base font-bold text-slate-800 transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
                  >
                    <Smartphone className="h-5 w-5 text-theme-600 dark:text-theme-400" />
                    {copy.ctaInstall}
                  </button>
                </>
              )}
            </div>
            <div className="mt-10 grid max-w-2xl grid-cols-3 gap-4">
              <HeroStat value="8+" label={copy.stat1Label} />
              <HeroStat value="24/7" label={copy.stat2Label} />
              <HeroStat value="Cloud Sync" label={copy.stat3Label} />
            </div>
          </div>
          <DashboardPreview />
        </div>
      </section>

      {/* Official 45s Promo Video Showcase */}
      <PromoVideoSection />

      {/* Real Product Screenshots & Interactive Tour */}
      <LandingShowcase />

      <section className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-20 border-t border-slate-200 dark:border-white/10">
        <SectionIntro
          eyebrow={copy.featuresEyebrow}
          title={copy.featuresTitle}
          desc={copy.featuresDesc}
        />
        <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {features.map(feature => <FeatureCard key={feature.title} feature={feature} />)}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900/50">
        <div className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-20">
          <SectionIntro
            eyebrow={copy.howEyebrow}
            title={copy.howTitle}
            desc={copy.howDesc}
          />
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            <Step number="01" title="Create your account" desc="Set up your student profile and choose the theme that feels right for your workspace." />
            <Step number="02" title="Add your academic schedule" desc="Enter classes, assignments, exams, and reminders so your dashboard reflects your actual week." />
            <Step number="03" title="Track and improve" desc="Use status updates, countdowns, AI support, and study articles to stay organized over time." />
          </div>
        </div>
      </section>

      {/* Real Student Testimonials & Trust */}
      <LandingTestimonials />

      {/* Mobile Installation Guide Section */}
      <section className="mx-auto max-w-7xl px-5 py-16 md:px-8 border-t border-slate-200 dark:border-white/10">
        <SectionIntro
          eyebrow="Mobile"
          title="Add Axon to Your Home Screen"
          desc="Enjoy a fast, full-screen student workspace on your phone with class notifications — no app store download required."
        />
        <div className="mt-10 grid gap-6 md:grid-cols-2 max-w-3xl mx-auto">
          {/* iOS Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900 flex flex-col justify-between">
            <div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-theme-100 text-theme-700 dark:bg-theme-500/15 dark:text-theme-300">
                <Smartphone className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-xl font-extrabold text-slate-950 dark:text-white">iOS (iPhone & iPad)</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Add to home screen via Safari Share sheet</p>
            </div>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => { setActiveTab('ios'); setShowInstallGuide(true); }}
                className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-theme-600 px-5 text-sm font-bold text-white shadow-lg shadow-theme-600/20 transition hover:bg-theme-700"
              >
                View iOS Guide
              </button>
            </div>
          </div>

          {/* Android Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900 flex flex-col justify-between">
            <div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                <Smartphone className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-xl font-extrabold text-slate-950 dark:text-white">Android</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Add to home screen via Chrome / Browser</p>
            </div>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => { setActiveTab('android'); handleInstallClick('android'); }}
                className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 text-sm font-bold text-slate-800 transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
              >
                {deferredPrompt ? 'Install App' : 'View Android Guide'}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 pt-16 md:px-8">
        <div className="rounded-3xl bg-slate-950 px-6 py-12 text-center text-white shadow-2xl shadow-slate-300/40 dark:bg-slate-900 dark:border dark:border-white/10 dark:shadow-black/20 md:px-10">
          <h2 className="font-heading text-3xl font-extrabold tracking-tight md:text-5xl text-white">
            Start organizing your academic life today.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-slate-300 dark:text-slate-400">
            Build better study habits with a dashboard that keeps your classes, deadlines, exams, reminders, and learning support in one place.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link to={hasSession ? '/onboarding' : '/register'} className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl bg-theme-600 px-8 text-base font-bold text-white transition hover:bg-theme-700 shadow-xl shadow-theme-600/30">
              {hasSession ? 'Go to Dashboard' : 'Get Started Free'} <ArrowRight className="h-5 w-5" />
            </Link>
            {!hasSession && (
              <button
                id="guest-demo-btn"
                type="button"
                onClick={handleGuestDemo}
                disabled={guestLoading}
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-7 text-base font-bold text-white transition hover:bg-white/20"
              >
                <Sparkles className="h-5 w-5 text-emerald-400" />
                <span>Try as guest - no signup</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Install Guide Modal */}
      <Modal
        isOpen={showInstallGuide}
        onClose={() => setShowInstallGuide(false)}
        title="Add Axon to Home Screen"
      >
        <div className="py-2 text-slate-800 dark:text-slate-200">
          {/* Tab Switcher */}
          <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-white/5 mb-5">
            <button
              type="button"
              onClick={() => setActiveTab('ios')}
              className={`flex-1 py-2 text-sm font-bold rounded-lg transition ${
                activeTab === 'ios'
                  ? 'bg-white shadow text-slate-950 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              iPhone / iPad (iOS)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('android')}
              className={`flex-1 py-2 text-sm font-bold rounded-lg transition ${
                activeTab === 'android'
                  ? 'bg-white shadow text-slate-950 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Android
            </button>
          </div>

          {activeTab === 'ios' ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-theme-600 text-white font-bold text-sm">
                  1
                </div>
                <div>
                  <p className="font-semibold text-sm">Tap the Share button in Safari</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    In Safari's bottom toolbar, tap the <strong>Share</strong> icon (the square with an upward arrow ⎋).
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-theme-600 text-white font-bold text-sm">
                  2
                </div>
                <div>
                  <p className="font-semibold text-sm">Select "Add to Home Screen"</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Scroll down the menu, tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong> in the top right.
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-theme-50 p-3 text-xs text-theme-800 dark:bg-theme-500/10 dark:text-theme-300">
                ✨ Launches full-screen without browser address bar, with native push notifications.
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-theme-600 text-white font-bold text-sm">
                  1
                </div>
                <div>
                  <p className="font-semibold text-sm">Tap the Menu button in Chrome</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    In the top right corner of Chrome (or Samsung Internet), tap the <strong>three dots</strong> menu icon (⋮).
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-theme-600 text-white font-bold text-sm">
                  2
                </div>
                <div>
                  <p className="font-semibold text-sm">Select "Install app" or "Add to Home screen"</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>), then tap <strong>Install</strong> to confirm.
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-theme-50 p-3 text-xs text-theme-800 dark:bg-theme-500/10 dark:text-theme-300">
                ✨ Launches full-screen without browser address bar, with native push notifications.
              </div>
            </div>
          )}

          <div className="pt-4">
            <button
              type="button"
              onClick={() => setShowInstallGuide(false)}
              className="w-full btn-primary py-2.5 rounded-xl text-sm font-semibold"
            >
              Got it
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}
