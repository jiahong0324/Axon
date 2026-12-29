import { SlidersHorizontal } from 'lucide-react'

export default function GradingScaleCard({ system, highlightGrade = '', onEdit }) {
  if (!system) return null

  return (
    <div className="lg:col-span-1 rounded-2xl bg-[#131b2e] p-6 shadow-xl sticky top-6 border border-white/[0.04]">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h4 className="text-sm font-bold uppercase tracking-wider text-white">
            Grading Scale
          </h4>
          {system.isCustom && (
            <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-300 border border-blue-500/25">
              Custom
            </span>
          )}
        </div>

        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            aria-label="Edit grading scale"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/[0.09] hover:text-white transition-colors border border-white/[0.06]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-blue-400" />
            <span>Edit</span>
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {system.grades.map(g => {
          const isCurrent = Boolean(highlightGrade) && highlightGrade === g.grade
          return (
            <div
              key={g.grade}
              className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-xs sm:text-sm transition-all ${
                isCurrent
                  ? 'bg-blue-500/20 border border-blue-500/50 shadow-md ring-1 ring-blue-500/30'
                  : 'bg-[#0e1626]'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className={`grid h-7 w-8 place-items-center rounded-lg font-bold ${
                  isCurrent ? 'bg-blue-500 text-white' : 'bg-blue-500/15 text-blue-400'
                }`}>
                  {g.grade}
                </span>
                <span className={`font-semibold ${isCurrent ? 'text-white' : 'text-slate-300'}`}>
                  {g.markRange}%
                </span>
              </div>
              <div className="text-right">
                <span className="font-mono font-bold text-white text-sm">{g.point.toFixed(4)}</span>
                <span className="ml-2 hidden xl:inline text-[10px] text-slate-400 font-medium">{g.description}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
