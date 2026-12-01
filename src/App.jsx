import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ThemeProvider } from './components/ThemeProvider'
import { ToastProvider } from './components/Toast'
import AuthEmailHandler from './components/AuthEmailHandler'
import { LanguageProvider } from './components/LanguageProvider'
import ErrorBoundary from './components/ErrorBoundary'
import { trackPageView } from './lib/telemetry'
import { routeLoaders } from './lib/routePrefetch'

const ProtectedRoute = lazy(() => import('./components/ProtectedRoute'))

const LoginPage = lazy(routeLoaders['/login'])
const RegisterPage = lazy(routeLoaders['/register'])
const HomePage = lazy(routeLoaders['/home'])
const TimetablePage = lazy(routeLoaders['/timetable'])
const ExercisePage = lazy(routeLoaders['/health'])
const AssignmentPage = lazy(routeLoaders['/assignments'])
const ExamPage = lazy(routeLoaders['/exams'])
const ExamResultsPage = lazy(routeLoaders['/results'])
const AIHelperPage = lazy(routeLoaders['/ai-helper'])
const RemindersPage = lazy(routeLoaders['/reminders'])
const SettingsPage = lazy(routeLoaders['/settings'])
const TermsPage = lazy(routeLoaders['/terms'])
const PrivacyPage = lazy(routeLoaders['/privacy'])
const OnboardingPage = lazy(routeLoaders['/onboarding'])
const UpdatePasswordPage = lazy(routeLoaders['/update-password'])
const AuthPage = lazy(routeLoaders['/forgot-password'])

const ManagerDashboard = lazy(routeLoaders['/manager'])
const ManagerStudentsPage = lazy(routeLoaders['/manager/students'])
const ManagerStudentDetail = lazy(routeLoaders['/manager/students/:studentId'])
const ManagerAnnouncementsPage = lazy(routeLoaders['/manager/announcements'])
const ManagerReportsPage = lazy(routeLoaders['/manager/reports'])
const ManagerActivityPage = lazy(routeLoaders['/manager/activity'])
const ManagerSettingsPage = lazy(routeLoaders['/manager/settings'])
const ManagerFeedbackPage = lazy(routeLoaders['/manager/feedback'])
const ManagerBlogPage = lazy(routeLoaders['/manager/blog'])
const ManagerAIChatsPage = lazy(routeLoaders['/manager/ai-chats'])
const ManagerMonitoringPage = lazy(routeLoaders['/manager/monitoring'])

const LandingLayout = lazy(routeLoaders['/'])
const LandingHome = lazy(routeLoaders['/landing-home'])
const LandingBlog = lazy(routeLoaders['/blog'])
const LandingArticle = lazy(routeLoaders['/blog/:slug'])
const LandingFAQ = lazy(routeLoaders['/faq'])
const LandingContact = lazy(routeLoaders['/contact'])
const LandingHelo = lazy(routeLoaders['/helo'])

function SplashController() {
  const location = useLocation()
  useEffect(() => {
    const publicPaths = ['/login', '/register', '/onboarding', '/update-password', '/terms', '/privacy', '/forgot-password']
    if (publicPaths.includes(location.pathname) || location.pathname.startsWith('/blog') || location.pathname.startsWith('/faq') || location.pathname.startsWith('/contact') || location.pathname.startsWith('/helo')) {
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
              <Suspense fallback={null}>
                <Routes>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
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

                  <Route path="*" element={<Navigate to="/home" />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </ToastProvider>
        </ThemeProvider>
      </LanguageProvider>
    </ErrorBoundary>
  )
}
