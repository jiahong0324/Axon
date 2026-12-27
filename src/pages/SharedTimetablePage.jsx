import { ArrowRight, Calendar, Clock, Download, MapPin, Users } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ClassTypeBadge from '../components/ClassTypeBadge'
import SEO from '../components/SEO'
import { buildTimetableIcs, downloadIcsFile } from '../lib/icsExport'
import { decodeTimetableShare, SHARE_DAYS } from '../lib/timetableShare'
import { formatTime } from '../lib/utils'

export default function SharedTimetablePage() {
  const [searchParams] = useSearchParams()
  const rawToken = searchParams.get('d') || ''
  const shared = useMemo(() => decodeTimetableShare(rawToken), [rawToken])

  if (!shared) {
    return (
      <div className="min-h-screen bg-[#0A0F1E] text-white flex items-center justify-center px-4">
        <SEO title="Shared Timetable | Axon" description="View a shared weekly university timetable on Axon." />
        <div className="max-w-md w-full rounded-3xl border border-white/10 bg-slate-900/80 p-8 text-center">
          <Calendar className="mx-auto h-10 w-10 text-theme-400 mb-3" />
          <h1 className="font-heading text-xl font-bold">Invalid or Expired Timetable Link</h1>
          <p className="mt-2 text-sm text-slate-400">Ask your friend to generate a fresh share link from their Axon Timetable menu.</p>
          <Link to="/" className="btn-primary mt-6 inline-flex">Go to Axon</Link>
        </div>
      </div>
    )
  }

  const activeDays = SHARE_DAYS.filter(day => shared.classes.some(c => c.day === day))

  return (
    <div className="min-h-screen bg-[#0A0F1E] text-white px-4 py-8 md:px-8">
      <SEO title={`${shared.name}'s Timetable | Axon`} description={`View ${shared.name}'s weekly timetable and find common free time slots on Axon.`} />
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-slate-900/70 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <img src="/icons/logo.png" alt="Axon logo" className="h-10 w-10 rounded-xl object-contain" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-theme-400">Shared Axon Timetable</p>
              <h1 className="font-heading text-2xl font-extrabold">{shared.name}&apos;s Weekly Schedule</h1>
              <p className="text-xs text-slate-400">{shared.classes.length} classes across {activeDays.length} days</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadIcsFile(buildTimetableIcs(shared.classes, { calendarName: `${shared.name} Timetable` }), `${shared.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-timetable.ics`)}
              className="btn-secondary text-xs"
            >
              <Download className="h-4 w-4" /> Export .ics
            </button>
            <Link
              to={`/timetable?compare=${encodeURIComponent(rawToken)}`}
              className="btn-primary text-xs"
            >
              <Users className="h-4 w-4" /> Compare Free Slots <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </header>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {activeDays.map(day => {
            const dayClasses = shared.classes
              .filter(c => c.day === day)
              .sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''))
            return (
              <section key={day} className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                <h2 className="mb-3 font-heading text-base font-bold text-white flex items-center justify-between">
                  <span>{day}</span>
                  <span className="text-xs font-normal text-slate-400">{dayClasses.length} classes</span>
                </h2>
                <div className="space-y-2.5">
                  {dayClasses.map(cls => (
                    <div key={cls.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-sm text-white">{cls.subject}</p>
                        <ClassTypeBadge type={cls.class_type} />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-theme-400" />
                          {formatTime(cls.start_time)} – {formatTime(cls.end_time)}
                        </span>
                        {cls.classroom && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-500" />
                            {cls.classroom}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )
}
