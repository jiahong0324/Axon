export const routeLoaders = {
  '/login': () => import('../pages/AuthPage'),
  '/register': () => import('../pages/AuthPage'),
  '/forgot-password': () => import('../pages/AuthPage'),
  '/onboarding': () => import('../pages/OnboardingPage'),
  '/update-password': () => import('../pages/UpdatePasswordPage'),
  '/terms': () => import('../pages/TermsPage'),
  '/privacy': () => import('../pages/PrivacyPage'),
  '/share/timetable': () => import('../pages/SharedTimetablePage'),
  '/not-found': () => import('../pages/NotFoundPage'),

  '/': () => import('../pages/landing/LandingLayout'),
  '/landing-home': () => import('../pages/landing/LandingHome'),
  '/blog': () => import('../pages/landing/LandingBlog'),
  '/blog/:slug': () => import('../pages/landing/LandingArticle'),
  '/faq': () => import('../pages/landing/LandingFAQ'),
  '/contact': () => import('../pages/landing/LandingContact'),
  '/helo': () => import('../pages/landing/LandingHelo'),

  '/home': () => import('../pages/HomePage'),
  '/timetable': () => import('../pages/TimetablePage'),
  '/health': () => import('../pages/ExercisePage'),
  '/exercise': () => import('../pages/ExercisePage'),
  '/assignments': () => import('../pages/AssignmentPage'),
  '/exams': () => import('../pages/ExamPage'),
  '/results': () => import('../pages/ExamResultsPage'),
  '/exam-results': () => import('../pages/ExamResultsPage'),
  '/ai-helper': () => import('../pages/AIHelperPage'),
  '/reminders': () => import('../pages/RemindersPage'),
  '/settings': () => import('../pages/SettingsPage'),

  '/manager': () => import('../pages/manager/ManagerDashboard'),
  '/manager/students': () => import('../pages/manager/ManagerStudentsPage'),
  '/manager/students/:studentId': () => import('../pages/manager/ManagerStudentDetail'),
  '/manager/announcements': () => import('../pages/manager/ManagerAnnouncementsPage'),
  '/manager/reports': () => import('../pages/manager/ManagerReportsPage'),
  '/manager/activity': () => import('../pages/manager/ManagerActivityPage'),
  '/manager/feedback': () => import('../pages/manager/ManagerFeedbackPage'),
  '/manager/blog': () => import('../pages/manager/ManagerBlogPage'),
  '/manager/ai-helper': () => import('../pages/AIHelperPage'),
  '/manager/ai-chats': () => import('../pages/manager/ManagerAIChatsPage'),
  '/manager/monitoring': () => import('../pages/manager/ManagerMonitoringPage'),
  '/manager/settings': () => import('../pages/manager/ManagerSettingsPage'),
}

const prefetchedPaths = new Set()
const rolePrefetched = new Set()

export function prefetchRoute(path) {
  if (!path || prefetchedPaths.has(path)) return
  const loader = routeLoaders[path]
  if (!loader) return
  prefetchedPaths.add(path)
  loader().catch(() => {
    prefetchedPaths.delete(path)
  })
}

const STUDENT_PRIORITY_ROUTES = [
  '/home',
  '/timetable',
  '/assignments',
  '/exams',
  '/health',
  '/ai-helper',
  '/results',
  '/reminders',
  '/settings',
]

const MANAGER_PRIORITY_ROUTES = [
  '/manager',
  '/manager/students',
  '/manager/announcements',
  '/manager/monitoring',
  '/manager/feedback',
  '/manager/activity',
]

export function prefetchRoleRoutes(role) {
  if (typeof window === 'undefined' || !role || rolePrefetched.has(role)) return
  // Respect Save-Data / slow cellular connections
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection
  if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
    return
  }

  rolePrefetched.add(role)
  const paths = role === 'manager' ? MANAGER_PRIORITY_ROUTES : STUDENT_PRIORITY_ROUTES

  const schedule = (fn, delay) => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(fn, { timeout: delay })
    } else {
      window.setTimeout(fn, delay)
    }
  }

  // Rapidly warm up sibling chunks during idle time right after auth so tab switching stays instant
  let index = 0
  const runNext = () => {
    if (index >= paths.length) return
    prefetchRoute(paths[index++])
    if (index < paths.length) {
      schedule(runNext, 200)
    }
  }

  window.setTimeout(() => schedule(runNext, 400), 300)
}
