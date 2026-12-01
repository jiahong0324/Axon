import { Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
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

import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import HomePage from './pages/HomePage'
import TimetablePage from './pages/TimetablePage'
import ExercisePage from './pages/ExercisePage'
import AssignmentPage from './pages/AssignmentPage'
import ExamPage from './pages/ExamPage'
import ExamResultsPage from './pages/ExamResultsPage'
import AIHelperPage from './pages/AIHelperPage'
import RemindersPage from './pages/RemindersPage'
import SettingsPage from './pages/SettingsPage'
import TermsPage from './pages/TermsPage'
import PrivacyPage from './pages/PrivacyPage'
import OnboardingPage from './pages/OnboardingPage'
import UpdatePasswordPage from './pages/UpdatePasswordPage'
import AuthPage from './pages/AuthPage'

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
              <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><LoadingSpinner size="lg" /></div>}>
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
