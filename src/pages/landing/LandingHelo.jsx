import { useRef, useState, useEffect, useMemo, useCallback } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import {
  motion,
  useScroll,
  useTransform,
  useSpring,
  useMotionValueEvent,
  useReducedMotion,
} from 'framer-motion'
import {
  Calendar,
  CheckSquare,
  Clock,
  LayoutDashboard,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Brain,
  GraduationCap,
  BarChart,
  Settings,
  BookOpen,
  AlertTriangle,
  ShieldCheck,
  Zap,
} from 'lucide-react'
import SEO from '../../components/SEO'
import { useLanguage } from '../../components/LanguageProvider'
import { useTheme } from '../../components/ThemeProvider'
import { HELO_COPY, SCENE_COUNT, SCENE_WINDOWS } from './heloContent'

// --- Reusable Glass Panel ---
const GlassPanel = ({ children, className = '', style }) => (
  <div
    className={`backdrop-blur-xl bg-slate-900/75 border border-white/15 shadow-2xl rounded-3xl overflow-hidden ${className}`}
    style={style}
  >
    {children}
  </div>
)

// Helper for crisp scene opacity envelopes (fade in -> full readability plateau -> fade out)
function useSceneOpacity(progress, win, { isFirst = false, isLast = false } = {}) {
  const input = isFirst
    ? [0, win.holdEnd, win.end]
    : isLast
      ? [win.start, win.enterEnd, 1]
      : [win.start, win.enterEnd, win.holdEnd, win.end]
  const output = isFirst ? [1, 1, 0] : isLast ? [0, 1, 1] : [0, 1, 1, 0]
  return useTransform(progress, input, output)
}

// ============================================================================
// Scene 1: The Ecosystem (index 0)
// ============================================================================
function EcosystemScene({ progress, win, copy, isActive, onSkip }) {
  const opacity = useSceneOpacity(progress, win, { isFirst: true })
  const titleOpacity = useTransform(progress, [0, win.holdEnd * 0.72, win.holdEnd], [1, 1, 0])
  const scale = useTransform(progress, [0, win.holdEnd, win.end], [0.92, 1.12, 2.8])
  const rotateCore = useTransform(progress, [0, win.end], [0, 75])
  const counterRotateCore = useTransform(rotateCore, (v) => -v)
  const hintOpacity = useTransform(progress, [0, 0.025], [1, 0])

  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-between pt-24 md:pt-28 pb-20 lg:pb-10 px-4 z-40 pointer-events-none overflow-hidden will-change-transform"
      style={{ opacity }}
    >
      <motion.div className="relative z-50 text-center max-w-3xl" style={{ opacity: titleOpacity }}>
        <h1 className="font-heading text-4xl sm:text-5xl md:text-7xl font-black text-white tracking-tight leading-[1.08] drop-shadow-2xl mb-3">
          {copy.ecosystem.titleLine1}
          <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-theme-400 to-purple-400">
            {copy.ecosystem.titleAccent}
          </span>
        </h1>
        <p className="text-sm sm:text-base md:text-xl text-slate-300 font-medium max-w-2xl mx-auto">
          {copy.ecosystem.subtitle}
        </p>
      </motion.div>

      {/* 3D Orbital System */}
      <motion.div
        className="relative flex-1 w-full flex items-center justify-center will-change-transform"
        style={{ scale }}
      >
        <div className="relative flex items-center justify-center w-0 h-0 transform scale-[0.46] sm:scale-[0.6] md:scale-[0.75] lg:scale-[0.88]">
          <div className="relative w-[760px] h-[760px] flex items-center justify-center [perspective:2000px]">
            <motion.div
              className="relative w-full h-full flex items-center justify-center will-change-transform"
              style={{ rotateX: 58, rotateZ: rotateCore, transformStyle: 'preserve-3d' }}
            >
              {/* Inner Orbit */}
              <div
                className="absolute w-[310px] h-[310px] rounded-full border-2 border-blue-400/35 border-dashed animate-[spin_18s_linear_infinite]"
                style={{ transformStyle: 'preserve-3d' }}
              >
                <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2" style={{ transformStyle: 'preserve-3d' }}>
                  <div className="animate-[spin_18s_linear_infinite_reverse]" style={{ transformStyle: 'preserve-3d' }}>
                    <motion.div
                      className="flex flex-col items-center gap-1.5"
                      style={{ rotateX: -58, rotateZ: counterRotateCore, transformStyle: 'preserve-3d' }}
                    >
                      <div className="w-16 h-16 rounded-full bg-blue-600 flex items-center justify-center border border-white/25 shadow-xl shadow-blue-600/30">
                        <Calendar className="w-7 h-7 text-white" />
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-950/85 border border-blue-400/30 text-[11px] font-bold text-blue-200 whitespace-nowrap">
                        {copy.ecosystem.planets.timetable}
                      </span>
                    </motion.div>
                  </div>
                </div>

                <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2" style={{ transformStyle: 'preserve-3d' }}>
                  <div className="animate-[spin_18s_linear_infinite_reverse]" style={{ transformStyle: 'preserve-3d' }}>
                    <motion.div
                      className="flex flex-col items-center gap-1.5"
                      style={{ rotateX: -58, rotateZ: counterRotateCore, transformStyle: 'preserve-3d' }}
                    >
                      <div className="w-16 h-16 rounded-full bg-emerald-500 flex items-center justify-center border border-white/25 shadow-xl shadow-emerald-500/30">
                        <CheckSquare className="w-7 h-7 text-white" />
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-950/85 border border-emerald-400/30 text-[11px] font-bold text-emerald-200 whitespace-nowrap">
                        {copy.ecosystem.planets.assignments}
                      </span>
                    </motion.div>
                  </div>
                </div>
              </div>

              {/* Outer Orbit */}
              <div
                className="absolute w-[520px] h-[520px] rounded-full border border-purple-400/35 animate-[spin_28s_linear_infinite_reverse]"
                style={{ transformStyle: 'preserve-3d' }}
              >
                <div className="absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ transformStyle: 'preserve-3d' }}>
                  <div className="animate-[spin_28s_linear_infinite]" style={{ transformStyle: 'preserve-3d' }}>
                    <motion.div
                      className="flex flex-col items-center gap-1.5"
                      style={{ rotateX: -58, rotateZ: counterRotateCore, transformStyle: 'preserve-3d' }}
                    >
                      <div className="w-20 h-20 rounded-full bg-purple-600 flex items-center justify-center border border-white/25 shadow-xl shadow-purple-600/35">
                        <Brain className="w-9 h-9 text-white" />
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-950/85 border border-purple-400/30 text-xs font-bold text-purple-200 whitespace-nowrap">
                        {copy.ecosystem.planets.ai}
                      </span>
                    </motion.div>
                  </div>
                </div>

                <div className="absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2" style={{ transformStyle: 'preserve-3d' }}>
                  <div className="animate-[spin_28s_linear_infinite]" style={{ transformStyle: 'preserve-3d' }}>
                    <motion.div
                      className="flex flex-col items-center gap-1.5"
                      style={{ rotateX: -58, rotateZ: counterRotateCore, transformStyle: 'preserve-3d' }}
                    >
                      <div className="w-20 h-20 rounded-full bg-rose-500 flex items-center justify-center border border-white/25 shadow-xl shadow-rose-500/35">
                        <GraduationCap className="w-9 h-9 text-white" />
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-950/85 border border-rose-400/30 text-xs font-bold text-rose-200 whitespace-nowrap">
                        {copy.ecosystem.planets.exams}
                      </span>
                    </motion.div>
                  </div>
                </div>
              </div>

              {/* Central Axon Core */}
              <motion.div
                className="absolute w-32 h-32 rounded-full bg-gradient-to-tr from-theme-500 to-purple-600 shadow-2xl shadow-theme-500/40 flex flex-col items-center justify-center border-4 border-white/25"
                style={{ rotateX: -58, rotateZ: counterRotateCore }}
                animate={{ scale: [1, 1.05, 1] }}
                transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}
              >
                <img src="/icons/logo.png" className="w-12 h-12 rounded-xl mb-1 shadow-md" alt="Axon" />
                <span className="text-white font-black text-xl tracking-tight leading-none">Axon</span>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </motion.div>

      {/* Scroll Hint + Quick Skip */}
      <motion.div
        className={`relative z-50 flex flex-col items-center gap-2 ${isActive ? 'pointer-events-auto' : 'pointer-events-none'}`}
        style={{ opacity: hintOpacity }}
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-950/70 px-4 py-2 text-xs font-semibold tracking-wide text-slate-200 backdrop-blur-md">
          <span>{copy.scrollHint}</span>
          <ChevronDown className="w-4 h-4 text-theme-400 animate-bounce" />
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="!min-h-[32px] !min-w-0 px-3 py-1 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
        >
          {copy.skipToCta} →
        </button>
      </motion.div>
    </motion.div>
  )
}

// ============================================================================
// Scene 2: Timetable Waterfall (index 1)
// ============================================================================
function WaterfallItem({ cls, index, total, progress, win }) {
  const span = win.holdEnd - win.start
  const step = (span * 0.45) / total
  const itemStart = win.start + index * step
  const itemEnd = Math.min(win.holdEnd - 0.005, itemStart + span * 0.36)

  const y = useTransform(progress, [itemStart, itemEnd], [72, 0])
  const opacity = useTransform(progress, [itemStart, itemStart + (itemEnd - itemStart) * 0.6], [0, 1])
  const rotateX = useTransform(progress, [itemStart, itemEnd], [18, 0])

  return (
    <motion.div
      className={`px-4 py-3 sm:px-5 sm:py-3.5 md:px-6 md:py-4 rounded-2xl bg-gradient-to-r ${cls.color} text-white shadow-xl flex items-center justify-between border border-white/20 relative overflow-hidden`}
      style={{ y, opacity, rotateX, transformStyle: 'preserve-3d' }}
    >
      <div className="flex items-center gap-3 md:gap-5 relative z-10 min-w-0">
        <div className="px-2.5 sm:px-3.5 md:px-4 py-1.5 md:py-2 rounded-xl bg-black/25 backdrop-blur-md text-xs sm:text-sm md:text-lg font-black w-24 sm:w-28 md:w-36 text-center shrink-0">
          {cls.time}
        </div>
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base md:text-xl font-bold leading-tight truncate">{cls.name}</h3>
          <p className="text-white/90 font-medium text-xs md:text-sm mt-0.5 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{cls.room}</span>
          </p>
        </div>
      </div>
      <div className="w-8 h-8 md:w-11 md:h-11 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-md border border-white/25 shrink-0 ml-2">
        <ChevronRight className="w-4 h-4 md:w-5 md:h-5 text-white" />
      </div>
    </motion.div>
  )
}

function WaterfallScene({ progress, win, copy }) {
  const opacity = useSceneOpacity(progress, win)
  const classes = copy.waterfall.classes

  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center z-40 pointer-events-none pt-24 md:pt-28 pb-20 lg:pb-10 px-4 overflow-hidden"
      style={{ opacity }}
    >
      <div className="text-center z-50 shrink-0 mb-5 md:mb-7">
        <h2 className="font-heading text-3xl sm:text-4xl md:text-6xl font-black text-white tracking-tight mb-2 drop-shadow-lg">
          {copy.waterfall.titlePrefix}{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-400">
            {copy.waterfall.titleAccent}
          </span>
        </h2>
        <p className="text-sm md:text-lg text-slate-300 font-medium max-w-xl mx-auto">
          {copy.waterfall.subtitle}
        </p>
      </div>

      <div className="w-full max-w-3xl flex flex-col justify-center gap-2.5 md:gap-3.5 [perspective:1000px]">
        {classes.map((cls, i) => (
          <WaterfallItem
            key={cls.time + cls.name}
            cls={cls}
            index={i}
            total={classes.length}
            progress={progress}
            win={win}
          />
        ))}
      </div>
    </motion.div>
  )
}

// ============================================================================
// Scene 3: Smart Alerts (index 2)
// ============================================================================
const ALERT_META = [
  { icon: Clock, color: 'text-blue-400', bg: 'bg-blue-500/15', border: 'border-blue-400/25' },
  { icon: AlertTriangle, color: 'text-amber-400', bg: 'bg-amber-500/15', border: 'border-amber-400/25' },
  { icon: ShieldCheck, color: 'text-rose-400', bg: 'bg-rose-500/15', border: 'border-rose-400/25' },
]

function AlertCard({ item, meta, index, progress, win }) {
  const span = win.holdEnd - win.start
  const itemStart = win.start + index * span * 0.09
  const itemEnd = Math.min(win.holdEnd - 0.005, itemStart + span * 0.22)
  const x = useTransform(progress, [itemStart, itemEnd], [-28, 0])
  const opacity = useTransform(progress, [itemStart, itemEnd], [0, 1])
  const Icon = meta.icon

  return (
    <motion.div
      className={`w-full bg-slate-900/90 backdrop-blur-md p-3.5 sm:p-4 rounded-2xl border ${meta.border} shadow-lg flex gap-3.5 items-center`}
      style={{ x, opacity }}
    >
      <div className={`w-11 h-11 rounded-full ${meta.bg} flex items-center justify-center shrink-0`}>
        <Icon className={`w-5 h-5 ${meta.color}`} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-white font-semibold text-sm truncate">{item.title}</h4>
          <span className="text-[11px] font-medium text-slate-400 shrink-0">{item.tag}</span>
        </div>
        <p className="text-slate-300 text-xs mt-0.5 leading-snug">{item.desc}</p>
      </div>
    </motion.div>
  )
}

function SmartAlertsScene({ progress, win, copy }) {
  const opacity = useSceneOpacity(progress, win)
  const scale = useTransform(progress, [win.start, win.enterEnd, win.holdEnd], [0.92, 1, 1.03])

  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center z-40 pointer-events-none pt-24 md:pt-28 pb-20 lg:pb-10 px-4 overflow-hidden"
      style={{ opacity }}
    >
      <div className="text-center mb-6 md:mb-8">
        <h2 className="font-heading text-3xl sm:text-4xl md:text-6xl font-black text-white drop-shadow-lg">
          {copy.alerts.titlePrefix}{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-rose-400">
            {copy.alerts.titleAccent}
          </span>
        </h2>
        <p className="text-sm md:text-lg text-slate-300 font-medium mt-2 max-w-xl mx-auto">
          {copy.alerts.subtitle}
        </p>
      </div>

      <motion.div
        className="w-full max-w-[330px] sm:max-w-sm h-[400px] sm:h-[440px] md:h-[470px] bg-gradient-to-b from-slate-800 to-slate-950 rounded-[3rem] border-[10px] border-slate-900 shadow-[0_25px_60px_rgba(0,0,0,0.6)] relative overflow-hidden flex flex-col p-5 pt-14 ring-1 ring-white/15"
        style={{ scale }}
      >
        {/* Dynamic Island Notch */}
        <div className="absolute top-3.5 left-1/2 -translate-x-1/2 w-24 h-6 bg-black rounded-full flex items-center justify-end px-2.5">
          <div className="w-2 h-2 rounded-full bg-slate-800 mr-1" />
          <div className="w-2 h-2 rounded-full bg-slate-700" />
        </div>

        <div className="flex-1 flex flex-col justify-center gap-3.5 overflow-hidden">
          {copy.alerts.items.map((item, i) => (
            <AlertCard
              key={item.title}
              item={item}
              meta={ALERT_META[i]}
              index={i}
              progress={progress}
              win={win}
            />
          ))}
        </div>
      </motion.div>
    </motion.div>
  )
}

// ============================================================================
// Scene 4: AI Chat (index 3)
// ============================================================================
function ChatScene({ progress, win, copy }) {
  const opacity = useSceneOpacity(progress, win)
  const rotateY = useTransform(progress, [win.start, win.end], [8, -8])
  const rotateX = useTransform(progress, [win.start, win.end], [5, -3])

  const span = win.holdEnd - win.start
  const userOp = useTransform(progress, [win.start + span * 0.1, win.start + span * 0.28], [0, 1])
  const userY = useTransform(progress, [win.start + span * 0.1, win.start + span * 0.28], [18, 0])
  const aiOp = useTransform(progress, [win.start + span * 0.28, win.start + span * 0.48], [0, 1])
  const aiY = useTransform(progress, [win.start + span * 0.28, win.start + span * 0.48], [18, 0])

  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center z-40 pointer-events-none pt-24 md:pt-28 pb-20 lg:pb-10 px-4 [perspective:1200px] overflow-hidden"
      style={{ opacity }}
    >
      <div className="absolute w-[320px] md:w-[680px] h-[320px] md:h-[680px] bg-gradient-to-r from-theme-600 to-purple-600 rounded-full blur-[90px] opacity-20" />

      <motion.div
        className="w-full max-w-3xl flex flex-col gap-5 relative z-10"
        style={{ rotateY, rotateX, transformStyle: 'preserve-3d' }}
      >
        <div className="text-center">
          <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-theme-500/20 text-theme-300 mb-3 border border-theme-400/30 backdrop-blur-xl shadow-lg">
            <Sparkles className="w-7 h-7 md:w-9 md:h-9" />
          </div>
          <h2 className="font-heading text-3xl sm:text-4xl md:text-6xl font-black text-white tracking-tight drop-shadow-lg leading-tight">
            {copy.chat.titleLine1}
            <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-theme-400 to-purple-400">
              {copy.chat.titleAccent}
            </span>
          </h2>
        </div>

        <GlassPanel className="w-full bg-slate-900/92 border-slate-700/80 shadow-[0_30px_80px_rgba(37,99,235,0.28)]">
          <div className="p-4 md:p-5 border-b border-slate-800 flex items-center gap-3.5 bg-black/25">
            <div className="w-10 h-10 md:w-11 md:h-11 rounded-full bg-gradient-to-tr from-theme-500 to-purple-600 flex items-center justify-center shadow-lg shadow-theme-500/30 border border-white/20 shrink-0">
              <Brain className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base md:text-lg font-bold text-white leading-tight">{copy.chat.botName}</h3>
              <p className="text-theme-300 text-xs md:text-sm font-medium">{copy.chat.botStatus}</p>
            </div>
          </div>

          <div className="p-5 md:p-7 flex flex-col gap-4">
            <motion.div
              className="self-end max-w-[85%] bg-theme-600 text-white px-4 py-3.5 md:px-5 md:py-4 rounded-2xl rounded-tr-sm text-sm md:text-base font-medium shadow-lg border border-white/10"
              style={{ opacity: userOp, y: userY }}
            >
              {copy.chat.userMsg}
            </motion.div>

            <motion.div
              className="self-start max-w-[88%] bg-slate-800/95 text-slate-100 px-4 py-3.5 md:px-5 md:py-4 rounded-2xl rounded-tl-sm text-sm md:text-base leading-relaxed shadow-lg border border-slate-700"
              style={{ opacity: aiOp, y: aiY }}
            >
              {copy.chat.aiMsg}
            </motion.div>
          </div>
        </GlassPanel>
      </motion.div>
    </motion.div>
  )
}

// ============================================================================
// Scene 5: AI Study Plan Generator (index 4)
// ============================================================================
const PLAN_STYLES = [
  { icon: Brain, iconColor: 'text-cyan-400', dot: 'from-cyan-400 to-blue-500' },
  { icon: BarChart, iconColor: 'text-purple-400', dot: 'from-purple-400 to-fuchsia-500' },
  { icon: LayoutDashboard, iconColor: 'text-emerald-400', dot: 'from-emerald-400 to-teal-500' },
]

function StudyPlanRow({ plan, styleMeta, index, progress, win }) {
  const span = win.holdEnd - win.start
  const rowStart = win.start + span * (0.38 + index * 0.09)
  const rowEnd = Math.min(win.holdEnd - 0.005, rowStart + span * 0.14)
  const opacity = useTransform(progress, [rowStart, rowEnd], [0, 1])
  const y = useTransform(progress, [rowStart, rowEnd], [14, 0])
  const Icon = styleMeta.icon

  return (
    <motion.div className="relative flex items-stretch gap-3.5 md:gap-5" style={{ opacity, y }}>
      <div className="relative z-10 flex flex-col items-center mt-3.5">
        <div
          className={`w-3.5 h-3.5 rounded-full bg-gradient-to-r ${styleMeta.dot} shadow-md ring-4 ring-slate-900`}
        />
      </div>
      <div className="flex-1 bg-slate-800/75 border border-white/10 rounded-2xl p-3 md:p-4">
        <div className="flex justify-between items-center gap-2 mb-1">
          <div className="flex items-center gap-1.5">
            <Icon className={`w-4 h-4 ${styleMeta.iconColor}`} />
            <span className="text-xs md:text-sm font-bold text-slate-300">{plan.time}</span>
          </div>
          <span className="text-[11px] font-semibold text-cyan-200 bg-cyan-500/15 border border-cyan-400/20 px-2 py-0.5 rounded-md">
            {plan.duration}
          </span>
        </div>
        <h4 className="text-sm md:text-base font-bold text-white leading-tight">{plan.subject}</h4>
        <p className="text-xs md:text-sm text-slate-300 mt-0.5">{plan.topic}</p>
      </div>
    </motion.div>
  )
}

function StudyPlanScene({ progress, win, copy }) {
  const opacity = useSceneOpacity(progress, win)
  const span = win.holdEnd - win.start

  const chaosOp = useTransform(progress, [win.start, win.start + span * 0.24, win.start + span * 0.36], [1, 1, 0])
  const chaosX1 = useTransform(progress, [win.start, win.start + span * 0.34], [-90, 0])
  const chaosY1 = useTransform(progress, [win.start, win.start + span * 0.34], [70, 0])
  const chaosX2 = useTransform(progress, [win.start, win.start + span * 0.34], [90, 0])
  const chaosY2 = useTransform(progress, [win.start, win.start + span * 0.34], [-70, 0])
  const chaosY3 = useTransform(progress, [win.start, win.start + span * 0.34], [90, 0])

  const scannerY = useTransform(progress, [win.start + span * 0.22, win.start + span * 0.44], ['-10%', '110%'])
  const scannerOp = useTransform(
    progress,
    [win.start + span * 0.22, win.start + span * 0.33, win.start + span * 0.44],
    [0, 1, 0]
  )

  const planOp = useTransform(progress, [win.start + span * 0.32, win.start + span * 0.46], [0, 1])
  const planY = useTransform(progress, [win.start + span * 0.32, win.start + span * 0.46], [24, 0])

  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center z-40 pointer-events-none pt-24 md:pt-28 pb-20 lg:pb-10 px-4 overflow-hidden"
      style={{ opacity }}
    >
      <div className="text-center mb-5 md:mb-7">
        <h2 className="font-heading text-3xl sm:text-4xl md:text-6xl font-black text-white tracking-tight drop-shadow-2xl">
          {copy.studyPlan.titlePrefix}{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-cyan-400 to-blue-400">
            {copy.studyPlan.titleAccent}
          </span>
        </h2>
        <p className="text-sm md:text-lg text-slate-300 mt-2 font-medium max-w-2xl mx-auto">
          {copy.studyPlan.subtitlePrefix}{' '}
          <span className="text-cyan-300 font-bold">{copy.studyPlan.subtitleHighlight}</span>{' '}
          {copy.studyPlan.subtitleSuffix}
        </p>
      </div>

      <div className="relative w-full max-w-2xl h-[380px] sm:h-[410px] flex items-center justify-center">
        {/* Chaos chips (legible high-contrast badges before scan) */}
        <motion.div className="absolute inset-0 flex items-center justify-center" style={{ opacity: chaosOp }}>
          <motion.div
            className="absolute px-4 py-2.5 bg-rose-500/20 border border-rose-400/50 text-rose-200 font-bold text-sm md:text-base rounded-2xl shadow-lg backdrop-blur-md"
            style={{ x: chaosX1, y: chaosY1, rotate: -10 }}
          >
            {copy.studyPlan.chaos[0]}
          </motion.div>
          <motion.div
            className="absolute px-4 py-2.5 bg-purple-500/20 border border-purple-400/50 text-purple-200 font-bold text-sm md:text-base rounded-2xl shadow-lg backdrop-blur-md"
            style={{ x: chaosX2, y: chaosY2, rotate: 12 }}
          >
            {copy.studyPlan.chaos[1]}
          </motion.div>
          <motion.div
            className="absolute px-4 py-2.5 bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold text-sm md:text-base rounded-2xl shadow-lg backdrop-blur-md"
            style={{ y: chaosY3, rotate: -4 }}
          >
            {copy.studyPlan.chaos[2]}
          </motion.div>
        </motion.div>

        {/* Scanner Beam */}
        <motion.div
          className="absolute left-0 right-0 h-8 bg-gradient-to-b from-transparent via-cyan-400/80 to-transparent blur-md z-50 rounded-full"
          style={{
            top: scannerY,
            opacity: scannerOp,
            boxShadow: '0 0 60px 16px rgba(34,211,238,0.45)',
          }}
        />

        {/* Structured Timeline Card */}
        <motion.div
          className="relative w-full flex flex-col gap-3.5 bg-slate-900/85 backdrop-blur-2xl border border-cyan-400/30 rounded-3xl p-4 sm:p-6 shadow-[0_20px_70px_rgba(34,211,238,0.16)]"
          style={{ opacity: planOp, y: planY }}
        >
          <div className="flex justify-between items-center border-b border-white/10 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/30 shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div>
                <h3 className="text-base md:text-lg font-bold text-white leading-tight">
                  {copy.studyPlan.cardTitle}
                </h3>
                <p className="text-xs text-cyan-300 font-medium">{copy.studyPlan.cardSubtitle}</p>
              </div>
            </div>
            <div className="bg-emerald-500/20 text-emerald-300 px-3 py-1 rounded-full font-bold border border-emerald-400/30 flex items-center gap-1.5 text-xs shrink-0">
              <CheckSquare className="w-3.5 h-3.5" /> {copy.studyPlan.readyBadge}
            </div>
          </div>

          <div className="relative flex flex-col gap-2.5 pl-3 sm:pl-5">
            <div className="absolute left-[18px] sm:left-[26px] top-4 bottom-4 w-0.5 bg-gradient-to-b from-cyan-400 via-purple-400 to-emerald-400 opacity-40" />
            {copy.studyPlan.plans.map((plan, i) => (
              <StudyPlanRow
                key={plan.time}
                plan={plan}
                styleMeta={PLAN_STYLES[i]}
                index={i}
                progress={progress}
                win={win}
              />
            ))}
          </div>
        </motion.div>
      </div>
    </motion.div>
  )
}

// ============================================================================
// Scene 6: Matrix Deadlines (index 5) — Fixed readable flip angles!
// ============================================================================
function DeadlineCard({ item, index, progress, win }) {
  const span = win.holdEnd - win.start
  const cardStart = win.start + index * span * 0.055
  const cardEnd = Math.min(win.holdEnd - span * 0.2, cardStart + span * 0.24)
  const rotateX = useTransform(progress, [cardStart, cardEnd], [28, 0])
  const opacity = useTransform(progress, [cardStart, cardEnd], [0, 1])
  const y = useTransform(progress, [cardStart, cardEnd], [24, 0])

  return (
    <motion.div
      className={`min-h-[104px] sm:min-h-[124px] md:min-h-[144px] rounded-2xl md:rounded-3xl bg-gradient-to-br ${item.color} p-4 md:p-5 flex flex-col justify-between text-white shadow-xl border border-white/25`}
      style={{ rotateX, opacity, y, transformStyle: 'preserve-3d' }}
    >
      <div className="flex justify-between items-start gap-2">
        <span className="px-2.5 py-0.5 rounded-full bg-black/25 backdrop-blur-md text-[11px] md:text-xs font-bold tracking-wide">
          {item.stat}
        </span>
        <CheckSquare className="w-4 h-4 md:w-5 md:h-5 text-white/80 shrink-0" />
      </div>
      <div>
        <h3 className="text-base sm:text-lg md:text-xl font-bold leading-snug">{item.title}</h3>
        <p className="text-white/90 font-medium text-xs md:text-sm mt-0.5">{item.due}</p>
      </div>
    </motion.div>
  )
}

function MatrixScene({ progress, win, copy }) {
  const opacity = useSceneOpacity(progress, win)
  const gridRotateX = useTransform(progress, [win.start, win.enterEnd, win.holdEnd], [8, 0, 0])
  const gridScale = useTransform(progress, [win.start, win.enterEnd, win.holdEnd], [0.94, 1, 1.02])

  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center z-40 pointer-events-none pt-24 md:pt-28 pb-20 lg:pb-10 px-4 overflow-hidden"
      style={{ opacity }}
    >
      <div className="text-center mb-5 md:mb-8">
        <h2 className="font-heading text-3xl sm:text-4xl md:text-6xl font-black text-white tracking-tight drop-shadow-lg leading-tight">
          {copy.matrix.titleLine1}{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">
            {copy.matrix.titleAccent}
          </span>
        </h2>
        <p className="text-sm md:text-lg text-slate-300 font-medium mt-2">{copy.matrix.subtitle}</p>
      </div>

      <motion.div
        className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 md:gap-5 w-full max-w-5xl [perspective:1200px]"
        style={{ rotateX: gridRotateX, scale: gridScale }}
      >
        {copy.matrix.assignments.map((item, i) => (
          <DeadlineCard key={item.title} item={item} index={i} progress={progress} win={win} />
        ))}
      </motion.div>
    </motion.div>
  )
}

// ============================================================================
// Scene 7: Exams Countdown (index 6) — Safe vertical travel + mobile cards!
// ============================================================================
function ExamsScene({ progress, win, copy }) {
  const opacity = useSceneOpacity(progress, win)
  const ringScale = useTransform(progress, [win.start, win.end], [0.82, 1.18])
  const centerScale = useTransform(progress, [win.start, win.enterEnd, win.holdEnd], [0.9, 1, 1.06])
  const yLeft = useTransform(progress, [win.start, win.end], ['12vh', '-12vh'])
  const yRight = useTransform(progress, [win.start, win.end], ['-12vh', '12vh'])

  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center z-40 pointer-events-none pt-24 md:pt-28 pb-20 lg:pb-10 px-4 overflow-hidden"
      style={{ opacity }}
    >
      {/* Glowing Ring */}
      <motion.div
        className="absolute w-[300px] sm:w-[420px] md:w-[620px] h-[300px] sm:h-[420px] md:h-[620px] rounded-full border-[10px] md:border-[16px] border-rose-500/25 shadow-[0_0_120px_rgba(244,63,94,0.3)] flex items-center justify-center"
        style={{ scale: ringScale }}
      >
        <div className="w-[88%] h-[88%] rounded-full border-2 border-rose-400/45 border-dashed animate-[spin_24s_linear_infinite]" />
      </motion.div>

      {/* Desktop Left & Right Cards (clamped away from navbar) */}
      <motion.div className="absolute left-8 xl:left-24 z-20 hidden lg:block" style={{ y: yLeft }}>
        <GlassPanel className="p-5 bg-slate-900/90 border-rose-500/30 shadow-[0_18px_40px_rgba(244,63,94,0.2)]">
          <p className="text-rose-400 font-bold mb-1 uppercase tracking-widest text-xs">
            {copy.exams.locationLabel}
          </p>
          <h3 className="text-2xl text-white font-black">{copy.exams.locationValue}</h3>
          <p className="text-slate-300 mt-1 text-sm">{copy.exams.locationSub}</p>
        </GlassPanel>
      </motion.div>

      <motion.div className="absolute right-28 xl:right-36 z-20 hidden lg:block" style={{ y: yRight }}>
        <GlassPanel className="p-5 bg-slate-900/90 border-rose-500/30 shadow-[0_18px_40px_rgba(244,63,94,0.2)]">
          <p className="text-rose-400 font-bold mb-1 uppercase tracking-widest text-xs">
            {copy.exams.weightageLabel}
          </p>
          <h3 className="text-3xl text-white font-black">{copy.exams.weightageValue}</h3>
          <p className="text-slate-300 mt-1 text-sm">{copy.exams.weightageSub}</p>
        </GlassPanel>
      </motion.div>

      <motion.div className="relative z-10 text-center" style={{ scale: centerScale }}>
        <GraduationCap className="w-14 h-14 md:w-20 md:h-20 mx-auto text-rose-400 mb-4 drop-shadow-[0_0_24px_rgba(244,63,94,0.75)]" />
        <h2 className="font-heading text-5xl sm:text-6xl md:text-8xl font-black text-white tracking-tighter drop-shadow-2xl tabular-nums">
          02<span className="text-rose-500 animate-pulse">:</span>14
          <span className="text-rose-500 animate-pulse">:</span>59
        </h2>
        <p className="text-lg sm:text-xl md:text-2xl text-rose-200 mt-3 font-bold tracking-widest uppercase">
          {copy.exams.course}
        </p>
        <p className="text-rose-300/90 mt-1.5 text-sm md:text-base font-medium">{copy.exams.tagline}</p>

        {/* Mobile / Tablet Inline Details */}
        <div className="mt-6 flex items-center justify-center gap-3 lg:hidden">
          <div className="rounded-2xl bg-slate-900/85 border border-rose-500/30 px-4 py-2.5 text-left backdrop-blur-md">
            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
              {copy.exams.locationLabel}
            </p>
            <p className="text-sm font-bold text-white">
              {copy.exams.locationValue} · {copy.exams.locationSub}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-900/85 border border-rose-500/30 px-4 py-2.5 text-left backdrop-blur-md">
            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
              {copy.exams.weightageLabel}
            </p>
            <p className="text-sm font-bold text-white">
              {copy.exams.weightageValue} · {copy.exams.weightageSub}
            </p>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}

// ============================================================================
// Scene 8: Reminders Storm (index 7) — Peripheral lanes + protected headline!
// ============================================================================
const NOTE_PALETTE = [
  'bg-amber-300 text-amber-950',
  'bg-rose-300 text-rose-950',
  'bg-emerald-300 text-emerald-950',
  'bg-cyan-300 text-cyan-950',
  'bg-fuchsia-300 text-fuchsia-950',
  'bg-indigo-300 text-indigo-950',
]

function StickyNoteItem({ note, progress, win }) {
  const y = useTransform(progress, [win.start, win.end], [note.yStart, note.yEnd])
  const opacity = useTransform(
    progress,
    [win.start, win.enterEnd, win.holdEnd, win.end],
    [0, 0.92, 0.92, 0]
  )

  return (
    <motion.div
      className={`absolute bottom-0 w-24 sm:w-28 md:w-36 aspect-square ${note.color} p-2.5 md:p-4 shadow-xl flex flex-col justify-between rounded-bl-xl rounded-tr-md will-change-transform`}
      style={{
        left: `${note.left}%`,
        y,
        rotate: note.rotate,
        scale: note.scale,
        opacity,
        zIndex: note.zIndex,
      }}
    >
      <div className="w-full h-2.5 md:h-3 bg-black/10 absolute top-0 left-0" />
      <p className="font-bold text-xs sm:text-sm md:text-base mt-2 leading-tight">{note.text}</p>
      <div className="w-4 h-4 md:w-5 md:h-5 rounded-full border-2 border-current opacity-35 self-end" />
    </motion.div>
  )
}

function RemindersScene({ progress, win, copy }) {
  const opacity = useSceneOpacity(progress, win)
  const textScale = useTransform(progress, [win.start, win.enterEnd, win.holdEnd], [0.92, 1, 1.03])

  // Place sticky notes along left/right framing lanes so they frame (not obliterate) the centered headline
  const notes = useMemo(() => {
    return copy.reminders.notes.map((text, i) => {
      const rand1 = Math.abs(Math.sin(i * 12.9898 + 1.2)) % 1
      const rand2 = Math.abs(Math.cos(i * 78.233 + 0.7)) % 1
      const rand3 = Math.abs(Math.sin(i * 45.123 + 2.1)) % 1

      // Alternate outer-left, inner-left, inner-right, outer-right; keep center band lighter
      const lane = i % 4
      let left
      if (lane === 0) left = 3 + rand1 * 12
      else if (lane === 1) left = 16 + rand1 * 12
      else if (lane === 2) left = 68 + rand1 * 12
      else left = 80 + rand1 * 12

      const depth = 0.8 + rand2 * 0.32
      const staggerOffset = (i - 8) * 58
      return {
        id: i,
        text,
        left,
        rotate: (rand3 - 0.5) * 34,
        scale: depth,
        zIndex: Math.round(depth * 10),
        color: NOTE_PALETTE[i % NOTE_PALETTE.length],
        yStart: 640 + staggerOffset,
        yEnd: -740 + staggerOffset,
      }
    })
  }, [copy.reminders.notes])

  return (
    <motion.div
      className="absolute inset-0 z-40 pointer-events-none flex items-center justify-center overflow-hidden"
      style={{ opacity }}
    >
      {notes.map((note) => (
        <StickyNoteItem key={note.id} note={note} progress={progress} win={win} />
      ))}

      {/* Protected Headline Card above notes so text is 100% crisp */}
      <motion.div
        className="relative z-50 text-center px-6 py-6 md:px-10 md:py-8 mx-4 rounded-3xl bg-slate-950/75 backdrop-blur-xl border border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.65)] max-w-xl"
        style={{ scale: textScale }}
      >
        <h2 className="font-heading text-3xl sm:text-5xl md:text-6xl font-black text-white tracking-tight leading-[1.1]">
          {copy.reminders.titleLine1}
          <br />
          {copy.reminders.titleLine2Prefix}{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 to-rose-400">
            {copy.reminders.titleAccent}
          </span>
        </h2>
      </motion.div>
    </motion.div>
  )
}

// ============================================================================
// Scene 9: Focus Mode (index 8) — Deterministic memoized particles + ring!
// ============================================================================
const FOCUS_PARTICLES = Array.from({ length: 32 }, (_, i) => {
  const angle = (i / 32) * Math.PI * 2 + (i % 3) * 0.14
  const radius = 380 + (i % 5) * 95
  return {
    id: i,
    startX: Math.cos(angle) * radius,
    startY: Math.sin(angle) * radius,
  }
})

function FocusParticle({ particle, progress, win }) {
  const convergeEnd = win.start + (win.holdEnd - win.start) * 0.72
  const x = useTransform(progress, [win.start, convergeEnd], [particle.startX, 0])
  const y = useTransform(progress, [win.start, convergeEnd], [particle.startY, 0])
  const opacity = useTransform(progress, [win.start, convergeEnd], [0.85, 0])

  return (
    <motion.div
      className="absolute w-1.5 h-1.5 bg-white rounded-full"
      style={{ x, y, opacity }}
    />
  )
}

function FocusScene({ progress, win, copy }) {
  const opacity = useSceneOpacity(progress, win)
  const timerScale = useTransform(progress, [win.start, win.enterEnd, win.holdEnd], [0.86, 1, 1.06])
  const ringDashOffset = useTransform(progress, [win.start, win.holdEnd], [565, 110])

  return (
    <motion.div
      className="absolute inset-0 flex items-center justify-center z-40 pointer-events-none px-4 overflow-hidden"
      style={{ opacity }}
    >
      {FOCUS_PARTICLES.map((p) => (
        <FocusParticle key={p.id} particle={p} progress={progress} win={win} />
      ))}

      <motion.div className="relative flex flex-col items-center justify-center" style={{ scale: timerScale }}>
        <svg className="w-64 h-64 sm:w-80 sm:h-80 md:w-96 md:h-96 -rotate-90" viewBox="0 0 200 200">
          <circle
            cx="100"
            cy="100"
            r="90"
            fill="none"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="4"
          />
          <motion.circle
            cx="100"
            cy="100"
            r="90"
            fill="none"
            stroke="url(#focusRingGrad)"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray="565.48"
            style={{ strokeDashoffset: ringDashOffset }}
          />
          <defs>
            <linearGradient id="focusRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
          </defs>
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
          <h2 className="font-heading text-5xl sm:text-6xl md:text-7xl font-black text-white tracking-tighter tabular-nums drop-shadow-[0_0_32px_rgba(255,255,255,0.45)]">
            25:00
          </h2>
          <p className="text-sm sm:text-base md:text-lg text-slate-300 mt-2 tracking-[0.28em] uppercase font-bold">
            {copy.focus.label}
          </p>
          <p className="text-xs text-slate-400 mt-1.5 max-w-[180px]">{copy.focus.sublabel}</p>
        </div>
      </motion.div>
    </motion.div>
  )
}

// ============================================================================
// Scene 10: Knowledge Base (index 9) — Responsive coordinates (no mobile clip)
// ============================================================================
const KNOWLEDGE_OFFSETS = [
  { x: -1, y: -0.78 },
  { x: 1, y: -0.68 },
  { x: -0.92, y: 0.82 },
  { x: 0.92, y: 0.78 },
]

function KnowledgeEdge({ offset, radius, spread }) {
  const x2 = useTransform(spread, (s) => `calc(50% + ${Math.round(offset.x * radius * s)}px)`)
  const y2 = useTransform(spread, (s) => `calc(50% + ${Math.round(offset.y * radius * s)}px)`)
  return (
    <g>
      <motion.line
        x1="50%"
        y1="50%"
        x2={x2}
        y2={y2}
        stroke="rgba(168,85,247,0.45)"
        strokeWidth="4"
        strokeDasharray="6 6"
      />
      <motion.line
        x1="50%"
        y1="50%"
        x2={x2}
        y2={y2}
        stroke="rgba(216,180,254,0.9)"
        strokeWidth="2"
        strokeDasharray="6 6"
      />
    </g>
  )
}

function KnowledgeNode({ label, offset, radius, spread }) {
  const x = useTransform(spread, (s) => offset.x * radius * s)
  const y = useTransform(spread, (s) => offset.y * radius * s)

  return (
    <motion.div className="absolute flex flex-col items-center" style={{ x, y }}>
      <div className="w-12 h-12 md:w-16 md:h-16 rounded-full bg-slate-900/85 border border-purple-400/80 shadow-[0_0_24px_rgba(168,85,247,0.65)] backdrop-blur-md flex items-center justify-center">
        <BookOpen className="w-5 h-5 md:w-7 md:h-7 text-purple-300" />
      </div>
      <span className="text-xs md:text-sm text-white font-bold mt-2 bg-slate-950/90 px-3 py-1 rounded-full border border-purple-400/35 whitespace-nowrap shadow-md">
        {label}
      </span>
    </motion.div>
  )
}

function KnowledgeScene({ progress, win, copy, isCompact }) {
  const opacity = useSceneOpacity(progress, win)
  const spread = useTransform(progress, [win.start, win.enterEnd, win.holdEnd], [0.55, 1, 1.15])
  const coreScale = useTransform(progress, [win.start, win.holdEnd], [0.9, 1.45])
  const radius = isCompact ? 105 : 185

  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-between z-40 pointer-events-none pt-24 md:pt-28 pb-20 lg:pb-10 px-4 overflow-hidden"
      style={{ opacity }}
    >
      <div className="text-center z-50">
        <h2 className="font-heading text-3xl sm:text-4xl md:text-6xl font-black text-white drop-shadow-lg">
          {copy.knowledge.titlePrefix}{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-indigo-400">
            {copy.knowledge.titleAccent}
          </span>
        </h2>
        <p className="text-sm md:text-lg text-slate-300 mt-2 font-medium max-w-xl mx-auto">
          {copy.knowledge.subtitle}
        </p>
      </div>

      <div className="relative flex-1 w-full max-w-4xl flex items-center justify-center">
        <motion.div
          className="absolute w-20 h-20 md:w-28 md:h-28 bg-purple-600/80 rounded-full blur-[32px] shadow-[0_0_80px_rgba(147,51,234,0.9)]"
          style={{ scale: coreScale }}
        />
        <div className="relative z-10 w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 border border-white/25 shadow-xl flex items-center justify-center">
          <Sparkles className="w-7 h-7 text-white" />
        </div>

        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          {KNOWLEDGE_OFFSETS.map((offset, i) => (
            <KnowledgeEdge key={i} offset={offset} radius={radius} spread={spread} />
          ))}
        </svg>

        {copy.knowledge.nodes.map((label, i) => (
          <KnowledgeNode
            key={label}
            label={label}
            offset={KNOWLEDGE_OFFSETS[i]}
            radius={radius}
            spread={spread}
          />
        ))}
      </div>
    </motion.div>
  )
}

// ============================================================================
// Scene 11: Analytics Cityscape (index 10)
// ============================================================================
const BAR_HEIGHTS = [18, 28, 42, 56, 70, 84, 100]

function AnalyticsBar({ heightPct, label, index, progress, win }) {
  const span = win.holdEnd - win.start
  const barStart = win.start + index * span * 0.045
  const barEnd = Math.min(win.holdEnd - span * 0.15, barStart + span * 0.28)
  const height = useTransform(progress, [barStart, barEnd], ['0%', `${heightPct}%`])

  return (
    <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[76px]">
      <div className="w-full flex-1 flex items-end justify-center relative">
        <motion.div
          className="w-full bg-gradient-to-t from-emerald-950 via-emerald-600 to-emerald-400 rounded-t-xl border-t-2 border-l-2 border-emerald-300/80 shadow-[0_0_32px_rgba(16,185,129,0.35)] relative"
          style={{ height }}
        >
          {heightPct === 100 && (
            <div className="absolute -top-11 md:-top-12 left-1/2 -translate-x-1/2 bg-emerald-500 text-white font-black text-sm sm:text-lg md:text-2xl px-3 md:px-4 py-1 rounded-full shadow-[0_0_30px_rgba(16,185,129,0.9)] border-2 border-emerald-200 whitespace-nowrap">
              A+
            </div>
          )}
        </motion.div>
      </div>
      <span className="mt-2.5 text-[11px] md:text-xs font-semibold text-emerald-200/80">{label}</span>
    </div>
  )
}

function AnalyticsScene({ progress, win, copy }) {
  const opacity = useSceneOpacity(progress, win)

  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-between z-40 pointer-events-none pt-24 md:pt-28 pb-20 lg:pb-12 px-4 overflow-hidden"
      style={{ opacity }}
    >
      <div className="text-center z-50">
        <h2 className="font-heading text-3xl sm:text-4xl md:text-6xl font-black text-white drop-shadow-lg">
          {copy.analytics.titlePrefix}{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">
            {copy.analytics.titleAccent}
          </span>
        </h2>
        <p className="text-sm md:text-lg text-slate-300 mt-2 font-medium max-w-xl mx-auto">
          {copy.analytics.subtitle}
        </p>
      </div>

      <div className="w-full h-[42vh] sm:h-[46vh] max-w-4xl flex items-end justify-center gap-2.5 sm:gap-4 md:gap-7 px-2 sm:px-6 pb-4 pt-14 border-b-2 border-emerald-500/35">
        {BAR_HEIGHTS.map((h, i) => (
          <AnalyticsBar
            key={i}
            heightPct={h}
            label={copy.analytics.barLabels[i]}
            index={i}
            progress={progress}
            win={win}
          />
        ))}
      </div>
    </motion.div>
  )
}

// ============================================================================
// Scene 12: Settings Control Room (index 11) — GENUINELY INTERACTIVE!
// ============================================================================
const THEME_SWATCHES = [
  { id: 'pink', label: 'Rose', dot: 'bg-rose-500', core: 'from-rose-500 to-pink-600', ring: 'border-rose-400', shadow: 'rgba(244,63,94,0.6)' },
  { id: 'cyan', label: 'Cyan', dot: 'bg-cyan-500', core: 'from-cyan-500 to-blue-600', ring: 'border-cyan-400', shadow: 'rgba(6,182,212,0.6)' },
  { id: 'green', label: 'Emerald', dot: 'bg-emerald-500', core: 'from-emerald-500 to-teal-600', ring: 'border-emerald-400', shadow: 'rgba(16,185,129,0.6)' },
  { id: 'purple', label: 'Purple', dot: 'bg-purple-500', core: 'from-purple-500 to-indigo-600', ring: 'border-purple-400', shadow: 'rgba(168,85,247,0.6)' },
]

function SettingsScene({ progress, win, copy, isActive }) {
  const opacity = useSceneOpacity(progress, win, { isLast: true })
  const explode = useTransform(progress, [win.start, win.enterEnd + 0.04], [0, 1])
  const toggleX = useTransform(explode, [0, 1], [0, -10])
  const toggleY = useTransform(explode, [0, 1], [16, 0])
  const swatchX = useTransform(explode, [0, 1], [0, 10])
  const swatchY = useTransform(explode, [0, 1], [-16, 0])

  const themeCtx = useTheme()
  const [autoSync, setAutoSync] = useState(true)
  const [selectedColor, setSelectedColor] = useState(() => {
    const current = themeCtx?.accentColor
    return THEME_SWATCHES.some((s) => s.id === current) ? current : 'cyan'
  })

  const activeSwatch = THEME_SWATCHES.find((s) => s.id === selectedColor) || THEME_SWATCHES[1]

  const handleSelectSwatch = (swatchId) => {
    setSelectedColor(swatchId)
    themeCtx?.setAccentColor?.(swatchId)
  }

  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center z-40 pointer-events-none pt-24 md:pt-28 pb-20 lg:pb-10 px-4 overflow-hidden"
      style={{ opacity }}
    >
      <div className="text-center z-50 mb-5 md:mb-8">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-cyan-300 mb-3">
          <Sparkles className="w-3.5 h-3.5" />
          {copy.settings.interactiveHint}
        </span>
        <h2 className="font-heading text-3xl sm:text-4xl md:text-6xl font-black text-white drop-shadow-lg">
          {copy.settings.titlePrefix}{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-cyan-300">
            {copy.settings.titleAccent}
          </span>
        </h2>
        <p className="text-sm md:text-base text-slate-300 mt-2 font-medium max-w-xl mx-auto">
          {copy.settings.subtitle}
        </p>
      </div>

      <div className="relative w-full max-w-xl h-[340px] sm:h-[380px] md:h-[420px] flex items-center justify-center [perspective:1000px]">
        {/* Isometric Base Plate */}
        <div
          className="absolute inset-4 bg-slate-800/70 backdrop-blur-xl border border-slate-600/70 rounded-3xl shadow-2xl pointer-events-none"
          style={{ transform: 'rotateX(40deg) rotateZ(-16deg)' }}
        />

        {/* Central Spinning Core reacting to live swatch & sync state */}
        <div
          className="relative z-10 flex items-center justify-center pointer-events-none"
          style={{ transform: 'rotateX(36deg) rotateZ(-16deg)' }}
        >
          <div className="w-32 h-32 md:w-44 md:h-44 rounded-full border-4 border-white/10 flex items-center justify-center relative">
            <div
              className={`absolute inset-0 rounded-full border-t-4 ${activeSwatch.ring} ${autoSync ? 'animate-[spin_4s_linear_infinite]' : ''}`}
            />
            <div
              className={`absolute inset-4 rounded-full border-b-4 border-blue-400/80 ${autoSync ? 'animate-[spin_3s_linear_infinite_reverse]' : ''}`}
            />
            <div
              className={`w-16 h-16 md:w-24 md:h-24 rounded-full bg-gradient-to-tr ${activeSwatch.core} flex items-center justify-center transition-all duration-300 ${autoSync ? 'animate-pulse' : 'opacity-65'}`}
              style={{ boxShadow: `0 0 45px ${activeSwatch.shadow}` }}
            >
              <Zap className="text-white w-8 h-8 md:w-9 md:h-9" />
            </div>
          </div>
        </div>

        {/* Interactive Auto-Sync Toggle */}
        <motion.button
          type="button"
          onClick={() => setAutoSync((v) => !v)}
          aria-pressed={autoSync}
          className={`absolute top-2 sm:top-6 left-1 sm:left-6 z-20 bg-slate-900/95 hover:bg-slate-800 p-3.5 sm:p-4 rounded-2xl border border-white/15 flex items-center gap-3 shadow-2xl transition-colors cursor-pointer ${isActive ? 'pointer-events-auto' : 'pointer-events-none'}`}
          style={{ x: toggleX, y: toggleY }}
        >
          <Settings className={`w-5 h-5 ${autoSync ? 'text-cyan-400' : 'text-slate-500'}`} />
          <div className="text-left">
            <span className="block text-white font-bold text-sm leading-tight">{copy.settings.autoSync}</span>
            <span className={`text-[11px] font-semibold ${autoSync ? 'text-emerald-400' : 'text-slate-400'}`}>
              {autoSync ? copy.settings.synced : copy.settings.paused}
            </span>
          </div>
          <div
            className={`w-11 h-6 rounded-full relative ml-1 transition-colors duration-200 ${autoSync ? 'bg-cyan-500 shadow-[0_0_12px_rgba(6,182,212,0.5)]' : 'bg-slate-700'}`}
          >
            <div
              className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all duration-200 ${autoSync ? 'left-6' : 'left-1'}`}
            />
          </div>
        </motion.button>

        {/* Interactive Theme Engine Picker */}
        <motion.div
          className={`absolute bottom-2 sm:bottom-6 right-1 sm:right-6 z-20 bg-slate-900/95 p-3.5 sm:p-4 rounded-2xl border border-white/15 flex flex-col gap-2.5 shadow-2xl ${isActive ? 'pointer-events-auto' : 'pointer-events-none'}`}
          style={{ x: swatchX, y: swatchY }}
        >
          <span className="text-white font-bold text-xs sm:text-sm text-left">{copy.settings.themeEngine}</span>
          <div className="flex gap-2.5">
            {THEME_SWATCHES.map((swatch) => {
              const selected = swatch.id === selectedColor
              return (
                <button
                  key={swatch.id}
                  type="button"
                  aria-label={`Select ${swatch.label} accent`}
                  aria-pressed={selected}
                  onClick={() => handleSelectSwatch(swatch.id)}
                  className={`!min-h-[36px] !min-w-[36px] w-9 h-9 rounded-full ${swatch.dot} border-2 transition-transform cursor-pointer ${
                    selected
                      ? 'border-white scale-110 shadow-[0_0_16px_rgba(255,255,255,0.45)]'
                      : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                />
              )
            })}
          </div>
        </motion.div>
      </div>
    </motion.div>
  )
}

// ============================================================================
// Scene 13: Grand Finale — Dedicated Normal-Flow Section (Zero Clipping / Zero Gap!)
// ============================================================================
function FinaleSection({ finaleRef, copy, hasSession }) {
  return (
    <section
      ref={finaleRef}
      className="relative min-h-[78dvh] w-full flex items-center justify-center px-5 py-24 overflow-hidden bg-gradient-to-b from-[#071126] via-[#0b132b] to-slate-950 border-t border-white/5"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(59,130,246,0.16),_transparent_62%)]" />

      <motion.div
        initial={{ opacity: 0, y: 28 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.35 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="text-center relative z-10 max-w-3xl mx-auto"
      >
        <h2 className="font-heading text-5xl sm:text-6xl md:text-8xl font-black text-white tracking-tight leading-[1.05] mb-5">
          {copy.finale.titleLine1}
          <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-theme-400 via-blue-400 to-purple-400">
            {copy.finale.titleAccent}
          </span>
        </h2>

        <p className="text-base md:text-xl text-slate-300 font-medium max-w-xl mx-auto mb-9">
          {copy.finale.subtitle}
        </p>

        <div className="flex flex-col items-center gap-4">
          <Link
            to={hasSession ? '/home' : '/register'}
            className="px-8 md:px-10 py-4 md:py-5 bg-white text-slate-950 rounded-full font-black text-lg md:text-xl hover:scale-[1.03] active:scale-[0.99] transition-transform shadow-[0_0_45px_rgba(255,255,255,0.28)] inline-flex items-center gap-2.5"
          >
            {hasSession ? copy.finale.ctaDashboard : copy.finale.ctaStart}
            <ChevronRight className="w-5 h-5 md:w-6 md:h-6" />
          </Link>

          {!hasSession && (
            <Link
              to="/login"
              className="text-sm font-semibold text-slate-400 hover:text-white transition-colors"
            >
              {copy.finale.ctaSignIn}
            </Link>
          )}
        </div>
      </motion.div>
    </section>
  )
}

// ============================================================================
// Reduced-Motion Accessible Fallback (Zero Scroll-Hijacking / Zero 3D Spin)
// ============================================================================
function ReducedMotionView({ copy, hasSession }) {
  const sections = [
    { title: `${copy.ecosystem.titleLine1} ${copy.ecosystem.titleAccent}`, desc: copy.ecosystem.subtitle },
    { title: `${copy.waterfall.titlePrefix} ${copy.waterfall.titleAccent}`, desc: copy.waterfall.subtitle },
    { title: `${copy.alerts.titlePrefix} ${copy.alerts.titleAccent}`, desc: copy.alerts.subtitle },
    { title: `${copy.chat.titleLine1} ${copy.chat.titleAccent}`, desc: copy.chat.aiMsg },
    { title: `${copy.studyPlan.titlePrefix} ${copy.studyPlan.titleAccent}`, desc: `${copy.studyPlan.subtitlePrefix} ${copy.studyPlan.subtitleHighlight} ${copy.studyPlan.subtitleSuffix}` },
    { title: `${copy.matrix.titleLine1} ${copy.matrix.titleAccent}`, desc: copy.matrix.subtitle },
    { title: copy.exams.course, desc: `${copy.exams.locationValue} · ${copy.exams.weightageValue} ${copy.exams.weightageSub}` },
    { title: `${copy.reminders.titleLine1} ${copy.reminders.titleLine2Prefix} ${copy.reminders.titleAccent}`, desc: copy.reminders.notes.slice(0, 6).join(' · ') },
    { title: `25:00 — ${copy.focus.label}`, desc: copy.focus.sublabel },
    { title: `${copy.knowledge.titlePrefix} ${copy.knowledge.titleAccent}`, desc: copy.knowledge.subtitle },
    { title: `${copy.analytics.titlePrefix} ${copy.analytics.titleAccent}`, desc: copy.analytics.subtitle },
    { title: `${copy.settings.titlePrefix} ${copy.settings.titleAccent}`, desc: copy.settings.subtitle },
  ]

  return (
    <div className="w-full bg-slate-950 text-white">
      <div className="mx-auto max-w-5xl px-5 py-16 md:py-24 grid gap-6 md:grid-cols-2">
        {sections.map((sec, i) => (
          <div
            key={i}
            className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 md:p-7 flex flex-col gap-2"
          >
            <span className="text-xs font-bold uppercase tracking-widest text-theme-400">
              {String(i + 1).padStart(2, '0')} · {copy.chapters[i]}
            </span>
            <h2 className="font-heading text-2xl font-black text-white">{sec.title}</h2>
            <p className="text-sm leading-relaxed text-slate-300">{sec.desc}</p>
          </div>
        ))}
      </div>
      <FinaleSection copy={copy} hasSession={hasSession} />
    </div>
  )
}

// ============================================================================
// Aligned 12-Scene Cinematic Dark Gradient Palette
// ============================================================================
const BG_STOPS = [
  0,
  1 / 12,
  2 / 12,
  3 / 12,
  4 / 12,
  5 / 12,
  6 / 12,
  7 / 12,
  8 / 12,
  9 / 12,
  10 / 12,
  11 / 12,
  1,
]

const BG_GRADIENTS = [
  'linear-gradient(135deg, #0b1224 0%, #020617 100%)', // 1. Ecosystem
  'linear-gradient(135deg, #0f2042 0%, #081226 100%)', // 2. Timetable
  'linear-gradient(135deg, #1b1742 0%, #0a1024 100%)', // 3. Smart Alerts
  'linear-gradient(135deg, #27104e 0%, #0c1026 100%)', // 4. AI Chat
  'linear-gradient(135deg, #082d3f 0%, #050d1e 100%)', // 5. Study Plan
  'linear-gradient(135deg, #142834 0%, #090e1f 100%)', // 6. Deadlines Matrix
  'linear-gradient(135deg, #3c0a1d 0%, #0b0916 100%)', // 7. Exams
  'linear-gradient(135deg, #261a38 0%, #0c0e1d 100%)', // 8. Reminders
  'linear-gradient(135deg, #030712 0%, #000000 100%)', // 9. Focus Mode (Obsidian)
  'linear-gradient(135deg, #241047 0%, #070a18 100%)', // 10. Knowledge Base
  'linear-gradient(135deg, #06382b 0%, #040d18 100%)', // 11. Analytics
  'linear-gradient(135deg, #0b2239 0%, #071126 100%)', // 12. Settings Control
  'linear-gradient(135deg, #071126 0%, #071126 100%)', // Seamless handoff into Finale
]

export default function LandingHelo() {
  const { language } = useLanguage()
  const copy = HELO_COPY[language] || HELO_COPY.en
  const outletCtx = useOutletContext() || {}
  const hasSession = Boolean(outletCtx.hasSession)
  const prefersReducedMotion = useReducedMotion()

  const containerRef = useRef(null)
  const finaleRef = useRef(null)
  const [scrollContainer, setScrollContainer] = useState(null)
  const [activeScene, setActiveScene] = useState(0)
  const [inFinale, setInFinale] = useState(false)
  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  )

  useEffect(() => {
    setScrollContainer(document.getElementById('main-scroll-container'))
    const onResize = () => setIsCompact(window.innerWidth < 640)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Detect when user reaches Finale section so the chapter rail highlights chapter 13
  useEffect(() => {
    const el = finaleRef.current
    if (!el || !scrollContainer) return
    const observer = new IntersectionObserver(
      ([entry]) => setInFinale(entry.isIntersecting),
      { root: scrollContainer, threshold: 0.35 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [scrollContainer])

  const { scrollYProgress } = useScroll({
    target: containerRef,
    container: scrollContainer ? { current: scrollContainer } : undefined,
    offset: ['start start', 'end end'],
  })

  // Crisp, responsive spring — eliminates sluggish drift into blurry mid-transitions
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 125,
    damping: 26,
    mass: 0.35,
    restDelta: 0.0008,
  })

  const progressScaleX = useTransform(smoothProgress, [0, 1], [0, 1])
  const bgGradient = useTransform(smoothProgress, BG_STOPS, BG_GRADIENTS)

  useMotionValueEvent(smoothProgress, 'change', (latest) => {
    const clamped = Math.max(0, Math.min(0.9999, latest))
    const idx = Math.min(SCENE_COUNT - 1, Math.floor(clamped * SCENE_COUNT))
    setActiveScene((prev) => (prev === idx ? prev : idx))
  })

  const jumpToChapter = useCallback(
    (chapterIndex) => {
      const scroller = scrollContainer || document.getElementById('main-scroll-container')
      if (!scroller) return

      if (chapterIndex >= SCENE_COUNT) {
        finaleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        return
      }

      const container = containerRef.current
      if (!container) return
      const scrollableSpan = Math.max(1, container.offsetHeight - scroller.clientHeight)
      const targetProgress = chapterIndex === 0 ? 0 : SCENE_WINDOWS[chapterIndex].center
      scroller.scrollTo({
        top: Math.round(targetProgress * scrollableSpan),
        behavior: 'smooth',
      })
    },
    [scrollContainer]
  )

  const currentChapter = inFinale ? SCENE_COUNT : activeScene
  const shouldMount = (idx) => Math.abs(idx - activeScene) <= 1

  return (
    <>
      <SEO
        title={copy.seoTitle}
        description={copy.seoDesc}
        keywords="Axon Helo, 3D student dashboard, interactive study tools, student productivity ecosystem"
      />

      {prefersReducedMotion ? (
        <ReducedMotionView copy={copy} hasSession={hasSession} />
      ) : (
        <div className="w-full bg-slate-950 selection:bg-theme-500/30 -mt-[76px]">
          {/* 1200vh Container for 12 crisp sticky scenes (~100vh per scene) */}
          <div ref={containerRef} className="h-[1200vh] relative">
            <motion.div
              className="sticky top-0 h-[100dvh] w-full overflow-hidden flex flex-col items-center justify-center will-change-transform"
              style={{ background: bgGradient }}
            >
              {/* Slim Top Scroll Progress Bar right under the sticky header */}
              <motion.div
                className="fixed lg:absolute top-[74px] md:top-[76px] left-0 right-0 h-[2px] bg-gradient-to-r from-blue-400 via-theme-400 to-purple-500 origin-left z-50 pointer-events-none"
                style={{ scaleX: progressScaleX }}
              />

              {/* Subtle Ambient Background Mesh */}
              <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute w-[620px] h-[620px] -top-[300px] -right-[260px] rounded-full blur-[110px] bg-theme-600/18" />
                <div className="absolute w-[520px] h-[520px] -bottom-[260px] -left-[220px] rounded-full blur-[110px] bg-purple-600/18" />
              </div>

              {/* Active-Window Mounted Scenes (at most 3 scenes in DOM at once) */}
              <div className="absolute inset-0">
                {shouldMount(0) && (
                  <EcosystemScene
                    progress={smoothProgress}
                    win={SCENE_WINDOWS[0]}
                    copy={copy}
                    isActive={activeScene === 0}
                    onSkip={() => jumpToChapter(SCENE_COUNT)}
                  />
                )}
                {shouldMount(1) && (
                  <WaterfallScene progress={smoothProgress} win={SCENE_WINDOWS[1]} copy={copy} />
                )}
                {shouldMount(2) && (
                  <SmartAlertsScene progress={smoothProgress} win={SCENE_WINDOWS[2]} copy={copy} />
                )}
                {shouldMount(3) && (
                  <ChatScene progress={smoothProgress} win={SCENE_WINDOWS[3]} copy={copy} />
                )}
                {shouldMount(4) && (
                  <StudyPlanScene progress={smoothProgress} win={SCENE_WINDOWS[4]} copy={copy} />
                )}
                {shouldMount(5) && (
                  <MatrixScene progress={smoothProgress} win={SCENE_WINDOWS[5]} copy={copy} />
                )}
                {shouldMount(6) && (
                  <ExamsScene progress={smoothProgress} win={SCENE_WINDOWS[6]} copy={copy} />
                )}
                {shouldMount(7) && (
                  <RemindersScene progress={smoothProgress} win={SCENE_WINDOWS[7]} copy={copy} />
                )}
                {shouldMount(8) && (
                  <FocusScene progress={smoothProgress} win={SCENE_WINDOWS[8]} copy={copy} />
                )}
                {shouldMount(9) && (
                  <KnowledgeScene
                    progress={smoothProgress}
                    win={SCENE_WINDOWS[9]}
                    copy={copy}
                    isCompact={isCompact}
                  />
                )}
                {shouldMount(10) && (
                  <AnalyticsScene progress={smoothProgress} win={SCENE_WINDOWS[10]} copy={copy} />
                )}
                {shouldMount(11) && (
                  <SettingsScene
                    progress={smoothProgress}
                    win={SCENE_WINDOWS[11]}
                    copy={copy}
                    isActive={activeScene === 11}
                  />
                )}
              </div>

              {/* Desktop Right-Side Chapter Navigation Rail */}
              <nav
                aria-label="Scene navigation"
                className="hidden lg:flex flex-col items-end gap-1.5 absolute right-5 top-1/2 -translate-y-1/2 z-50"
              >
                {copy.chapters.map((label, idx) => {
                  const active = currentChapter === idx
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => jumpToChapter(idx)}
                      aria-label={`Jump to ${label}`}
                      aria-current={active ? 'step' : undefined}
                      className="group !min-h-[24px] !min-w-[24px] py-1 px-1.5 flex items-center gap-2.5 cursor-pointer"
                    >
                      <span
                        className={`text-[11px] font-semibold tracking-wide transition-all duration-200 px-2 py-0.5 rounded-full backdrop-blur-md ${
                          active
                            ? 'opacity-100 text-white bg-slate-900/85 border border-white/15 translate-x-0'
                            : 'opacity-0 translate-x-1 text-slate-300 bg-slate-900/75 group-hover:opacity-100 group-hover:translate-x-0'
                        }`}
                      >
                        {label}
                      </span>
                      <span
                        className={`block rounded-full transition-all duration-200 ${
                          active
                            ? 'w-2.5 h-6 bg-gradient-to-b from-blue-400 to-purple-400 shadow-[0_0_12px_rgba(96,165,250,0.75)]'
                            : 'w-2 h-2 bg-white/30 group-hover:bg-white/75'
                        }`}
                      />
                    </button>
                  )
                })}
              </nav>

              {/* Mobile / Tablet Compact Floating Chapter Pill */}
              <div className="lg:hidden absolute bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1 rounded-full border border-white/15 bg-slate-950/85 px-2 py-1 shadow-2xl backdrop-blur-xl">
                <button
                  type="button"
                  onClick={() => jumpToChapter(Math.max(0, currentChapter - 1))}
                  disabled={currentChapter === 0}
                  aria-label={copy.prevScene}
                  className="!min-h-[36px] !min-w-[36px] w-9 h-9 rounded-full flex items-center justify-center text-slate-200 hover:bg-white/10 disabled:opacity-30"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <div className="px-2.5 flex items-center justify-center whitespace-nowrap">
                  <span className="text-[11px] font-bold text-theme-300 tabular-nums">
                    {String(currentChapter + 1).padStart(2, '0')} {copy.chapterOf}{' '}
                    {copy.chapters.length}
                  </span>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span className="text-xs font-bold text-white">{copy.chapters[currentChapter]}</span>
                </div>
                <button
                  type="button"
                  onClick={() => jumpToChapter(Math.min(SCENE_COUNT, currentChapter + 1))}
                  aria-label={copy.nextScene}
                  className="!min-h-[36px] !min-w-[36px] w-9 h-9 rounded-full flex items-center justify-center text-slate-200 hover:bg-white/10"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </div>

          {/* Scene 13: Seamless Grand Finale Flow Section */}
          <FinaleSection finaleRef={finaleRef} copy={copy} hasSession={hasSession} />
        </div>
      )}
    </>
  )
}
