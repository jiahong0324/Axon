import { Award, Calendar, CheckCircle2, Sparkles, ShieldCheck } from 'lucide-react'

const STUDENT_USE_CASES = [
  {
    name: 'Weekly Timetable',
    role: 'Screenshot Import & Multi-Profile Sync',
    university: 'Lectures, Tutorials & Practicals',
    avatar: 'TT',
    avatarBg: 'bg-blue-600',
    icon: Calendar,
    quote: 'Snap a screenshot of your university portal timetable and let Axon parse every lecture, tutorial, and classroom into a clean weekly view in seconds.',
    highlight: 'AI Screenshot Import'
  },
  {
    name: 'Coursework & Deadlines',
    role: 'Priority Queue & Smart Alerts',
    university: 'Assignments & Group Projects',
    avatar: 'CW',
    avatarBg: 'bg-emerald-600',
    icon: CheckCircle2,
    quote: 'Track every submission by subject, deadline, and urgency with automated background push reminders before due dates creep up on you.',
    highlight: 'Never miss a due date'
  },
  {
    name: 'Exam & GPA Planning',
    role: 'Countdowns & Result Tracking',
    university: 'Midterms, Finals & CGPA',
    avatar: 'EX',
    avatarBg: 'bg-purple-600',
    icon: Award,
    quote: 'Keep exam dates, venues, and countdown timers in one workspace, and calculate semester GPA and CGPA projections as results come out.',
    highlight: 'Built for exam season'
  },
  {
    name: '24/7 AI Study Helper',
    role: 'Context-Aware Academic Companion',
    university: 'Schedules, Notes & Math Support',
    avatar: 'AI',
    avatarBg: 'bg-amber-600',
    icon: Sparkles,
    quote: 'Ask Axon to summarize concepts, render LaTeX equations, build revision plans around your real schedule, or add classes directly from chat.',
    highlight: 'Works on web & mobile'
  }
]

export default function LandingTestimonials() {
  return (
    <section className="border-t border-slate-200 bg-slate-100/60 dark:border-white/10 dark:bg-slate-900/40 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-theme-200 bg-theme-50 px-4 py-1.5 text-xs font-bold text-theme-700 dark:border-theme-500/20 dark:bg-theme-500/10 dark:text-theme-300 mb-3">
            <Award className="h-3.5 w-3.5" /> Built for Real University Workflows
          </div>
          <h2 className="font-heading text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-5xl">
            Designed by a student, for students everywhere.
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-600 dark:text-slate-300">
            Instead of juggling five disconnected apps across your semester, Axon brings every academic routine into one fast, installable workspace.
          </p>

          {/* Product Highlights Banner */}
          <div className="mt-6 inline-flex flex-wrap items-center justify-center gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-3 shadow-sm dark:border-white/10 dark:bg-slate-950">
            <div className="flex items-center gap-1.5 text-emerald-500">
              <ShieldCheck className="h-4 w-4" />
              <span className="font-heading font-extrabold text-slate-900 dark:text-white text-sm">
                Free for Students
              </span>
            </div>
            <span className="hidden sm:inline text-slate-300 dark:text-slate-700">&bull;</span>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Instant Guest Preview &middot; Installable PWA &middot; Cloud Synced
            </span>
          </div>
        </div>

        {/* Use-Cases Grid */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {STUDENT_USE_CASES.map((item, idx) => {
            const Icon = item.icon
            return (
              <div
                key={idx}
                className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl dark:border-white/10 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white ${item.avatarBg}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="rounded-full bg-slate-100 dark:bg-white/5 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      {item.highlight}
                    </span>
                  </div>
                  <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">
                    {item.quote}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-white/5 flex items-center gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-bold text-white text-xs ${item.avatarBg}`}>
                    {item.avatar}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-950 dark:text-white truncate">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {item.role}
                    </p>
                    <p className="text-[11px] font-medium text-theme-600 dark:text-theme-400 truncate">
                      {item.university}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Platform Capabilities Bar */}
        <div className="mt-12 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900 grid gap-6 sm:grid-cols-3 text-center">
          <div>
            <p className="font-heading text-3xl font-black text-theme-600 dark:text-theme-400">All-in-One</p>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">Timetable, Tasks, Exams, GPA &amp; Health</p>
          </div>
          <div>
            <p className="font-heading text-3xl font-black text-emerald-600 dark:text-emerald-400">Zero Ads</p>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">Privacy-First Workspace Built for Focus</p>
          </div>
          <div>
            <p className="font-heading text-3xl font-black text-purple-600 dark:text-purple-400">iOS &amp; Android</p>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">Installable PWA with Background Push Alerts</p>
          </div>
        </div>
      </div>
    </section>
  )
}
