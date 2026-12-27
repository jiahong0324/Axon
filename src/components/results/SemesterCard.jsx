import { Check, Edit2, Plus, Sparkles, Trash2 } from 'lucide-react'
import { getGradeBadgeStyle } from '../../lib/tarumtGrading'

export default function SemesterCard({
  semester,
  semStat,
  gradesList = [],
  onAddCourse,
  onUpdateCourse,
  onDeleteCourse,
  onDeleteSemester,
  onToggleSubmit,
  onAIImport
}) {
  const isSubmitted = Boolean(semester.is_submitted)

  return (
    <div className="rounded-2xl bg-[#131b2e] p-6 sm:p-7 shadow-xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-5">
        <div>
          <h3 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">{semester.name}</h3>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {semester.courses?.length || 0} Courses · <span className="text-slate-300 font-bold">{semStat.totalCredits}</span> Total Credits
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-white">GPA</span>
            <span className="font-mono text-sm sm:text-lg font-black text-white">{semStat.gpa}</span>
          </div>

          {isSubmitted && (
            <button
              onClick={() => onToggleSubmit(semester.id, false)}
              className="flex items-center gap-1.5 rounded-xl bg-[#1e293b] px-4 py-2 text-xs sm:text-sm font-bold text-slate-200 hover:bg-[#283548] transition-all"
              title="Click to edit courses"
            >
              <Edit2 className="h-3.5 w-3.5 text-blue-400" />
              <span>Edit</span>
            </button>
          )}

          {!isSubmitted && (
            <button
              onClick={onAIImport}
              className="flex items-center gap-1.5 rounded-xl bg-teal-500 px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-teal-600 transition-colors"
              title="Import from screenshot"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">AI Import</span>
            </button>
          )}

          <button
            onClick={() => onDeleteSemester(semester.id)}
            aria-label={`Delete semester ${semester.name}`}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-slate-400 hover:bg-red-500/15 hover:text-red-400 transition-all"
            title="Delete Semester"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isSubmitted ? (
        <div className="divide-y divide-white/[0.06]">
          {(semester.courses || []).length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No courses listed in this semester.</p>
          ) : (
            (semester.courses || []).map((course, idx) => (
              <div
                key={course.id || idx}
                className="flex items-start sm:items-center justify-between gap-3 py-3.5 text-sm sm:text-base"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 min-w-0 flex-1 pr-2">
                  {course.course_code && (
                    <span className="w-fit sm:w-24 shrink-0 text-center font-mono text-xs font-bold uppercase rounded-md sm:rounded-lg bg-white/5 py-0.5 sm:py-1 px-1.5 text-slate-300 tracking-wider">
                      {course.course_code}
                    </span>
                  )}
                  <span className={`font-semibold text-white text-sm sm:text-base leading-snug break-words ${course.course_code ? 'pl-1 sm:pl-0' : ''}`}>
                    {course.course_name || 'Course'}
                  </span>
                </div>

                <div className="flex items-center gap-2 sm:gap-4 shrink-0 pt-0.5 sm:pt-0">
                  <span className="text-right text-xs sm:text-sm font-medium text-slate-400 shrink-0">
                    {course.credit_hours || 0} Credits
                  </span>
                  <span className={`inline-flex items-center justify-center w-10 sm:w-11 h-8 rounded-lg font-mono text-xs sm:text-sm font-bold shrink-0 border ${getGradeBadgeStyle(course.grade)}`}>
                    {course.grade || '-'}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          <div className="divide-y divide-white/[0.06]">
            {(semester.courses || []).map((course) => (
              <div
                key={course.id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-3 py-3.5 first:pt-0"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 flex-1 w-full md:w-auto">
                  <input
                    className="w-full sm:w-28 bg-transparent text-xs sm:text-sm font-semibold text-slate-400 placeholder:text-slate-500 focus:outline-none"
                    placeholder="Code"
                    value={course.course_code || ''}
                    onChange={e => onUpdateCourse(semester.id, course.id, { course_code: e.target.value })}
                  />
                  <input
                    className="bg-transparent flex-1 w-full text-sm sm:text-base font-semibold text-white placeholder:text-slate-500 focus:outline-none min-w-0"
                    placeholder="Course"
                    value={course.course_name || ''}
                    onChange={e => onUpdateCourse(semester.id, course.id, { course_name: e.target.value })}
                  />
                </div>

                <div className="flex items-center justify-between md:justify-end gap-2.5 w-full md:w-auto shrink-0 pt-2 md:pt-0 border-t md:border-0 border-white/5">
                  <div className="flex items-center gap-2.5 flex-1 md:flex-initial">
                    <select
                      className="bg-[#1a2236] rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold text-slate-300 border-0 focus:outline-none flex-1 md:flex-initial"
                      value={course.credit_hours || ''}
                      onChange={e => onUpdateCourse(semester.id, course.id, { credit_hours: e.target.value })}
                    >
                      <option value="">Credit</option>
                      {[1, 2, 3, 4, 5, 6].map(c => <option key={c} value={c}>{c} Credits</option>)}
                    </select>

                    <select
                      className="bg-[#1a2236] rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold text-slate-300 border-0 focus:outline-none flex-1 md:flex-initial"
                      value={course.grade || ''}
                      onChange={e => onUpdateCourse(semester.id, course.id, { grade: e.target.value })}
                    >
                      <option value="">Grade</option>
                      {gradesList.map(g => <option key={g.grade} value={g.grade}>{g.grade}</option>)}
                    </select>
                  </div>

                  <button
                    onClick={() => onDeleteCourse(semester.id, course.id)}
                    aria-label="Remove course"
                    className="p-2 text-slate-500 hover:text-red-400 transition-colors shrink-0"
                    title="Remove course"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={() => onAddCourse(semester.id, { course_code: '', course_name: '', credit_hours: '', grade: '' })}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-transparent py-3 text-xs sm:text-sm font-bold text-blue-400 hover:bg-white/[0.03] transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>Add Course</span>
          </button>

          <button
            onClick={() => onToggleSubmit(semester.id, true)}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-500 py-3.5 text-xs sm:text-sm font-bold text-white hover:bg-blue-600 transition-all shadow-md"
          >
            <Check className="h-4 w-4" />
            <span>Submit</span>
          </button>
        </>
      )}
    </div>
  )
}
