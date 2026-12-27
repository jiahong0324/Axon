import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { createProfile, supabase } from '../lib/supabase'
import { useToast } from '../components/Toast'
import { useLanguage } from '../components/LanguageProvider'
import SEO from '../components/SEO'

export default function AuthPage({ mode = 'login' }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { showToast } = useToast()
  const isRegister = mode === 'register'
  const searchParams = new URLSearchParams(location.search)
  const [isForgot, setIsForgot] = useState(mode === 'forgot' || searchParams.get('forgot') === 'true')
  const [isGuest, setIsGuest] = useState(searchParams.get('guest') === 'true')
  const [showPassword, setShowPassword] = useState(false)
  const [guestName, setGuestName] = useState('')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { t } = useLanguage()

  async function submitGuest(e) {
    e.preventDefault()
    if (!guestName.trim()) {
      setError(t('auth.enterName'))
      return
    }
    setError('')
    setLoading(true)
    try {
      let result = await supabase.auth.signInAnonymously({
        options: { data: { full_name: guestName } }
      })
      
      if (result.error && result.error.message.toLowerCase().includes('anonymous')) {
        const dummyEmail = `guest_${Date.now()}_${Math.random().toString(36).substring(2, 7)}@guest.local`
        const randomBytes = new Uint8Array(16)
        crypto.getRandomValues(randomBytes)
        const randomHex = Array.from(randomBytes, b => b.toString(16).padStart(2, '0')).join('')
        const dummyPassword = `AxonG!${randomHex}`
        result = await supabase.auth.signUp({
          email: dummyEmail,
          password: dummyPassword,
          options: { data: { full_name: guestName } }
        })
      }
      
      if (result.error) throw result.error
      if (!result.data.session) {
        throw new Error(t('auth.guestConfigError'))
      }

      const user = result.data.user
      if (user) {
        await createProfile(user, 'student')
        await supabase.from('profiles').update({
          university: 'Guest University',
          course: 'Guest Mode',
          student_id: `GUEST-${user.id.substring(0, 8)}`
        }).eq('id', user.id)
      }
      navigate('/home')
    } catch (err) {
      setError(err.message || t('auth.guestFailed'))
    } finally {
      setLoading(false)
    }
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (isForgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(form.email, {
          redirectTo: window.location.origin
        })
        if (error) throw error
        showToast(t('auth.resetSent'), 'success')
        setIsForgot(false)
        setLoading(false)
        return
      }

      const result = isRegister
        ? await supabase.auth.signUp({ email: form.email, password: form.password, options: { data: { full_name: form.name } } })
        : await supabase.auth.signInWithPassword({ email: form.email, password: form.password })
      if (result.error) throw result.error
      
      if (isRegister) {
        await createProfile(result.data.user, 'student')
        // If email confirmation is enabled, session will be null
        if (!result.data.session) {
          showToast(t('auth.registerSuccess'), 'success')
          setForm({ name: '', email: '', password: '' })
          navigate('/login')
          return
        }
      }

      const user = result.data.user
      let { data: profile } = user
        ? await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
        : { data: null }
      if (user && !profile) {
        await createProfile(user, 'student')
        profile = { role: 'student' }
      }
      navigate(profile?.role === 'manager' ? '/manager' : '/home')
    } catch (err) {
      setError(err.message || t('auth.failed'))
    } finally {
      setLoading(false)
    }
  }

  async function handleOAuth(provider) {
    setError('')
    try {
      const options = { redirectTo: window.location.origin }
      if (provider === 'google') {
        options.queryParams = { prompt: 'select_account' }
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options
      })
      if (error) throw error
    } catch (err) {
      setError(err.message || t('auth.oauthFailed', { provider }))
    }
  }

  const pageTitle = isForgot ? t('auth.reset') : isGuest ? t('auth.guest') : (isRegister ? t('auth.signUp') : t('auth.signIn'))

  return (
    <>
      <SEO
        title={`${pageTitle} | Axon`}
        description="Access your Axon student productivity dashboard, timetable, assignments, exams, and AI study helper."
      />
      <main className="h-screen h-[100dvh] overflow-y-auto bg-[radial-gradient(circle_at_top,#E0E7FF,#EEF4FB_55%)] text-slate-900 dark:bg-[radial-gradient(circle_at_top,#1E1040,#0F172A_55%)] dark:text-white px-4 py-10 scrollbar-hide transition-colors duration-300">
        <section className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-md items-center">
          <div className="glass w-full rounded-2xl p-6 shadow-2xl">
            <div className="mb-6 text-center">
              <Link to="/" className="inline-block" aria-label="Axon Home">
                <img src="/icons/logo.png" alt="Axon logo" className="mx-auto mb-3 h-12 w-12 rounded-xl object-contain hover:scale-105 transition-transform" />
              </Link>
              <h1 className="font-heading text-3xl font-bold gradient-text">{isForgot ? t('auth.reset') : isGuest ? t('auth.guest') : 'Axon'}</h1>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{isForgot ? t('auth.resetDesc') : isGuest ? t('auth.guestDesc') : t('auth.welcomeDesc')}</p>
            </div>
            {!isForgot && !isGuest && (
              <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-200/60 dark:bg-navy-950/70 p-1">
                <Link to="/login" className={`rounded-lg py-3 text-center text-sm font-semibold transition-all ${!isRegister ? 'bg-theme-500 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}>{t('auth.signIn')}</Link>
                <Link to="/register" className={`rounded-lg py-3 text-center text-sm font-semibold transition-all ${isRegister ? 'bg-theme-500 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}>{t('auth.signUp')}</Link>
              </div>
            )}
            {isGuest ? (
              <form onSubmit={submitGuest} className="space-y-4">
                <label htmlFor="auth-guest-name" className="block">
                  <span className="label">{t('auth.name')}</span>
                  <input
                    id="auth-guest-name"
                    name="guestName"
                    className="input"
                    required
                    value={guestName}
                    onChange={e => setGuestName(e.target.value)}
                    placeholder={t('auth.namePlaceholder')}
                    autoComplete="nickname"
                    aria-label={t('auth.name')}
                  />
                </label>
                {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
                <button disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2">
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t('auth.continue')}
                </button>
                <p className="mt-4 text-center text-sm">
                  <button type="button" onClick={() => { setIsGuest(false); setError(''); }} className="font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
                    {t('auth.back')}
                  </button>
                </p>
              </form>
            ) : isForgot ? (
              <form onSubmit={submit} className="space-y-4">
                <label htmlFor="auth-forgot-email" className="block">
                  <span className="label">{t('auth.email')}</span>
                  <input
                    id="auth-forgot-email"
                    name="email"
                    className="input"
                    type="email"
                    required
                    value={form.email}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                    placeholder="student@university.edu"
                    autoComplete="email"
                    aria-label={t('auth.email')}
                  />
                </label>
                {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
                <button disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2">
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t('auth.sendLink')}
                </button>
                <p className="mt-4 text-center text-sm">
                  <button type="button" onClick={() => { setIsForgot(false); setError(''); }} className="font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
                    {t('auth.back')}
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={submit} className="space-y-4">
                {isRegister && (
                  <label htmlFor="auth-fullname" className="block">
                    <span className="label">{t('auth.fullName')}</span>
                    <input
                      id="auth-fullname"
                      name="name"
                      className="input"
                      required
                      value={form.name}
                      onChange={e => setForm({ ...form, name: e.target.value })}
                      autoComplete="name"
                      aria-label={t('auth.fullName')}
                    />
                  </label>
                )}
                <label htmlFor="auth-email" className="block">
                  <span className="label">{t('auth.email')}</span>
                  <input
                    id="auth-email"
                    name="email"
                    className="input"
                    type="email"
                    required
                    value={form.email}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                    autoComplete="email"
                    aria-label={t('auth.email')}
                  />
                </label>
                <div className="block">
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="auth-password" className="label mb-0 cursor-pointer">
                      {t('auth.password')}
                    </label>
                    {!isRegister && (
                      <button type="button" onClick={() => { setIsForgot(true); setError(''); }} className="text-xs font-medium text-theme-500 dark:text-theme-400 hover:underline">
                        {t('auth.forgot')}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      name="password"
                      className="input pr-11"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={form.password}
                      onChange={e => setForm({ ...form, password: e.target.value })}
                      autoComplete={isRegister ? 'new-password' : 'current-password'}
                      aria-label={t('auth.password')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(prev => !prev)}
                      onMouseDown={e => e.preventDefault()}
                      className="password-toggle absolute inset-y-0 right-0 flex items-center justify-center px-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors focus:outline-none"
                      aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>
                {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
                <button disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2">
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isRegister ? t('auth.create') : t('auth.signIn')}
                </button>
                <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t('auth.terms')}{' '}
                  <Link to="/terms" className="font-semibold text-theme-500 dark:text-theme-400 hover:underline">
                    {t('auth.termsLink')}
                  </Link>{' '}
                  {t('auth.and')}{' '}
                  <Link to="/privacy" className="font-semibold text-theme-500 dark:text-theme-400 hover:underline">
                    {t('auth.privacyLink')}
                  </Link>.
                </p>
              </form>
            )}
            {!isForgot && !isGuest && (
              <>
                <div className="my-6 flex items-center before:mt-0.5 before:flex-1 before:border-t before:border-slate-200 dark:before:border-white/10 after:mt-0.5 after:flex-1 after:border-t after:border-slate-200 dark:after:border-white/10">
                  <p className="mx-4 mb-0 text-center text-sm text-slate-500 dark:text-slate-400">{t('auth.or')}</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button type="button" onClick={() => handleOAuth('google')} className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white/50 dark:bg-white/5 px-4 py-3 text-sm font-semibold text-slate-700 dark:text-white transition-colors hover:bg-slate-100 dark:hover:bg-white/10">
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                    {t('auth.google')}
                  </button>
                  <button type="button" onClick={() => handleOAuth('apple')} className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white/50 dark:bg-white/5 px-4 py-3 text-sm font-semibold text-slate-700 dark:text-white transition-colors hover:bg-slate-100 dark:hover:bg-white/10">
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M16.4 12.3c-.02-2.16 1.76-3.21 1.84-3.26-1-1.46-2.56-1.68-3.13-1.7-1.33-.14-2.6.78-3.28.78-.68 0-1.73-.76-2.84-.74-1.45.02-2.79.84-3.54 2.15-1.52 2.65-.39 6.57 1.1 8.73.73 1.05 1.58 2.22 2.73 2.18 1.1-.04 1.54-.71 2.88-.71 1.33 0 1.73.71 2.88.69 1.18-.02 1.91-1.07 2.64-2.12.84-1.23 1.19-2.42 1.21-2.48-.03-.01-2.31-.89-2.49-3.48zm-1.89-5.18c.61-.75 1.03-1.78.92-2.82-.9.04-1.97.6-2.6 1.34-.56.65-1.05 1.71-.92 2.73 1 .08 2-.51 2.6-1.25z" />
                    </svg>
                    {t('auth.apple')}
                  </button>
                </div>
                <div className="mt-6 text-center">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {t('auth.lookAround')}{' '}
                    <button type="button" onClick={() => { setIsGuest(true); setError(''); }} className="font-semibold text-theme-500 dark:text-theme-400 hover:underline">
                      {t('auth.guest')}
                    </button>
                  </p>
                </div>
              </>
            )}
          </div>
        </section>
      </main>
    </>
  )
}

