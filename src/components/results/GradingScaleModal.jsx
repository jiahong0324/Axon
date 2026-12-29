import { useEffect, useState } from 'react'
import { Check, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import Modal from '../Modal'
import {
  GRADING_SYSTEMS,
  GRADING_SYSTEM_LIST,
  getActiveGradingSystem,
  gradesMatchPreset,
  normalizeCustomGrades,
  serializeCustomGrades
} from '../../lib/tarumtGrading'
import { saveGradingScalePreferences } from '../../lib/preferences'

function toDraftRows(grades) {
  return (grades || []).map((g, idx) => ({
    rowId: `${g.grade}-${idx}-${Date.now()}`,
    grade: g.grade,
    minMark: String(g.minMark),
    point: Number(g.point).toFixed(2),
    description: g.description || ''
  }))
}

function validateDraftRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { error: 'Add at least one grade row.' }
  }
  const seen = new Set()
  const parsed = []

  for (const row of rows) {
    const grade = String(row.grade || '').trim().toUpperCase()
    if (!grade) {
      return { error: 'Every row must have a grade label (e.g. A, B+, F).' }
    }
    if (seen.has(grade)) {
      return { error: `Duplicate grade "${grade}" found.` }
    }
    const minMark = Number(row.minMark)
    const point = Number(row.point)
    if (row.minMark === '' || !Number.isFinite(minMark) || minMark < 0 || minMark > 100) {
      return { error: `Min % for "${grade}" must be between 0 and 100.` }
    }
    if (row.point === '' || !Number.isFinite(point) || point < 0 || point > 5) {
      return { error: `Grade point for "${grade}" must be between 0.00 and 5.00.` }
    }
    seen.add(grade)
    parsed.push({
      grade,
      minMark,
      point,
      description: row.description
    })
  }

  const normalized = normalizeCustomGrades(parsed)
  if (!normalized || normalized.length === 0) {
    return { error: 'Please enter valid grade values.' }
  }
  return { normalized, error: null }
}

export default function GradingScaleModal({ isOpen, onClose, user = null, onSaved }) {
  const [selectedPresetId, setSelectedPresetId] = useState('tarumt')
  const [draftRows, setDraftRows] = useState([])
  const [isEditingTable, setIsEditingTable] = useState(false)
  const [validationError, setValidationError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    const current = getActiveGradingSystem()
    setSelectedPresetId(current.id || 'tarumt')
    setDraftRows(toDraftRows(current.grades))
    setIsEditingTable(false)
    setValidationError('')
  }, [isOpen])

  function handleSelectPreset(presetId) {
    const preset = GRADING_SYSTEMS[presetId]
    if (!preset) return
    setSelectedPresetId(preset.id)
    setDraftRows(toDraftRows(preset.grades))
    setValidationError('')
  }

  function handleUpdateRow(rowId, field, value) {
    setDraftRows(prev => prev.map(r => (r.rowId === rowId ? { ...r, [field]: value } : r)))
    if (validationError) setValidationError('')
  }

  function handleAddRow() {
    setDraftRows(prev => [
      ...prev,
      {
        rowId: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        grade: '',
        minMark: '',
        point: '',
        description: ''
      }
    ])
    setValidationError('')
  }

  function handleRemoveRow(rowId) {
    if (draftRows.length <= 1) return
    setDraftRows(prev => prev.filter(r => r.rowId !== rowId))
    if (validationError) setValidationError('')
  }

  function handleResetToDefault() {
    const def = GRADING_SYSTEMS.tarumt
    setSelectedPresetId(def.id)
    setDraftRows(toDraftRows(def.grades))
    setIsEditingTable(false)
    setValidationError('')
  }

  const previewCheck = validateDraftRows(draftRows)
  const previewGrades = previewCheck.normalized || GRADING_SYSTEMS[selectedPresetId]?.grades || GRADING_SYSTEMS.tarumt.grades
  const isModifiedFromPreset = previewCheck.normalized
    ? !gradesMatchPreset(previewCheck.normalized, selectedPresetId)
    : true
  const isCleanDefault = selectedPresetId === 'tarumt' && !isModifiedFromPreset

  async function handleSave() {
    const result = validateDraftRows(draftRows)
    if (result.error) {
      setValidationError(result.error)
      setIsEditingTable(true)
      return
    }

    setSaving(true)
    try {
      const matchesPreset = gradesMatchPreset(result.normalized, selectedPresetId)
      const customGradesJson = matchesPreset ? '' : serializeCustomGrades(result.normalized)
      await saveGradingScalePreferences(user, {
        presetId: selectedPresetId,
        customGradesJson
      })
      onSaved?.(getActiveGradingSystem())
      onClose?.()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Grading Scale"
      maxWidth="max-w-lg"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-5">
        {/* Preset Selector (2x2 Cards) */}
        <div>
          <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Preset
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {GRADING_SYSTEM_LIST.map(preset => {
              const isSelected = selectedPresetId === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.id)}
                  className={`group relative flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                    isSelected
                      ? 'border-blue-500/60 bg-blue-500/15 shadow-sm'
                      : 'border-white/[0.07] bg-[#0e1626]/90 hover:border-white/15 hover:bg-[#131d33]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className={`text-xs sm:text-sm font-bold ${isSelected ? 'text-white' : 'text-slate-200'}`}>
                      {preset.shortName}
                    </span>
                    {preset.isDefault ? (
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        isSelected
                          ? 'bg-blue-500/25 text-blue-200'
                          : 'bg-white/[0.06] text-slate-400'
                      }`}>
                        Default
                      </span>
                    ) : isSelected ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                    ) : null}
                  </div>
                  <span className="mt-1 text-[11px] leading-snug text-slate-400 line-clamp-1">
                    {preset.subtitle}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Grade Table Preview / Inline Customizer */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Grade Table
              </p>
              {isModifiedFromPreset && (
                <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-300 border border-blue-500/25">
                  Custom
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (isEditingTable && previewCheck.normalized) {
                  setDraftRows(toDraftRows(previewCheck.normalized))
                }
                setIsEditingTable(prev => !prev)
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors border ${
                isEditingTable
                  ? 'border-blue-500/40 bg-blue-500/15 text-blue-300 hover:bg-blue-500/25'
                  : 'border-white/[0.08] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              {isEditingTable ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Done</span>
                </>
              ) : (
                <>
                  <Pencil className="h-3 w-3" />
                  <span>Customize</span>
                </>
              )}
            </button>
          </div>

          {validationError && (
            <div className="mb-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300">
              {validationError}
            </div>
          )}

          {isEditingTable ? (
            <div className="space-y-2">
              <div className="grid grid-cols-[68px_1fr_1fr_32px] items-center gap-2 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <span>Grade</span>
                <span>Min %</span>
                <span>Point</span>
                <span />
              </div>

              <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1 scrollbar-hide">
                {draftRows.map(row => (
                  <div
                    key={row.rowId}
                    className="grid grid-cols-[68px_1fr_1fr_32px] items-center gap-2 rounded-xl bg-[#0e1626] p-2 border border-white/[0.05]"
                  >
                    <input
                      type="text"
                      maxLength={6}
                      value={row.grade}
                      onChange={e => handleUpdateRow(row.rowId, 'grade', e.target.value.toUpperCase())}
                      placeholder="A+"
                      aria-label="Grade label"
                      className="w-full rounded-lg bg-[#1a2236] px-2.5 py-1.5 text-center font-mono text-xs font-bold text-white placeholder:text-slate-500 border border-transparent focus:border-blue-500/50 focus:outline-none"
                    />
                    <div className="relative">
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max="100"
                        step="any"
                        value={row.minMark}
                        onChange={e => handleUpdateRow(row.rowId, 'minMark', e.target.value)}
                        placeholder="80"
                        aria-label="Minimum percentage"
                        className="w-full rounded-lg bg-[#1a2236] px-2.5 py-1.5 pr-6 font-mono text-xs font-semibold text-white placeholder:text-slate-500 border border-transparent focus:border-blue-500/50 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">%</span>
                    </div>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="5"
                      step="0.01"
                      value={row.point}
                      onChange={e => handleUpdateRow(row.rowId, 'point', e.target.value)}
                      placeholder="4.00"
                      aria-label="Grade point"
                      className="w-full rounded-lg bg-[#1a2236] px-2.5 py-1.5 font-mono text-xs font-semibold text-white placeholder:text-slate-500 border border-transparent focus:border-blue-500/50 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(row.rowId)}
                      disabled={draftRows.length <= 1}
                      aria-label={`Delete grade ${row.grade || 'row'}`}
                      className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleAddRow}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 py-2.5 text-xs font-semibold text-blue-400 hover:border-blue-500/40 hover:bg-blue-500/5 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Grade</span>
              </button>
              <p className="text-[11px] text-slate-500">
                Rows auto-sort by Min % and compute mark ranges when saved.
              </p>
            </div>
          ) : (
            <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1 scrollbar-hide">
              {previewGrades.map(g => (
                <div
                  key={g.grade}
                  className="flex items-center justify-between rounded-xl bg-[#0e1626] px-3.5 py-2 text-xs border border-white/[0.04]"
                >
                  <div className="flex items-center gap-3">
                    <span className="grid h-6 w-8 place-items-center rounded-md bg-blue-500/15 font-mono text-xs font-bold text-blue-400">
                      {g.grade}
                    </span>
                    <span className="font-semibold text-slate-300">{g.markRange}%</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-white">{g.point.toFixed(4)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={handleResetToDefault}
            disabled={isCleanDefault}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset to Default</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-white/[0.05] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="rounded-xl bg-blue-500 px-5 py-2 text-xs font-bold text-white hover:bg-blue-600 disabled:opacity-50 transition-colors shadow-md"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
