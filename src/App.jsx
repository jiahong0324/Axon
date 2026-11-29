import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import { ThemeProvider } from './components/ThemeProvider'
import { ToastProvider } from './components/Toast'
import AuthEmailHandler from './components/AuthEmailHandler'
import { LanguageProvider } from './components/LanguageProvider'
import ErrorBoundary from './components/ErrorBoundary'
import { trackPageView } from './lib/telemetry'

function RouteProgressFallback() {
  return (
    <div className="min-h-screen w-full bg-[#0A0F1E]">
      <div className="fixed top-0 left-0 right-0 z-50 h-0.5 overflow-hidden bg-white/5">
        <div className="h-full w-1/3 animate-pulse rounded-full bg-gradient-to-r from-theme-500 via-purple-500 to-cyan-400" />
      </div>
    </div>
  )
}

const LoginPage = lazy(() => import('./pages/LoginPage'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const HomePage = lazy(() => import('./pages/HomePage'))
const TimetablePage = lazy(() => import('./pages/TimetablePage'))
const ExercisePage = lazy(() => import('./pages/ExercisePage'))
const AssignmentPage = lazy(() => import('./pages/AssignmentPage'))
const ExamPage = lazy(() => import('./pages/ExamPage'))
const ExamResultsPage = lazy(() => import('./pages/ExamResultsPage'))
const AIHelperPage = lazy(() => import('./pages/AIHelperPage'))
const RemindersPage = lazy(() => import('./pages/RemindersPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const TermsPage = lazy(() => import('./pages/TermsPage'))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'))
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'))
const UpdatePasswordPage = lazy(() => import('./pages/UpdatePasswordPage'))
const AuthPage = lazy(() => import('./pages/AuthPage'))

const ManagerDashboard = lazy(() => import('./pages/manager/ManagerDashboard'))
const ManagerStudentsPage = lazy(() => import('./pages/manager/ManagerStudentsPage'))
const ManagerStudentDetail = lazy(() => import('./pages/manager/ManagerStudentDetail'))
const ManagerAnnouncementsPage = lazy(() => import('./pages/manager/ManagerAnnouncementsPage'))
const ManagerReportsPage = lazy(() => import('./pages/manager/ManagerReportsPage'))
const ManagerActivityPage = lazy(() => import('./pages/manager/ManagerActivityPage'))
const ManagerSettingsPage = lazy(() => import('./pages/manager/ManagerSettingsPage'))
const ManagerFeedbackPage = lazy(() => import('./pages/manager/ManagerFeedbackPage'))
const ManagerBlogPage = lazy(() => import('./pages/manager/ManagerBlogPage'))
const ManagerAIChatsPage = lazy(() => import('./pages/manager/ManagerAIChatsPage'))
const ManagerMonitoringPage = lazy(() => import('./pages/manager/ManagerMonitoringPage'))

const LandingLayout = lazy(() => import('./pages/landing/LandingLayout'))
const LandingHome = lazy(() => import('./pages/landing/LandingHome'))
const LandingBlog = lazy(() => import('./pages/landing/LandingBlog'))
const LandingArticle = lazy(() => import('./pages/landing/LandingArticle'))
const LandingFAQ = lazy(() => import('./pages/landing/LandingFAQ'))
const LandingContact = lazy(() => import('./pages/landing/LandingContact'))
const LandingHelo = lazy(() => import('./pages/landing/LandingHelo'))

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
              <Suspense fallback={<RouteProgressFallback />}>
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
              <Route path="/home" element={<ProtectedRoute requireRole="student"><HomePage /></ProtectedRoute>} />
              <Route path="/timetable" element={<ProtectedRoute requireRole="student"><TimetablePage /></ProtectedRoute>} />
              <Route path="/health" element={<ProtectedRoute requireRole="student"><ExercisePage /></ProtectedRoute>} />
              <Route path="/exercise" element={<ProtectedRoute requireRole="student"><ExercisePage /></ProtectedRoute>} />
              <Route path="/assignments" element={<ProtectedRoute requireRole="student"><AssignmentPage /></ProtectedRoute>} />
              <Route path="/exams" element={<ProtectedRoute requireRole="student"><ExamPage /></ProtectedRoute>} />
              <Route path="/results" element={<ProtectedRoute requireRole="student"><ExamResultsPage /></ProtectedRoute>} />
              <Route path="/exam-results" element={<ProtectedRoute requireRole="student"><ExamResultsPage /></ProtectedRoute>} />
              <Route path="/ai-helper" element={<ProtectedRoute requireRole="student"><AIHelperPage /></ProtectedRoute>} />
              <Route path="/reminders" element={<ProtectedRoute requireRole="student"><RemindersPage /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute requireRole="student"><SettingsPage /></ProtectedRoute>} />
              <Route path="/manager" element={<ProtectedRoute requireRole="manager"><ManagerDashboard /></ProtectedRoute>} />
              <Route path="/manager/students" element={<ProtectedRoute requireRole="manager"><ManagerStudentsPage /></ProtectedRoute>} />
              <Route path="/manager/students/:studentId" element={<ProtectedRoute requireRole="manager"><ManagerStudentDetail /></ProtectedRoute>} />
              <Route path="/manager/announcements" element={<ProtectedRoute requireRole="manager"><ManagerAnnouncementsPage /></ProtectedRoute>} />
              <Route path="/manager/reports" element={<ProtectedRoute requireRole="manager"><ManagerReportsPage /></ProtectedRoute>} />
              <Route path="/manager/activity" element={<ProtectedRoute requireRole="manager"><ManagerActivityPage /></ProtectedRoute>} />
              <Route path="/manager/feedback" element={<ProtectedRoute requireRole="manager"><ManagerFeedbackPage /></ProtectedRoute>} />
              <Route path="/manager/blog" element={<ProtectedRoute requireRole="manager"><ManagerBlogPage /></ProtectedRoute>} />
              <Route path="/manager/ai-helper" element={<ProtectedRoute requireRole="manager"><AIHelperPage role="manager" /></ProtectedRoute>} />
              <Route path="/manager/ai-chats" element={<ProtectedRoute requireRole="manager"><ManagerAIChatsPage /></ProtectedRoute>} />
              <Route path="/manager/monitoring" element={<ProtectedRoute requireRole="manager"><ManagerMonitoringPage /></ProtectedRoute>} />
              <Route path="/manager/settings" element={<ProtectedRoute requireRole="manager"><ManagerSettingsPage /></ProtectedRoute>} />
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
