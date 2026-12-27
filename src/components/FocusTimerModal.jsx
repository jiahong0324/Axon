import { Award, CheckCircle2, Flame, Pause, Play, RotateCcw, Timer, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import Modal from './Modal'
import { useToast } from './Toast'
import { supabase } from '../lib/supabase'
import { logActivity } from '../lib/logActivity'
import { getCurrentUser } from '../lib/authSession'

const PRESETS = [
  { id: 'pomodoro', label: '25m Focus', minutes: 25, xp: 15, isBreak: false },
  { id: 'deep', label: '50m Deep Work', minutes: 50, xp: 30, isBreak: false },
  { id: 'sprint', label: '15m Sprint', minutes: 15, xp: 10, isBreak: false },
  { id: 'break', label: '5m Break', minutes: 5, xp: 0, isBreak: true }
]

const STORAGE_KEY = 'axon_focus_sessions_v1'

function loadFocusStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
    return {
      totalMinutes: Number(raw.totalMinutes) || 0,
      totalSessions: Number(raw.totalSessions) || 0,
      totalXp: Number(raw.totalXp) || 0,
      recent: Array.isArray(raw.recent) ? raw.recent : []
    }
  } catch {
    return { totalMinutes: 0, totalSessions: 0, totalXp: 0, recent: [] }
  }
}

function playChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const now = ctx.currentTime
    ;[523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.14)
      gain.gain.setValueAtTime(0.08, now + idx * 0.14)
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.14)
      osc.stop(now + idx * 0.14 + 0.36)
    })
  } catch (_) {}
}

export default function FocusTimerModal({ isOpen, onClose, initialSubject = '' }) {
  const { showToast } = useToast()
  const [preset, setPreset] = useState(PRESETS[0])
  const [secondsLeft, setSecondsLeft] = useState(PRESETS[0].minutes * 60)
  const [running, setRunning] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [subject, setSubject] = useState(initialSubject)
  const [taskLabel, setTaskLabel] = useState('')
  const [subjects, setSubjects] = useState([])
  const [assignments, setAssignments] = useState([])
  const [stats, setStats] = useState(() => loadFocusStats())
  const originalTitleRef = useRef('')

  useEffect(() => {
    if (initialSubject) setSubject(initialSubject)
  }, [initialSubject])

  useEffect(() => {
    if (!isOpen) return
    let active = true
    ;(async () => {
      const user = await getCurrentUser().catch(() => null)
      if (!user || !active) return
      const [clsRes, assignRes] = await Promise.all([
        supabase.from('classes').select('subject').eq('user_id', user.id),
        supabase.from('assignments').select('id, title, subject').eq('user_id', user.id).neq('status', 'Done').limit(12)
      ])
      if (!active) return
      if (clsRes.data) {
        setSubjects([...new Set(clsRes.data.map(c => c.subject).filter(Boolean))])
      }
      if (assignRes.data) {
        setAssignments(assignRes.data)
      }
    })()
    return () => { active = false }
  }, [isOpen])

  useEffect(() => {
    if (!running) {
      if (originalTitleRef.current) {
        document.title = originalTitleRef.current
        originalTitleRef.current = ''
      }
      return
    }
    if (!originalTitleRef.current) {
      originalTitleRef.current = document.title
    }
    const timer = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer)
          handleComplete()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [running])

  useEffect(() => {
    if (running) {
      const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
      const secs = String(secondsLeft % 60).padStart(2, '0')
      document.title = `${mins}:${secs} · Focus | Axon`
    }
  }, [secondsLeft, running])

  useEffect(() => {
    return () => {
      if (originalTitleRef.current) {
        document.title = originalTitleRef.current
      }
    }
  }, [])

  async function handleComplete() {
    setRunning(false)
    if (soundEnabled) playChime()
    if (originalTitleRef.current) {
      document.title = originalTitleRef.current
      originalTitleRef.current = ''
    }

    if (preset.isBreak) {
      showToast('Break finished! Ready for your next focus block.', 'info')
      return
    }

    const label = taskLabel.trim() || subject.trim() || 'General Study'
    const entry = {
      id: Date.now(),
      label,
      subject: subject.trim(),
      minutes: preset.minutes,
      xp: preset.xp,
      completedAt: new Date().toISOString()
    }
    const nextStats = {
      totalMinutes: stats.totalMinutes + preset.minutes,
      totalSessions: stats.totalSessions + 1,
      totalXp: stats.totalXp + preset.xp,
      recent: [entry, ...stats.recent].slice(0, 10)
    }
    setStats(nextStats)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextStats))
    } catch (_) {}

    const user = await getCurrentUser().catch(() => null)
    if (user) {
      await logActivity(
        `Completed ${preset.minutes}m focus session`,
        'focus_session',
        label,
        user.id,
        { minutes: preset.minutes, xp: preset.xp, subject: subject.trim() || null }
      )
    }
    showToast(`Focus complete! +${preset.xp} XP earned for ${label}`, 'success')
  }

  function selectPreset(nextPreset) {
    setRunning(false)
    setPreset(nextPreset)
    setSecondsLeft(nextPreset.minutes * 60)
  }

  function resetTimer() {
    setRunning(false)
    setSecondsLeft(preset.minutes * 60)
  }

  const totalSec = preset.minutes * 60
  const progressPct = useMemo(() => {
    if (!totalSec) return 0
    return Math.min(100, Math.max(0, ((totalSec - secondsLeft) / totalSec) * 100))
  }, [secondsLeft, totalSec])

  const formattedTime = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`
  const todayMinutes = useMemo(() => {
    const todayPrefix = new Date().toISOString().slice(0, 10)
    return stats.recent
      .filter(r => (r.completedAt || '').startsWith(todayPrefix))
      .reduce((sum, r) => sum + (Number(r.minutes) || 0), 0)
  }, [stats.recent])

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Focus Timer (Pomodoro)" maxWidth="max-w-lg">
      <div className="space-y-5">
        <div className="grid grid-cols-4 gap-2">
          {PRESETS.map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectPreset(item)}
              className={`rounded-xl border px-2 py-2 text-xs font-semibold transition-all ${
                preset.id === item.id
                  ? 'border-theme-500 bg-theme-500/20 text-white'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-slate-950/60 px-6 py-7">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-theme-500/30 bg-theme-500/15 px-3 py-1 text-[11px] font-semibold text-theme-300">
            <Timer className="h-3.5 w-3.5" />
            <span>{preset.isBreak ? 'Recharge Break' : `${preset.label} · +${preset.xp} XP`}</span>
          </div>
          <p className="font-mono text-6xl font-extrabold tracking-tight text-white tabular-nums">{formattedTime}</p>
          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-theme-500 to-purple-500 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setRunning(prev => !prev)}
              className="btn-primary min-w-[132px] justify-center"
            >
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{running ? 'Pause' : secondsLeft < totalSec ? 'Resume' : 'Start Focus'}</span>
            </button>
            <button
              type="button"
              onClick={resetTimer}
              aria-label="Reset timer"
              className="btn-secondary px-3"
              title="Reset"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled(prev => !prev)}
              aria-label={soundEnabled ? 'Mute chime' : 'Enable chime'}
              className="btn-secondary px-3"
              title={soundEnabled ? 'Chime on' : 'Chime muted'}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label text-xs">Subject (optional)</span>
            <select
              className="input text-sm"
              value={subject}
              onChange={e => setSubject(e.target.value)}
            >
              <option value="">General Study</option>
              {subjects.map(subj => (
                <option key={subj} value={subj}>{subj}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label text-xs">Linked Assignment / Goal</span>
            <input
              className="input text-sm"
              list="axon-focus-assignments"
              placeholder="e.g. Finish Lab 4 report"
              value={taskLabel}
              onChange={e => setTaskLabel(e.target.value)}
            />
            <datalist id="axon-focus-assignments">
              {assignments.map(a => (
                <option key={a.id} value={a.subject ? `${a.subject}: ${a.title}` : a.title} />
              ))}
            </datalist>
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
            <p className="text-[11px] text-slate-400">Today</p>
            <p className="mt-1 font-heading text-lg font-bold text-white">{todayMinutes}m</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
            <p className="text-[11px] text-slate-400">Sessions</p>
            <p className="mt-1 flex items-center justify-center gap-1 font-heading text-lg font-bold text-emerald-400">
              <CheckCircle2 className="h-4 w-4" /> {stats.totalSessions}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
            <p className="text-[11px] text-slate-400">Focus XP</p>
            <p className="mt-1 flex items-center justify-center gap-1 font-heading text-lg font-bold text-amber-400">
              <Award className="h-4 w-4" /> +{stats.totalXp}
            </p>
          </div>
        </div>

        {stats.recent.length > 0 && (
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <Flame className="h-3.5 w-3.5 text-orange-400" /> Recent Focus Blocks
            </p>
            <div className="space-y-1.5 max-h-28 overflow-y-auto scrollbar-hide">
              {stats.recent.slice(0, 4).map(item => (
                <div key={item.id} className="flex items-center justify-between text-xs text-slate-300">
                  <span className="truncate pr-2">{item.label}</span>
                  <span className="shrink-0 text-slate-400">{item.minutes}m · +{item.xp} XP</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
