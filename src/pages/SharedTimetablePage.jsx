import { Clock, Share2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import SEO from '../components/SEO'

export default function SharedTimetablePage() {
  return (
    <div className="h-full overflow-y-auto bg-[#0A0F1E] text-white flex items-center justify-center px-4 py-8">
      <SEO title="Shared Timetable — Coming Soon | Axon" description="Timetable sharing and common free slot comparison on Axon are coming soon." />
      <div className="max-w-md w-full rounded-3xl border border-white/10 bg-slate-900/80 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-theme-500/30 bg-theme-500/15 text-theme-400">
          <Share2 className="h-6 w-6" />
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-theme-500/30 bg-theme-500/15 px-3 py-1 text-xs font-semibold text-theme-300">
          <Clock className="h-3.5 w-3.5" />
          Coming Soon
        </span>
        <h1 className="mt-4 font-heading text-xl font-bold text-white">Share &amp; Common Free Slots</h1>
        <p className="mt-2 text-sm text-slate-400 leading-relaxed">
          Timetable sharing and common free slot comparison are temporarily paused while we polish the experience. Check back soon!
        </p>
        <Link to="/" className="btn-primary mt-6 inline-flex text-sm">Go to Axon</Link>
      </div>
    </div>
  )
}
