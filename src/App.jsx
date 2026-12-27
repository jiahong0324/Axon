import { Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { WifiOff } from 'lucide-react'
import { ThemeProvider } from './components/ThemeProvider'
import { ToastProvider } from './components/Toast'
import AuthEmailHandler from './components/AuthEmailHandler'
import { LanguageProvider } from './components/LanguageProvider'
import ErrorBoundary from './components/ErrorBoundary'
import LoadingSpinner from './components/LoadingSpinner'
import ProtectedRoute from './components/ProtectedRoute'
import { trackPageView } from './lib/telemetry'
import { routeLoaders } from './lib/routePrefetch'
import { lazyWithRetry } from './lib/chunkRecovery'

const AuthPage = lazyWithRetry(routeLoaders['/login'])
const OnboardingPage = lazyWithRetry(routeLoaders['/onboarding'])
const UpdatePasswordPage = lazyWithRetry(routeLoaders['/update-password'])
const TermsPage = lazyWithRetry(routeLoaders['/terms'])
const PrivacyPage = lazyWithRetry(routeLoaders['/privacy'])
const SharedTimetablePage = lazyWithRetry(routeLoaders['/share/timetable'])
const NotFoundPage = lazyWithRetry(routeLoaders['/not-found'])

const HomePage = lazyWithRetry(routeLoaders['/home'])
const TimetablePage = lazyWithRetry(routeLoaders['/timetable'])
const ExercisePage = lazyWithRetry(routeLoaders['/exercise'])
const AssignmentPage = lazyWithRetry(routeLoaders['/assignments'])
const ExamPage = lazyWithRetry(routeLoaders['/exams'])
const ExamResultsPage = lazyWithRetry(routeLoaders['/results'])
const AIHelperPage = lazyWithRetry(routeLoaders['/ai-helper'])
const RemindersPage = lazyWithRetry(routeLoaders['/reminders'])
const SettingsPage = lazyWithRetry(routeLoaders['/settings'])

const ManagerDashboard = lazyWithRetry(routeLoaders['/manager'])
const ManagerStudentsPage = lazyWithRetry(routeLoaders['/manager/students'])
const ManagerStudentDetail = lazyWithRetry(routeLoaders['/manager/students/:studentId'])
const ManagerAnnouncementsPage = lazyWithRetry(routeLoaders['/manager/announcements'])
const ManagerReportsPage = lazyWithRetry(routeLoaders['/manager/reports'])
const ManagerActivityPage = lazyWithRetry(routeLoaders['/manager/activity'])
const ManagerSettingsPage = lazyWithRetry(routeLoaders['/manager/settings'])
const ManagerFeedbackPage = lazyWithRetry(routeLoaders['/manager/feedback'])
const ManagerBlogPage = lazyWithRetry(routeLoaders['/manager/blog'])
const ManagerAIChatsPage = lazyWithRetry(routeLoaders['/manager/ai-chats'])
const ManagerMonitoringPage = lazyWithRetry(routeLoaders['/manager/monitoring'])

const LandingLayout = lazyWithRetry(routeLoaders['/'])
const LandingHome = lazyWithRetry(routeLoaders['/landing-home'])
const LandingBlog = lazyWithRetry(routeLoaders['/blog'])
const LandingArticle = lazyWithRetry(routeLoaders['/blog/:slug'])
const LandingFAQ = lazyWithRetry(routeLoaders['/faq'])
const LandingContact = lazyWithRetry(routeLoaders['/contact'])
const LandingHelo = lazyWithRetry(routeLoaders['/helo'])

const DEFERRED_SPLASH_PATHS = new Set(['/', '/home', '/timetable', '/exercise', '/health', '/manager'])

function SplashController() {
  const location = useLocation()
  useEffect(() => {
    if (!DEFERRED_SPLASH_PATHS.has(location.pathname)) {
      window.hidePrerenderSplash?.()
    }
  }, [location.pathname])
  return null
}

function TelemetryWatcher() {
  const location = useLocation()
  useEffect(() => {
    trackPageView(location.pathname)
  }, [location.pathname])
  return null
}

function isTextInputElement(el) {
  if (!el || el.nodeType !== 1) return false
  if (el.isContentEditable) return true
  const tag = el.tagName
  if (tag === 'TEXTAREA') return true
  if (tag === 'INPUT') {
    const type = (el.getAttribute('type') || 'text').toLowerCase()
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'hidden', 'image'].includes(type)
  }
  return false
}

function MobilePwaEnhancer() {
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  )

  useEffect(() => {
    const handleOnline = () => setIsOffline(false)
    const handleOffline = () => setIsOffline(true)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  useEffect(() => {
    let blurTimer = null

    const updateKeyboardState = () => {
      if (window.innerWidth >= 768) {
        document.body.classList.remove('keyboard-open')
        return
      }
      const activeIsInput = isTextInputElement(document.activeElement)
      const vv = window.visualViewport
      const viewportShrunk = Boolean(vv && window.innerHeight - vv.height > 150)
      if (activeIsInput || viewportShrunk) {
        document.body.classList.add('keyboard-open')
      } else {
        document.body.classList.remove('keyboard-open')
      }
    }

    const handleFocusIn = event => {
      if (blurTimer) {
        clearTimeout(blurTimer)
        blurTimer = null
      }
      if (window.innerWidth < 768 && isTextInputElement(event.target)) {
        document.body.classList.add('keyboard-open')
      }
    }

    const handleFocusOut = () => {
      if (blurTimer) clearTimeout(blurTimer)
      blurTimer = setTimeout(() => {
        blurTimer = null
        updateKeyboardState()
      }, 180)
    }

    window.addEventListener('focusin', handleFocusIn)
    window.addEventListener('focusout', handleFocusOut)
    window.visualViewport?.addEventListener('resize', updateKeyboardState)

    return () => {
      if (blurTimer) clearTimeout(blurTimer)
      window.removeEventListener('focusin', handleFocusIn)
      window.removeEventListener('focusout', handleFocusOut)
      window.visualViewport?.removeEventListener('resize', updateKeyboardState)
      document.body.classList.remove('keyboard-open')
    }
  }, [])

  if (!isOffline) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] z-[90] flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-500/40 bg-slate-950/95 px-4 py-2 text-xs font-semibold text-amber-300 shadow-xl backdrop-blur-md"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline mode — showing cached data</span>
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <ThemeProvider>
          <ToastProvider>
            <BrowserRouter>
              <SplashController />
              <TelemetryWatcher />
              <MobilePwaEnhancer />
              <AuthEmailHandler />
              <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><LoadingSpinner size="lg" /></div>}>
                <Routes>
                  <Route path="/login" element={<AuthPage mode="login" />} />
                  <Route path="/register" element={<AuthPage mode="register" />} />
                  <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
                  <Route path="/onboarding" element={<OnboardingPage />} />
                  <Route path="/update-password" element={<UpdatePasswordPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="/share/timetable" element={<SharedTimetablePage />} />

                  <Route path="/" element={<LandingLayout />}>
                    <Route index element={<LandingHome />} />
                    <Route path="blog" element={<LandingBlog />} />
                    <Route path="blog/:slug" element={<LandingArticle />} />
                    <Route path="faq" element={<LandingFAQ />} />
                    <Route path="contact" element={<LandingContact />} />
                    <Route path="helo" element={<LandingHelo />} />
                  </Route>

                  <Route element={<ProtectedRoute requireRole="student" />}>
                    <Route path="/home" element={<HomePage />} />
                    <Route path="/timetable" element={<TimetablePage />} />
                    <Route path="/health" element={<ExercisePage />} />
                    <Route path="/exercise" element={<ExercisePage />} />
                    <Route path="/assignments" element={<AssignmentPage />} />
                    <Route path="/exams" element={<ExamPage />} />
                    <Route path="/results" element={<ExamResultsPage />} />
                    <Route path="/exam-results" element={<ExamResultsPage />} />
                    <Route path="/ai-helper" element={<AIHelperPage />} />
                    <Route path="/reminders" element={<RemindersPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                  </Route>

                  <Route element={<ProtectedRoute requireRole="manager" />}>
                    <Route path="/manager" element={<ManagerDashboard />} />
                    <Route path="/manager/students" element={<ManagerStudentsPage />} />
                    <Route path="/manager/students/:studentId" element={<ManagerStudentDetail />} />
                    <Route path="/manager/announcements" element={<ManagerAnnouncementsPage />} />
                    <Route path="/manager/reports" element={<ManagerReportsPage />} />
                    <Route path="/manager/activity" element={<ManagerActivityPage />} />
                    <Route path="/manager/feedback" element={<ManagerFeedbackPage />} />
                    <Route path="/manager/blog" element={<ManagerBlogPage />} />
                    <Route path="/manager/ai-helper" element={<AIHelperPage role="manager" />} />
                    <Route path="/manager/ai-chats" element={<ManagerAIChatsPage />} />
                    <Route path="/manager/monitoring" element={<ManagerMonitoringPage />} />
                    <Route path="/manager/settings" element={<ManagerSettingsPage />} />
                  </Route>

                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </ToastProvider>
        </ThemeProvider>
      </LanguageProvider>
    </ErrorBoundary>
  )
}
