import { Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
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

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <ThemeProvider>
          <ToastProvider>
            <BrowserRouter>
              <SplashController />
              <TelemetryWatcher />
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
