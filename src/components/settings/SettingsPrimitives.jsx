import { useEffect, useState } from 'react'
import ToggleSwitch from '../ToggleSwitch'
import { useLanguage } from '../LanguageProvider'
import { updatePreference } from '../../lib/preferences'

export function Section({ id, title, children }) {
  return (
    <section id={id} className="card scroll-mt-24 space-y-4">
      <h2 className="section-header">{title}</h2>
      {children}
    </section>
  )
}

export function Field({ label, children }) {
  return (
    <label className="block space-y-1">
      <span className="label">{label}</span>
      {children}
    </label>
  )
}

export function ThemeSegment() {
  return (
    <div>
      <p className="label">Theme</p>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-theme-500/30 bg-gradient-to-r from-theme-500/15 to-purple-600/15 px-4 py-3 text-sm">
        <div className="flex items-center gap-2.5">
          <span className="text-base" aria-hidden="true">🌙</span>
          <div>
            <p className="font-semibold text-white">Axon Midnight Dark</p>
            <p className="text-xs text-slate-400">Signature eye-friendly dark surface — customize your accent color below.</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-theme-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-theme-300">Active</span>
      </div>
    </div>
  )
}

export function Segment({ label, value, onChange, options }) {
  return (
    <div>
      <p className="label">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map(opt => (
          <button
            key={opt}
            className={`rounded-xl border px-3 py-2 capitalize ${value === opt ? 'border-theme-500 bg-theme-500/20' : 'border-white/10'}`}
            onClick={() => onChange(opt)}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  )
}

export function ToggleRow({ label, checked, onChange }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-white/10 p-3">
      <span>{label}</span>
      <ToggleSwitch isOn={checked} onToggle={() => onChange(!checked)} />
    </div>
  )
}

export function PreferenceToggle({ label, k }) {
  const [checked, setChecked] = useState(() => localStorage.getItem(k) !== 'false')

  useEffect(() => {
    const handleSync = () => {
      setChecked(localStorage.getItem(k) !== 'false')
    }
    window.addEventListener('preferences-synced', handleSync)
    return () => window.removeEventListener('preferences-synced', handleSync)
  }, [k])

  return (
    <ToggleRow
      label={label}
      checked={checked}
      onChange={next => {
        setChecked(next)
        updatePreference(null, k, next)
      }}
    />
  )
}

export function MinuteSelector({ value, onChange }) {
  const [selected, setSelected] = useState(String(value))
  const { t } = useLanguage()

  useEffect(() => {
    setSelected(String(value))
  }, [value])

  const mins = ['5', '10', '15', '20', '30']

  return (
    <div>
      <p className="label">{t('settings.remindBeforeClass')}</p>
      <div className="flex flex-wrap gap-2">
        {mins.map(v => (
          <button
            key={v}
            onClick={() => {
              setSelected(v)
              onChange(v)
            }}
            className={`rounded-full px-4 py-2 text-sm ${selected === v ? 'bg-theme-500 text-white' : 'border border-white/10'}`}
          >
            {t(`settings.${v}min`)}
          </button>
        ))}
      </div>
    </div>
  )
}

export function AttendanceMinuteSelector({ value, onChange }) {
  const [selected, setSelected] = useState(String(value))
  const { t } = useLanguage()

  useEffect(() => {
    setSelected(String(value))
  }, [value])

  const mins = ['5', '10', '15', '20']

  return (
    <div>
      <p className="label">Remind Before Class End</p>
      <div className="flex flex-wrap gap-2">
        {mins.map(v => (
          <button
            key={v}
            onClick={() => {
              setSelected(v)
              onChange(v)
            }}
            className={`rounded-full px-4 py-2 text-sm ${selected === v ? 'bg-theme-500 text-white' : 'border border-white/10'}`}
          >
            {t(`settings.${v}min`)}
          </button>
        ))}
      </div>
    </div>
  )
}

export function accentHex(color) {
  return { blue: '#3B82F6', purple: '#8B5CF6', green: '#10B981', cyan: '#06B6D4', orange: '#F97316', red: '#EF4444', pink: '#EC4899' }[color] || '#3B82F6'
}

export function colorName(value) {
  if (!value?.startsWith?.('#')) return value || 'blue'
  const normalized = value.toUpperCase()
  const match = Object.entries({ blue: '#3B82F6', purple: '#8B5CF6', green: '#10B981', cyan: '#06B6D4', orange: '#F97316', red: '#EF4444', pink: '#EC4899' }).find(([, hex]) => hex === normalized)
  return match?.[0] || 'blue'
}

export const backupRowKeys = {
  class: c => [c?.subject, c?.day, c?.start_time, c?.end_time, c?.class_type || '', c?.classroom || '', c?.date || ''].map(v => String(v || '').trim().toLowerCase()).join('|'),
  assignment: a => [a?.title, a?.subject || '', a?.deadline || ''].map(v => String(v || '').trim().toLowerCase()).join('|'),
  exam: e => [e?.subject, e?.exam_date || '', e?.start_time || '', e?.exam_type || 'Final'].map(v => String(v || '').trim().toLowerCase()).join('|'),
  reminder: r => [r?.title, r?.reminder_time || '', r?.repeat_type || 'once'].map(v => String(v || '').trim().toLowerCase()).join('|'),
  linked: p => String(p?.id || p?.name || '').trim().toLowerCase(),
  semester: s => String(s?.name || s?.id || '').trim().toLowerCase()
}

export function dedupeByKey(rows, keyFn) {
  const seen = new Set()
  const out = []
  ;(rows || []).forEach(row => {
    if (!row) return
    const key = keyFn(row)
    if (!key || seen.has(key)) return
    seen.add(key)
    out.push(row)
  })
  return out
}

export function safeParseArray(raw) {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}
