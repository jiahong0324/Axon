import { useEffect, useState } from 'react'
import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import Modal from '../Modal'
import {
  GRADING_SYSTEMS,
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
  const [draftRows, setDraftRows] = useState([])
  const [validationError, setValidationError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    const current = getActiveGradingSystem()
    setDraftRows(toDraftRows(current.grades))
    setValidationError('')
  }, [isOpen])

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
    setDraftRows(toDraftRows(GRADING_SYSTEMS.tarumt.grades))
    setValidationError('')
  }

  const previewCheck = validateDraftRows(draftRows)
  const isCleanDefault = Boolean(previewCheck.normalized && gradesMatchPreset(previewCheck.normalized, 'tarumt'))

  async function handleSave() {
    const result = validateDraftRows(draftRows)
    if (result.error) {
      setValidationError(result.error)
      return
    }

    setSaving(true)
    try {
      const matchesDefault = gradesMatchPreset(result.normalized, 'tarumt')
      const customGradesJson = matchesDefault ? '' : serializeCustomGrades(result.normalized)
      await saveGradingScalePreferences(user, {
        presetId: 'tarumt',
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
      bodyClassName="!overflow-hidden"
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {validationError && (
          <div className="mb-3 shrink-0 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300">
            {validationError}
          </div>
        )}

        {/* Column Headers */}
        <div className="mb-2 grid shrink-0 grid-cols-[84px_1fr_1fr_40px] items-center gap-2.5 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          <span className="text-center">Grade</span>
          <span className="pl-1">Min %</span>
          <span className="pl-1">Point</span>
          <span />
        </div>

        {/* Scrollable Editable Rows + Add Button */}
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1 pb-2 scrollbar-hide">
          <div className="space-y-2">
            {draftRows.map(row => (
              <div
                key={row.rowId}
                className="grid grid-cols-[84px_1fr_1fr_40px] items-center gap-2.5"
              >
                <input
                  type="text"
                  maxLength={6}
                  value={row.grade}
                  onChange={e => handleUpdateRow(row.rowId, 'grade', e.target.value.toUpperCase())}
                  placeholder="A+"
                  aria-label="Grade label"
                  className="h-11 w-full rounded-xl bg-blue-500/10 border border-blue-500/20 px-3 text-center font-mono text-sm font-bold text-blue-300 placeholder:text-slate-500 hover:border-blue-400/35 focus:border-blue-400 focus:bg-blue-500/15 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all"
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
                    className="h-11 w-full rounded-xl bg-[#0e1626] border border-white/10 px-3.5 pr-8 font-mono text-sm font-semibold text-white placeholder:text-slate-500 hover:border-white/20 focus:border-blue-500/60 focus:bg-[#131d33] focus:ring-2 focus:ring-blue-500/15 focus:outline-none transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">%</span>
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
                  className="h-11 w-full rounded-xl bg-[#0e1626] border border-white/10 px-3.5 font-mono text-sm font-semibold text-white placeholder:text-slate-500 hover:border-white/20 focus:border-blue-500/60 focus:bg-[#131d33] focus:ring-2 focus:ring-blue-500/15 focus:outline-none transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveRow(row.rowId)}
                  disabled={draftRows.length <= 1}
                  aria-label={`Delete grade ${row.grade || 'row'}`}
                  className="!min-h-0 !min-w-0 grid h-11 w-10 place-items-center rounded-xl text-slate-500 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAddRow}
            className="!min-h-0 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 text-xs sm:text-sm font-semibold text-blue-400 hover:border-blue-500/40 hover:bg-blue-500/5 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Add Grade</span>
          </button>

          <p className="text-[11px] text-slate-500">
            Rows auto-sort by Min % and compute mark ranges when saved.
          </p>
        </div>

        {/* Pinned Footer */}
        <div className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={handleResetToDefault}
            disabled={isCleanDefault}
            className="!min-h-[40px] !min-w-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset to Default</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="!min-h-[40px] !min-w-0 rounded-xl bg-white/[0.05] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="!min-h-[40px] !min-w-0 rounded-xl bg-blue-500 px-5 py-2 text-xs font-bold text-white hover:bg-blue-600 disabled:opacity-50 transition-colors shadow-md"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
