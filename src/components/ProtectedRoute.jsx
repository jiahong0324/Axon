import { Suspense, lazy, useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { clearCachedSession, getCurrentSession, setCachedSession } from '../lib/authSession'
import NotificationManager from './NotificationManager'
import Sidebar from './Sidebar'
import { syncPreferences } from '../lib/preferences'
import { compactSessionIfNeeded, isBadRequestError, isMetadataBloated } from '../lib/sessionRepair'
import SplashLoading from './SplashLoading'
import LoadingSpinner from './LoadingSpinner'
import OfflineBanner from './OfflineBanner'
import { prefetchRoleRoutes } from '../lib/routePrefetch'

const ManagerSidebar = lazy(() => import('./ManagerSidebar'))
const NotificationCenter = lazy(() => import('./NotificationCenter'))
const CommandPalette = lazy(() => import('./CommandPalette'))
const FocusTimerModal = lazy(() => import('./FocusTimerModal'))

// In-memory cache across route changes so navigation between pages never re-flashes SplashLoading
let cachedSession = null
let cachedProfile = null
let initialAuthChecked = false

export function clearAuthCache() {
  cachedSession = null
  cachedProfile = null
  initialAuthChecked = false
  clearCachedSession()
}

export function updateAuthCache(updatedFields) {
  if (cachedProfile) {
    cachedProfile = { ...cachedProfile, ...updatedFields }
  } else {
    cachedProfile = updatedFields
  }
  const uid = cachedProfile?.id || cachedSession?.user?.id
  if (uid) {
    try {
      localStorage.setItem(`axon_profile_cache_${uid}`, JSON.stringify(cachedProfile))
    } catch (_) {}
  }
}

export default function ProtectedRoute({ children, requireRole = 'student' }) {
  const [session, setSession] = useState(() => cachedSession)
  const [profile, setProfile] = useState(() => cachedProfile)
  const [loading, setLoading] = useState(() => !initialAuthChecked)
  const [focusTimerOpen, setFocusTimerOpen] = useState(false)
  const [focusSubject, setFocusSubject] = useState('')
  const location = useLocation()

  useEffect(() => {
    const handleOpenFocus = (e) => {
      setFocusSubject(e?.detail?.subject || '')
      setFocusTimerOpen(true)
    }
    window.addEventListener('axon:open-focus-timer', handleOpenFocus)
    return () => window.removeEventListener('axon:open-focus-timer', handleOpenFocus)
  }, [])

  useEffect(() => {
    if (!loading) {
      const deferredPaths = ['/home', '/timetable', '/exercise', '/health', '/manager']
      if (!deferredPaths.includes(location.pathname)) {
        window.hidePrerenderSplash?.()
      }
    }
  }, [loading, location.pathname])

  useEffect(() => {
    if (session?.user) {
      syncPreferences(session.user)
    }
  }, [session?.user?.id])

  useEffect(() => {
    if (!loading && session?.user && profile) {
      prefetchRoleRoutes(profile.role || 'student')
    }
  }, [loading, session?.user?.id, profile?.role])

  useEffect(() => {
    let active = true

    async function checkAuth() {
      try {
        const initialSession = await getCurrentSession()
        let currentSession = initialSession
        if (currentSession?.user) {
          if (isMetadataBloated(currentSession.user)) {
            const compacted = await compactSessionIfNeeded(currentSession)
            if (compacted?.session) currentSession = compacted.session
          }

          let { data, error: profileErr } = await supabase.from('profiles').select('*').eq('id', currentSession.user.id).maybeSingle()
          if (isBadRequestError(profileErr)) {
            const compacted = await compactSessionIfNeeded(currentSession, { force: true })
            if (compacted?.session) currentSession = compacted.session
            const retryRes = await supabase.from('profiles').select('*').eq('id', currentSession.user.id).maybeSingle()
            data = retryRes.data
            profileErr = retryRes.error
          }

          const profileCacheKey = `axon_profile_cache_${currentSession.user.id}`
          let dbErrorMessage = profileErr?.message || ''

          if (profileErr) {
            console.error('Failed to fetch profile in ProtectedRoute:', profileErr)
            try {
              const cachedRaw = localStorage.getItem(profileCacheKey)
              if (cachedRaw) data = JSON.parse(cachedRaw)
            } catch (_) {}
          } else if (!data) {
            const { error: upsertErr } = await supabase.from('profiles').upsert({
              id: currentSession.user.id,
              email: currentSession.user.email,
              full_name: currentSession.user.user_metadata?.full_name || '',
              role: 'student',
              is_active: true
            }, { onConflict: 'id' })

            if (upsertErr) {
              console.error('Failed to initialize profile in ProtectedRoute (check RLS policies):', upsertErr)
              dbErrorMessage = upsertErr.message || 'Profile access blocked'
              try {
                const cachedRaw = localStorage.getItem(profileCacheKey)
                if (cachedRaw) data = JSON.parse(cachedRaw)
              } catch (_) {}
            } else {
              const { data: newData } = await supabase.from('profiles').select('*').eq('id', currentSession.user.id).maybeSingle()
              data = newData
            }
          }

          if (data?.is_active === false) {
            clearAuthCache()
            await supabase.auth.signOut().catch(() => {})
            if (active) {
              setSession(null)
              setProfile(null)
              setLoading(false)
            }
            return
          }

          if (data && data.id) {
            try {
              localStorage.setItem(profileCacheKey, JSON.stringify(data))
            } catch (_) {}
          }

          const resolvedProfile = data
            ? (dbErrorMessage ? { ...data, _profileDbError: dbErrorMessage } : data)
            : { role: 'student', email: currentSession.user.email, full_name: currentSession.user.user_metadata?.full_name || '', _profileDbError: dbErrorMessage || undefined }
          cachedSession = currentSession
          cachedProfile = resolvedProfile
          initialAuthChecked = true
          setCachedSession(currentSession)

          if (active) {
            setProfile(resolvedProfile)
            setSession(currentSession)
          }
        } else {
          cachedSession = null
          cachedProfile = null
          initialAuthChecked = true
          clearCachedSession()
          if (active) {
            setSession(null)
            setProfile(null)
          }
        }
      } catch (error) {
        console.error('Auth check failed:', error)
      } finally {
        initialAuthChecked = true
        if (active) setLoading(false)
      }
    }

    if (!initialAuthChecked || !cachedSession) {
      checkAuth()
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, currentSession) => {
      if (active) {
        if (event === 'SIGNED_OUT') {
          clearAuthCache()
          setSession(null)
          setProfile(null)
          setLoading(false)
        } else if (currentSession) {
          cachedSession = currentSession
          setCachedSession(currentSession)
          setSession(currentSession)
        }
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  if (loading) return <SplashLoading />
  if (!session) return <Navigate to="/login" replace />
  
  const role = profile?.role || 'student'
  
  const isSkipped = session?.user?.id && (
    localStorage.getItem(`axon_onboarding_skipped_${session.user.id}`) === 'true' ||
    localStorage.getItem('axon_onboarding_skipped') === 'true'
  )

  if (role === 'student' && !isSkipped && !profile?._profileDbError && (!profile?.university || !profile?.student_id)) {
    return <Navigate to="/onboarding" replace />
  }

  if (requireRole && role !== requireRole) return <Navigate to={role === 'manager' ? '/manager' : '/home'} replace />

  return (
    <div className="page-shell">
      {role === 'manager' ? (
        <Suspense fallback={null}>
          <ManagerSidebar user={session.user} profile={profile} />
        </Suspense>
      ) : (
        <Sidebar user={session.user} />
      )}
      <NotificationManager />
      <OfflineBanner />
      <Suspense fallback={null}>
        <CommandPalette user={session.user} role={role} onOpenFocusTimer={() => setFocusTimerOpen(true)} />
      </Suspense>
      {role === 'student' && focusTimerOpen && (
        <Suspense fallback={null}>
          <FocusTimerModal isOpen={focusTimerOpen} initialSubject={focusSubject} onClose={() => setFocusTimerOpen(false)} />
        </Suspense>
      )}
      {role === 'student' && (
        <Suspense fallback={null}>
          <NotificationCenter user={session.user} profile={profile} />
        </Suspense>
      )}
      {profile?._profileDbError && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl border border-amber-500/40 bg-amber-950/90 px-4 py-3 text-xs text-amber-100 shadow-lg backdrop-blur">
          <p className="font-semibold text-amber-300">Database Permission Warning</p>
          <p className="mt-1 opacity-90">{profile._profileDbError}</p>
        </div>
      )}
      <Suspense fallback={<div className="flex flex-1 min-h-[60vh] items-center justify-center"><LoadingSpinner size="lg" /></div>}>
        {children ?? <Outlet />}
      </Suspense>
    </div>
  )
}
