import { Link } from 'react-router-dom'
import { ArrowLeft, Home } from 'lucide-react'
import SEO from '../components/SEO'

export default function NotFoundPage() {
  return (
    <>
      <SEO title="Page Not Found | Axon" description="The page you are looking for could not be found." />
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-950 text-slate-100">
        <div className="max-w-md w-full rounded-3xl border border-white/10 bg-slate-900 p-8 text-center shadow-2xl space-y-5">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-theme-400">404</p>
          <h1 className="font-heading text-3xl font-extrabold text-white">Page not found</h1>
          <p className="text-sm leading-relaxed text-slate-400">
            The link you opened does not exist or may have moved.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              to="/"
              className="flex-1 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-theme-600 px-4 text-sm font-semibold text-white transition hover:bg-theme-700"
            >
              <Home className="h-4 w-4" />
              <span>Back to Home</span>
            </Link>
            <Link
              to="/home"
              className="flex-1 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-semibold text-slate-200 transition hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    </>
  )
}
