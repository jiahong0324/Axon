import {
  ArrowUp,
  BookOpen,
  Bot,
  CalendarClock,
  Clock,
  FileText,
  HelpCircle,
  ListChecks,
  Sparkles,
  Table,
  Trash2,
  ImagePlus,
  X,
  Activity,
  Users,
  Mic,
  Square,
  Loader2,
  Bell,
  GraduationCap,
  CalendarPlus,
  ListTodo,
  Dumbbell,
  Utensils,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  Check,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen
} from 'lucide-react'
import { format } from 'date-fns'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { buildUserContext } from '../lib/buildUserContext'
import { readCache } from '../lib/cache'
import { daysFromToday, formatTime } from '../lib/utils'
import {
  askGroqStream,
  analyzeImageWithGroq,
  transcribeAudioWithGroq,
  generateChatTitleWithGroq
} from '../lib/groq'
import {
  deriveFallbackTitle,
  groupSessionsByDate,
  isGenericSessionTitle
} from '../lib/chatSessionTitle'
import {
  parseAndExecuteActions,
  executeAccountAction,
  undoAccountAction,
  stripActionTags,
  stripStreamingActionTags
} from '../lib/accountActions'
import { markdownToHtml } from '../lib/markdown'
import { useLanguage } from '../components/LanguageProvider'
import { useToast } from '../components/Toast'
import { useConfirmDialog } from '../components/ConfirmModal'
import { supabase } from '../lib/supabase'
import SEO from '../components/SEO'

const studentActions = [
  {
    icon: CalendarPlus,
    id: 'addTimetable',
    labelKey: 'ai.addTimetable',
    mobileLabelKey: 'ai.mobileAddTimetable',
    promptKey: 'ai.promptAddTimetable'
  },
  {
    icon: Table,
    id: 'showTable',
    labelKey: 'ai.table',
    mobileLabelKey: 'ai.mobileTable',
    promptKey: 'ai.promptTable'
  },
  {
    icon: CalendarClock,
    id: 'recordExam',
    labelKey: 'ai.recordExam',
    mobileLabelKey: 'ai.mobileRecordExam',
    promptKey: 'ai.promptRecordExam'
  },
  {
    icon: ListTodo,
    id: 'addAssignment',
    labelKey: 'ai.addAssignment',
    mobileLabelKey: 'ai.mobileAddAssignment',
    promptKey: 'ai.promptAddAssignment'
  },
  {
    icon: Sparkles,
    id: 'studyPlan',
    labelKey: 'ai.plan',
    mobileLabelKey: 'ai.mobilePlan',
    promptKey: 'ai.promptPlan'
  },
  {
    icon: Dumbbell,
    id: 'logWorkout',
    labelKey: 'ai.logWorkout',
    mobileLabelKey: 'ai.mobileLogWorkout',
    promptKey: 'ai.promptLogWorkout'
  },
  {
    icon: Utensils,
    id: 'logDiet',
    labelKey: 'ai.logDiet',
    mobileLabelKey: 'ai.mobileLogDiet',
    promptKey: 'ai.promptLogDiet'
  },
  {
    icon: Bell,
    id: 'reminder',
    labelKey: 'ai.reminder',
    mobileLabelKey: 'ai.mobileReminder',
    promptKey: 'ai.promptReminder'
  },
  {
    icon: HelpCircle,
    id: 'quiz',
    labelKey: 'ai.quiz',
    mobileLabelKey: 'ai.mobileQuiz',
    promptKey: 'ai.promptQuiz'
  },
  {
    icon: GraduationCap,
    id: 'examGrade',
    labelKey: 'ai.examGrade',
    mobileLabelKey: 'ai.mobileExamGrade',
    promptKey: 'ai.promptExamGrade'
  }
]

const managerActions = [
  { icon: FileText, mobile: 'Summarize', desktop: 'Summarize feedback', prompt: 'Summarize the recent student feedback tickets' },
  { icon: Sparkles, mobile: 'Draft', desktop: 'Draft announcement', prompt: 'Draft a new announcement for students' },
  { icon: Activity, mobile: 'Check-ins', desktop: 'Check-in activity', prompt: 'Show me the recent student check-in and workout activity across all students' },
  { icon: Users, mobile: 'Students', desktop: 'Student overview', prompt: 'Give me an overview of all active students and their assignments/exams' },
  { icon: ListChecks, mobile: 'Review', desktop: 'System activity', prompt: 'Review recent system activity logs across all students' }
]

function makeMsgId() {
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

function getWelcomeMessage(isManager, language) {
  if (isManager) {
    return {
      id: 'welcome-manager',
      role: 'assistant',
      content: language === 'zh'
        ? `欢迎来到 Axon 管理端 AI 控制中心！

我已安全接入平台数据库。你可以随时向我查询学生档案、打卡记录、反馈工单、公告、考试或整体学情报告！`
        : `Welcome to the Manager AI Control Center!

I have secure access to your university database. Ask me about student profiles, check-in activity, feedback tickets, announcements, exams, or performance reports!`,
      timestamp: new Date()
    }
  }
  return {
    id: 'welcome-student',
    role: 'assistant',
    content: language === 'zh'
      ? `Selamat datang！我是 Axon，你的 AI 学习助手。

随时向我提问，或让我帮你管理账号——记录考试、添加作业、安排课表、运动打卡 (+XP) 或讲解知识点！

Note: 我已安全接入你的学习数据（课表、考试、作业与 CGPA），为你提供个性化帮助！`
      : `Selamat datang! I am Axon, your AI Study Helper.

Ask me anything or let me manage your account — record exams, add assignments, schedule classes, log workouts (+XP), or explain concepts!

Note: I have secure access to your database (timetable, exams, assignments & CGPA) to give you personalized help!`,
    timestamp: new Date()
  }
}

function isWelcomeMessage(content = '') {
  return (
    content.includes('Selamat datang!') ||
    content.includes('Selamat datang！') ||
    content.includes('secure access to your database') ||
    content.includes('secure access to your university database') ||
    content.includes('Welcome to the Manager AI Control Center') ||
    content.includes('欢迎来到 Axon 管理端 AI 控制中心')
  )
}

function formatAIErrorNotice(err, language, t) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return language === 'zh'
      ? '当前似乎处于离线状态，无法连接 AI 服务。请检查网络连接后再试。'
      : 'You appear to be offline. Please check your internet connection and try again.'
  }
  const status = err?.status
  if (status === 401 || status === 403) {
    return language === 'zh'
      ? '登录会话已过期或未授权，请刷新页面或重新登录后再试。'
      : 'Your session appears to have expired or is unauthorized. Please refresh or sign in again.'
  }
  if (status === 413) {
    return language === 'zh'
      ? '发送的图片或内容体积过大，请换一张较小的图片或精简内容后再试。'
      : 'The image or message payload is too large. Please try a smaller image or shorter message.'
  }
  if (status === 429) {
    return language === 'zh'
      ? '请求过于频繁，已触发速率限制。请稍等 1 分钟后再试。'
      : 'Too many AI requests in a short time. Please wait a minute and try again.'
  }
  if (status === 404) {
    return language === 'zh'
      ? '无法连接到 AI 接口（404）。如果正在本地调试，请确认已启动后端 API 服务（如 `vercel dev`）。'
      : 'AI API endpoint could not be reached (404). If running locally, make sure the API server (e.g. `vercel dev`) is running.'
  }
  if (status === 400 && err?.message) {
    return language === 'zh'
      ? `请求参数异常：${err.message}`
      : `Could not process request: ${err.message}`
  }
  return t('ai.memoryLimitReached') || (
    language === 'zh'
      ? 'AI 服务暂时繁忙或不可用，请稍后重试；也可以点击右上角的清空图标开启全新上下文。'
      : 'AI service is temporarily busy or unavailable. Please try again shortly, or clear the chat to start fresh.'
  )
}

function safelyPersistChat(key, chatMessages) {
  try {
    localStorage.setItem(key, JSON.stringify(chatMessages))
  } catch (err) {
    console.warn('LocalStorage quota limit reached, pruning images from older messages:', err)
    try {
      const pruned = chatMessages.map((m, idx) => {
        if (idx < chatMessages.length - 2 && m.image) {
          return { ...m, image: undefined, storageImage: undefined }
        }
        return m
      })
      localStorage.setItem(key, JSON.stringify(pruned))
    } catch (e2) {
      try {
        const textOnly = chatMessages.map(m => ({ ...m, image: undefined, storageImage: undefined }))
        localStorage.setItem(key, JSON.stringify(textOnly))
      } catch (_) {}
    }
  }
}

function createSessionObject(welcomeMsg, { id, title, subject, messages } = {}) {
  const now = new Date().toISOString()
  return {
    id: id || `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: title || (subject ? `${subject}` : 'General Chat'),
    subject: subject || '',
    createdAt: now,
    updatedAt: now,
    messages: Array.isArray(messages) && messages.length > 0 ? messages : [welcomeMsg]
  }
}

function normalizeMessagesList(list, welcomeMsg) {
  if (!Array.isArray(list) || list.length === 0) return [welcomeMsg]
  return list.map((m, idx) => ({
    ...m,
    id: m.id || (isWelcomeMessage(m.content) ? welcomeMsg.id : `restored_${idx}_${(m.content || '').length}`),
    content: isWelcomeMessage(m.content) ? welcomeMsg.content : m.content
  }))
}

function loadInitialSessions(sessionsKey, legacyChatKey, welcomeMsg) {
  try {
    const raw = JSON.parse(localStorage.getItem(sessionsKey) || 'null')
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map(s => ({
        ...s,
        messages: normalizeMessagesList(s.messages, welcomeMsg)
      }))
    }
  } catch (e) {
    console.warn('Failed to parse AI sessions:', e)
  }

  let legacyMessages = [welcomeMsg]
  try {
    const saved = JSON.parse(localStorage.getItem(legacyChatKey) || '[]')
    if (Array.isArray(saved) && saved.length > 0) {
      legacyMessages = normalizeMessagesList(saved, welcomeMsg)
    }
  } catch (_) {}

  return [createSessionObject(welcomeMsg, { id: 'default', title: 'General Chat', messages: legacyMessages })]
}

function safelyPersistSessions(sessionsKey, sessions) {
  try {
    localStorage.setItem(sessionsKey, JSON.stringify(sessions))
  } catch (_) {
    try {
      const pruned = sessions.map((s, sIdx) => ({
        ...s,
        messages: (s.messages || []).map((m, idx, arr) =>
          (sIdx === 0 && idx >= arr.length - 2) ? m : { ...m, image: undefined, storageImage: undefined }
        )
      }))
      localStorage.setItem(sessionsKey, JSON.stringify(pruned))
    } catch (_) {
      try {
        const textOnly = sessions.map(s => ({
          ...s,
          messages: (s.messages || []).map(m => ({ ...m, image: undefined, storageImage: undefined }))
        }))
        localStorage.setItem(sessionsKey, JSON.stringify(textOnly))
      } catch (_) {}
    }
  }
}

function mergeCloudMessagesWithLocal(cloudFormatted, localMessages, welcomeMsg) {
  const localBySig = new Map()
  ;(localMessages || []).forEach(m => {
    if (!m?.role || !m?.content) return
    const key = `${m.role}|${m.content.trim()}`
    if (!localBySig.has(key)) localBySig.set(key, [])
    localBySig.get(key).push(m)
  })

  const merged = cloudFormatted.map((cm, idx) => {
    const key = `${cm.role}|${(cm.content || '').trim()}`
    const localQueue = localBySig.get(key)
    const matched = localQueue && localQueue.length > 0 ? localQueue.shift() : null
    return {
      ...cm,
      id: matched?.id || cm.id || `cloud_${idx}`,
      ...(matched?.actionMeta ? { actionMeta: matched.actionMeta } : {})
    }
  })

  const hasWelcome = merged.length > 0 && isWelcomeMessage(merged[0].content)
  return hasWelcome ? merged : [welcomeMsg, ...merged]
}

export default function AIHelperPage({ role = 'student' }) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isManager = role === 'manager'
  const { t, language } = useLanguage()
  const { showToast } = useToast()
  const { confirm, ConfirmDialog } = useConfirmDialog()

  const welcomeMessage = useMemo(() => getWelcomeMessage(isManager, language), [isManager, language])
  const quickActions = isManager ? managerActions : studentActions

  const legacyChatKey = isManager ? 'aiManagerChat' : 'aiChat'
  const sessionsKey = isManager ? 'axon_ai_manager_sessions_v1' : 'axon_ai_sessions_v1'

  const [sessions, setSessions] = useState(() => loadInitialSessions(sessionsKey, legacyChatKey, welcomeMessage))
  const [activeSessionId, setActiveSessionId] = useState(() => null)
  const [sessionsDrawerOpen, setSessionsDrawerOpen] = useState(false)
  const [desktopRightPanelOpen, setDesktopRightPanelOpen] = useState(true)
  const [rightPanelTab, setRightPanelTab] = useState('overview')
  const [studySnapshot, setStudySnapshot] = useState({ classes: [], assignments: [], exams: [] })
  const [busyActionKeys, setBusyActionKeys] = useState(() => new Set())
  const [titlingSessionIds, setTitlingSessionIds] = useState(() => new Set())
  const [sessionMenu, setSessionMenu] = useState(null)
  const [renamingSessionId, setRenamingSessionId] = useState(null)
  const [renameDraft, setRenameDraft] = useState('')

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0]
  const resolvedActiveSessionId = activeSession?.id || 'default'
  const messages = activeSession?.messages || [welcomeMessage]

  const sessionsRef = useRef(sessions)
  const activeSessionIdRef = useRef(resolvedActiveSessionId)
  const welcomeMessageRef = useRef(welcomeMessage)

  useEffect(() => {
    sessionsRef.current = sessions
  }, [sessions])

  useEffect(() => {
    activeSessionIdRef.current = resolvedActiveSessionId
  }, [resolvedActiveSessionId])

  useEffect(() => {
    welcomeMessageRef.current = welcomeMessage
    // Keep welcome bubbles synchronized when language changes
    setSessions(prev => prev.map(sess => ({
      ...sess,
      messages: (sess.messages || []).map(m =>
        isWelcomeMessage(m.content) ? { ...m, content: welcomeMessage.content } : m
      )
    })))
  }, [welcomeMessage])

  const updateSessionMessages = (sessionId, updater) => {
    setSessions(prev => prev.map(sess => {
      if (sess.id !== sessionId) return sess
      const currentMsgs = sess.messages || [welcomeMessageRef.current]
      const nextMsgs = typeof updater === 'function' ? updater(currentMsgs) : updater
      return {
        ...sess,
        updatedAt: new Date().toISOString(),
        messages: nextMsgs
      }
    }))
  }

  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [streamingSessionId, setStreamingSessionId] = useState(null)
  const [streamingContent, setStreamingContent] = useState('')
  const [focused, setFocused] = useState(false)
  const [selectedImage, setSelectedImage] = useState(null)
  const [isRecording, setIsRecording] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [isDragging, setIsDragging] = useState(false)

  const textareaRef = useRef(null)
  const fileInputRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const audioChunksRef = useRef([])
  const blurTimeoutRef = useRef(null)
  const loadingRef = useRef(false)
  const streamingSessionIdRef = useRef(null)
  const streamingContentRef = useRef('')
  const abortControllerRef = useRef(null)
  const lastCloudWriteRef = useRef(0)
  const messageListRef = useRef(null)
  const sessionMenuRef = useRef(null)
  const renameInputRef = useRef(null)
  const isMountedRef = useRef(true)

  useEffect(() => {
    loadingRef.current = loading
  }, [loading])

  useEffect(() => {
    streamingSessionIdRef.current = streamingSessionId
  }, [streamingSessionId])

  useEffect(() => {
    streamingContentRef.current = streamingContent
  }, [streamingContent])

  // Cleanup active streams, audio tracks, and timers on unmount
  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current)
      abortControllerRef.current?.abort()
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.onstop = null
          mediaRecorderRef.current.stop()
        }
      } catch (_) {}
      mediaStreamRef.current?.getTracks().forEach(track => track.stop())
    }
  }, [])

  // Close floating session menu on outside click, Escape, or viewport resize
  useEffect(() => {
    if (!sessionMenu) return
    function handlePointerDown(e) {
      if (sessionMenuRef.current && !sessionMenuRef.current.contains(e.target)) {
        setSessionMenu(null)
      }
    }
    function handleKey(e) {
      if (e.key === 'Escape') setSessionMenu(null)
    }
    function handleResize() {
      setSessionMenu(null)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKey)
    window.addEventListener('resize', handleResize)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('resize', handleResize)
    }
  }, [sessionMenu])

  // Load live student study context for the right companion panel
  useEffect(() => {
    if (isManager) return
    let active = true

    async function loadStudySnapshot() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!active || !user) return

        const cached = readCache(`axon_home_dashboard_${user.id}`, 24 * 60 * 60 * 1000)
        if (cached && active) {
          setStudySnapshot({
            classes: cached.classes || [],
            assignments: cached.assignments || [],
            exams: cached.exams || []
          })
        }

        const today = format(new Date(), 'yyyy-MM-dd')
        const [classesRes, assignmentsRes, examsRes] = await Promise.all([
          supabase.from('classes').select('id, subject, day, start_time, end_time, venue, class_type, is_replacement, date').eq('user_id', user.id),
          supabase.from('assignments').select('id, title, subject, deadline, status').eq('user_id', user.id).neq('status', 'Done').order('deadline'),
          supabase.from('exams').select('id, subject, exam_date, start_time, exam_type').eq('user_id', user.id).gte('exam_date', today).order('exam_date')
        ])
        if (!active) return
        setStudySnapshot(prev => ({
          classes: classesRes.error ? prev.classes : (classesRes.data || []),
          assignments: assignmentsRes.error ? prev.assignments : (assignmentsRes.data || []),
          exams: examsRes.error ? prev.exams : (examsRes.data || [])
        }))
      } catch (_) {}
    }

    loadStudySnapshot()
    const onDataChange = () => loadStudySnapshot()
    window.addEventListener('axon_classes_updated', onDataChange)
    window.addEventListener('axon_assignments_updated', onDataChange)
    window.addEventListener('axon_exams_updated', onDataChange)
    return () => {
      active = false
      window.removeEventListener('axon_classes_updated', onDataChange)
      window.removeEventListener('axon_assignments_updated', onDataChange)
      window.removeEventListener('axon_exams_updated', onDataChange)
    }
  }, [isManager])

  // Auto-focus and select inline rename input
  useEffect(() => {
    if (!renamingSessionId) return
    requestAnimationFrame(() => {
      renameInputRef.current?.focus()
      renameInputRef.current?.select()
    })
  }, [renamingSessionId])

  // Auto-resize textarea without clipping placeholder
  useEffect(() => {
    const ta = textareaRef.current
    if (!ta) return
    ta.style.height = 'auto'
    const minH = 40
    const maxH = 128
    const nextH = Math.max(minH, Math.min(ta.scrollHeight, maxH))
    ta.style.height = `${nextH}px`
    ta.style.overflowY = ta.scrollHeight > maxH ? 'auto' : 'hidden'
  }, [input])

  // Reset scroll to latest messages when switching sessions
  useEffect(() => {
    if (messageListRef.current) {
      messageListRef.current.scrollTop = 0
    }
  }, [resolvedActiveSessionId])

  // Cloud sync for default session with user-filtered Realtime
  useEffect(() => {
    let active = true
    let realtimeChannel = null

    async function initCloudSync() {
      await syncAIChatWithSupabase()
      if (!active) return
      const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: {} }))
      if (!active || !user) return

      realtimeChannel = supabase
        .channel(`ai-chat-auto-sync-${user.id}-${isManager ? 'mgr' : 'stu'}`)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'student_ai_chats',
          filter: `user_id=eq.${user.id}`
        }, () => {
          if (!loadingRef.current && Date.now() - lastCloudWriteRef.current > 2000) {
            syncAIChatWithSupabase()
          }
        })
        .subscribe()
    }

    initCloudSync()

    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && !loadingRef.current) {
        syncAIChatWithSupabase()
      }
    })

    function handleAutoRefresh() {
      if (
        document.visibilityState === 'visible' &&
        !loadingRef.current &&
        Date.now() - lastCloudWriteRef.current > 2000
      ) {
        syncAIChatWithSupabase()
      }
    }

    window.addEventListener('visibilitychange', handleAutoRefresh)
    window.addEventListener('focus', handleAutoRefresh)

    return () => {
      active = false
      authSub?.subscription?.unsubscribe()
      window.removeEventListener('visibilitychange', handleAutoRefresh)
      window.removeEventListener('focus', handleAutoRefresh)
      if (realtimeChannel) supabase.removeChannel(realtimeChannel)
    }
  }, [isManager])

  // Handle deep-link query params (?subject=...&prompt=...) safely outside state updaters
  useEffect(() => {
    const subjectParam = (searchParams.get('subject') || '').trim()
    const promptParam = (searchParams.get('prompt') || '').trim()
    if (!subjectParam && !promptParam) return

    if (subjectParam) {
      const currentList = sessionsRef.current
      const existing = currentList.find(s => (s.subject || '').toLowerCase() === subjectParam.toLowerCase())
      if (existing) {
        setActiveSessionId(existing.id)
      } else {
        const created = createSessionObject(welcomeMessageRef.current, {
          title: subjectParam,
          subject: subjectParam
        })
        setSessions(prev => {
          const already = prev.find(s => (s.subject || '').toLowerCase() === subjectParam.toLowerCase())
          return already ? prev : [created, ...prev]
        })
        setActiveSessionId(created.id)
      }
    }
    if (promptParam) {
      setInput(promptParam)
      requestAnimationFrame(() => textareaRef.current?.focus())
    }
    setSearchParams({}, { replace: true })
  }, [searchParams, setSearchParams])

  async function triggerAiTitleGeneration(sessionId, userText, assistantReply = '', { respectLock = true, showFeedback = false } = {}) {
    if (!sessionId || !userText) return
    setTitlingSessionIds(prev => {
      const next = new Set(prev)
      next.add(sessionId)
      return next
    })
    try {
      const aiTitle = await generateChatTitleWithGroq(userText, assistantReply)
      if (!isMountedRef.current) return
      if (aiTitle) {
        setSessions(prev => prev.map(s => {
          if (s.id !== sessionId) return s
          if (respectLock && (s.titleLocked || s.subject)) return s
          return { ...s, title: aiTitle }
        }))
        if (showFeedback) {
          showToast(language === 'zh' ? '已重新生成对话标题' : 'Conversation title updated', 'success')
        }
      } else if (showFeedback) {
        showToast(language === 'zh' ? '暂时无法生成标题，请稍后再试' : 'Could not regenerate title right now.', 'info')
      }
    } finally {
      if (isMountedRef.current) {
        setTitlingSessionIds(prev => {
          const next = new Set(prev)
          next.delete(sessionId)
          return next
        })
      }
    }
  }

  function regenerateSessionTitle(sess) {
    setSessionMenu(null)
    if (!sess) return
    const msgs = sess.messages || []
    const firstUserIdx = msgs.findIndex(m => m?.role === 'user' && m?.content && !isWelcomeMessage(m.content))
    if (firstUserIdx === -1) {
      showToast(
        language === 'zh' ? '该对话还没有消息，发送后会自动生成标题' : 'Send a message first to generate a title.',
        'info'
      )
      return
    }
    const firstUserMsg = msgs[firstUserIdx]
    const firstAssistantMsg = msgs.slice(firstUserIdx + 1).find(m => m?.role === 'assistant' && !m.isError && m?.content)
    setSessions(prev => prev.map(s => s.id === sess.id ? { ...s, titleLocked: false } : s))
    triggerAiTitleGeneration(sess.id, firstUserMsg.content, firstAssistantMsg?.content || '', {
      respectLock: false,
      showFeedback: true
    })
  }

  function openSessionMenu(sessionId, triggerEl, e) {
    e?.stopPropagation()
    if (sessionMenu?.sessionId === sessionId) {
      setSessionMenu(null)
      return
    }
    const rect = triggerEl?.getBoundingClientRect?.()
    if (!rect) return
    const isMobileViewport = window.innerWidth < 1024
    const menuWidth = isMobileViewport ? 216 : 176
    const menuHeight = isMobileViewport
      ? (sessions.length > 1 ? 172 : 118)
      : (sessions.length > 1 ? 136 : 96)
    const vw = window.innerWidth
    const vh = window.innerHeight
    const left = Math.max(12, Math.min(rect.right - menuWidth, vw - menuWidth - 12))
    const openAbove = rect.bottom + menuHeight + 16 > vh && rect.top - menuHeight - 8 > 12
    const top = openAbove ? Math.max(12, rect.top - menuHeight - 6) : Math.min(vh - menuHeight - 16, rect.bottom + 6)
    setSessionMenu({ sessionId, top, left })
  }

  function startRenamingSession(sess) {
    setSessionMenu(null)
    if (!sess) return
    setRenamingSessionId(sess.id)
    setRenameDraft(sess.title || '')
  }

  function commitRenameSession() {
    if (!renamingSessionId) return
    const targetId = renamingSessionId
    const nextTitle = renameDraft.trim()
    setRenamingSessionId(null)
    setRenameDraft('')
    if (!nextTitle) return
    setSessions(prev => prev.map(s => (
      s.id === targetId ? { ...s, title: nextTitle.slice(0, 60), titleLocked: true } : s
    )))
  }

  function cancelRenameSession() {
    setRenamingSessionId(null)
    setRenameDraft('')
  }

  function createNewSession(subject = '') {
    const cleanSubject = String(subject || '').trim()
    const defaultTitle = language === 'zh' ? '新对话' : 'Untitled Chat'
    const created = createSessionObject(welcomeMessageRef.current, {
      title: cleanSubject || defaultTitle,
      subject: cleanSubject
    })
    setSessions(prev => [created, ...prev])
    setActiveSessionId(created.id)
    setSessionsDrawerOpen(false)
    setSessionMenu(null)
    requestAnimationFrame(() => textareaRef.current?.focus())
  }

  async function deleteSession(sessionId, e) {
    e?.stopPropagation()
    setSessionMenu(null)
    const targetSess = sessionsRef.current.find(s => s.id === sessionId)
    const ok = await confirm({
      title: language === 'zh' ? '删除对话' : 'Delete conversation',
      message: language === 'zh'
        ? `确定要删除「${targetSess?.title || '该对话'}」吗？删除后无法恢复。`
        : `Delete "${targetSess?.title || 'this conversation'}"? This cannot be undone.`,
      confirmText: language === 'zh' ? '删除' : 'Delete'
    })
    if (!ok) return

    if (streamingSessionIdRef.current === sessionId) {
      abortControllerRef.current?.abort()
    }
    if (renamingSessionId === sessionId) {
      setRenamingSessionId(null)
      setRenameDraft('')
    }
    const currentList = sessionsRef.current
    const remaining = currentList.filter(s => s.id !== sessionId)
    if (remaining.length === 0) {
      const fresh = createSessionObject(welcomeMessageRef.current, { id: 'default', title: 'General Chat' })
      setSessions([fresh])
      setActiveSessionId(fresh.id)
      return
    }
    setSessions(remaining)
    if (resolvedActiveSessionId === sessionId) {
      setActiveSessionId(remaining[0].id)
    }
  }

  async function syncAIChatWithSupabase() {
    if (loadingRef.current) return
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: cloudMessages, error } = await supabase
        .from('student_ai_chats')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_manager', isManager)
        .order('created_at', { ascending: true })

      if (!error && cloudMessages && cloudMessages.length > 0) {
        const formatted = cloudMessages.map(m => ({
          id: m.id ? `db_${m.id}` : undefined,
          role: m.role,
          content: isWelcomeMessage(m.content) ? welcomeMessageRef.current.content : m.content,
          image: m.image || undefined,
          timestamp: new Date(m.created_at)
        }))
        setSessions(prev => {
          const hasDefault = prev.some(s => s.id === 'default')
          if (!hasDefault) return prev
          return prev.map(s => {
            if (s.id !== 'default') return s
            const merged = mergeCloudMessagesWithLocal(formatted, s.messages, welcomeMessageRef.current)
            safelyPersistChat(legacyChatKey, merged)
            return { ...s, messages: merged }
          })
        })
      } else if (!error) {
        const localSaved = JSON.parse(localStorage.getItem(legacyChatKey) || '[]')
        const legacyMeta = !isManager && Array.isArray(user.user_metadata?.axon_ai_chats) ? user.user_metadata.axon_ai_chats : []
        const combinedSource = localSaved.filter(m => m?.content && !m.isError && !isWelcomeMessage(m.content)).length > 0
          ? localSaved
          : legacyMeta
        const toUpload = combinedSource
          .filter(m => m?.content && !m.isError && !isWelcomeMessage(m.content))
          .map(m => ({
            user_id: user.id,
            role: m.role,
            content: (m.content && m.content.trim()) || (m.image ? '[Attached Study Image / Diagram]' : '[Message]'),
            image: m.image || null,
            is_manager: isManager
          }))
        if (toUpload.length > 0) {
          lastCloudWriteRef.current = Date.now()
          for (const item of toUpload) {
            const { error: insErr } = await supabase.from('student_ai_chats').insert(item)
            if (insErr && item.image) {
              await supabase.from('student_ai_chats').insert({ ...item, image: null })
            }
          }
        }
      }
    } catch (err) {
      console.warn('syncAIChatWithSupabase error:', err)
    }
  }

  async function saveMessageToCloud(msg, sessionId) {
    // Only cloud-sync the default session and never persist error fallback notices
    if (sessionId !== 'default' || msg?.isError) return
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      lastCloudWriteRef.current = Date.now()
      const safeContent = (msg.content && msg.content.trim()) || (msg.image ? '[Attached Study Image / Diagram]' : '[Message]')
      const payload = {
        user_id: user.id,
        role: msg.role,
        content: safeContent,
        image: msg.storageImage || msg.image || null,
        is_manager: isManager
      }

      const { error } = await supabase.from('student_ai_chats').insert(payload)
      if (error && msg.image) {
        console.warn('Insert with image failed, falling back to text record:', error.message)
        await supabase.from('student_ai_chats').insert({ ...payload, image: null })
      }
    } catch (e) {
      console.warn('saveMessageToCloud caught exception:', e)
    }
  }

  async function clearChatHistory() {
    const targetSessionId = resolvedActiveSessionId
    const isDefault = targetSessionId === 'default'
    const ok = await confirm({
      title: language === 'zh' ? '清空聊天记录' : 'Clear conversation',
      message: language === 'zh'
        ? (isDefault ? '确定要清空当前默认对话的所有聊天记录吗？此操作不可撤销。' : '确定要清空当前对话的聊天记录吗？')
        : (isDefault ? 'Clear all messages in your General Chat (including cloud history)? This cannot be undone.' : 'Clear all messages in this conversation?'),
      confirmText: language === 'zh' ? '清空' : 'Clear'
    })
    if (!ok) return

    if (streamingSessionIdRef.current === targetSessionId) {
      abortControllerRef.current?.abort()
    }

    updateSessionMessages(targetSessionId, [welcomeMessageRef.current])
    const clearedSession = sessionsRef.current.find(s => s.id === targetSessionId)
    if (clearedSession && !clearedSession.subject && !clearedSession.titleLocked) {
      const resetTitle = isDefault ? 'General Chat' : (language === 'zh' ? '新对话' : 'Untitled Chat')
      setSessions(prev => prev.map(s => s.id === targetSessionId ? { ...s, title: resetTitle } : s))
    }
    if (isDefault) {
      lastCloudWriteRef.current = Date.now()
      safelyPersistChat(legacyChatKey, [welcomeMessageRef.current])
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return
        await supabase
          .from('student_ai_chats')
          .delete()
          .eq('user_id', user.id)
          .eq('is_manager', isManager)

        if (!isManager && user.user_metadata?.axon_ai_chats !== undefined) {
          await supabase.auth.updateUser({ data: { axon_ai_chats: null } }).catch(() => {})
        }
      } catch (_) {}
    }
  }

  function processImageFile(file) {
    if (!file || !file.type?.startsWith('image/')) return false

    const reader = new FileReader()
    reader.onload = (ev) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        let width = img.width
        let height = img.height
        const maxDim = 1280

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width)
            width = maxDim
          } else {
            width = Math.round((width * maxDim) / height)
            height = maxDim
          }
        }

        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, width, height)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8)

        const thumbCanvas = document.createElement('canvas')
        const thumbMax = 640
        let tw = img.width
        let th = img.height
        if (tw > thumbMax || th > thumbMax) {
          if (tw > th) {
            th = Math.round((th * thumbMax) / tw)
            tw = thumbMax
          } else {
            tw = Math.round((tw * thumbMax) / th)
            th = thumbMax
          }
        }
        thumbCanvas.width = tw
        thumbCanvas.height = th
        const thumbCtx = thumbCanvas.getContext('2d')
        thumbCtx.drawImage(img, 0, 0, tw, th)
        const storageThumb = thumbCanvas.toDataURL('image/jpeg', 0.75)

        setSelectedImage({
          url: dataUrl,
          base64: dataUrl.split(',')[1],
          storageThumbnail: storageThumb,
          mimeType: 'image/jpeg',
          file
        })
      }
      img.onerror = () => {
        showToast(language === 'zh' ? '无法读取该图片格式，请换一张图片试试' : 'Could not load this image format.', 'error')
      }
      img.src = ev.target.result
    }
    reader.readAsDataURL(file)
    return true
  }

  function handleImageSelect(e) {
    const file = e.target.files?.[0]
    if (file) processImageFile(file)
    // Reset so selecting the same file again still fires onChange
    e.target.value = ''
  }

  function handlePaste(e) {
    const items = Array.from(e.clipboardData?.items || [])
    const imageItem = items.find(item => item.type?.startsWith('image/'))
    const file = imageItem?.getAsFile() || Array.from(e.clipboardData?.files || []).find(f => f.type?.startsWith('image/'))
    if (file) {
      e.preventDefault()
      processImageFile(file)
    }
  }

  function handleDragOver(e) {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault()
      setIsDragging(true)
    }
  }

  function handleDragLeave(e) {
    if (e.currentTarget.contains(e.relatedTarget)) return
    setIsDragging(false)
  }

  function handleDrop(e) {
    e.preventDefault()
    setIsDragging(false)
    const file = Array.from(e.dataTransfer?.files || []).find(f => f.type?.startsWith('image/'))
    if (file) processImageFile(file)
  }

  function removeImage() {
    if (selectedImage) {
      setSelectedImage(null)
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function startVoiceRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast(t('ai.voiceError') || 'Voice recording is not supported in this browser.', 'error')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream
      const mediaRecorder = new MediaRecorder(stream)
      mediaRecorderRef.current = mediaRecorder
      audioChunksRef.current = []

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop())
        mediaStreamRef.current = null
        const audioBlob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType || 'audio/webm' })
        if (audioBlob.size === 0) return

        setIsTranscribing(true)
        try {
          const reader = new FileReader()
          reader.onloadend = async () => {
            const base64Audio = reader.result?.split(',')[1]
            if (base64Audio) {
              try {
                const text = await transcribeAudioWithGroq(base64Audio, mediaRecorder.mimeType || 'audio/webm')
                if (text) {
                  setInput(prev => prev ? `${prev.trim()} ${text.trim()}` : text.trim())
                  requestAnimationFrame(() => textareaRef.current?.focus())
                }
              } catch (_) {
                showToast(t('ai.voiceError') || 'Could not transcribe voice.', 'error')
              } finally {
                setIsTranscribing(false)
              }
            } else {
              setIsTranscribing(false)
            }
          }
          reader.readAsDataURL(audioBlob)
        } catch (_) {
          setIsTranscribing(false)
        }
      }

      mediaRecorder.start()
      setIsRecording(true)
    } catch (_) {
      showToast(t('ai.voiceError') || 'Microphone access denied or unavailable.', 'error')
    }
  }

  function stopVoiceRecording() {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
    }
  }

  function stopGenerating() {
    abortControllerRef.current?.abort()
  }

  useEffect(() => {
    safelyPersistSessions(sessionsKey, sessions)
    const def = sessions.find(s => s.id === 'default')
    if (def) safelyPersistChat(legacyChatKey, def.messages || [welcomeMessageRef.current])
  }, [sessions, sessionsKey, legacyChatKey])

  // Only toggle mobile keyboard-open class on mobile viewports
  useEffect(() => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768
    if (focused && isMobile) {
      document.body.classList.add('keyboard-open')
    } else {
      document.body.classList.remove('keyboard-open')
    }
    return () => document.body.classList.remove('keyboard-open')
  }, [focused])

  function handleTextareaFocus() {
    if (blurTimeoutRef.current) {
      clearTimeout(blurTimeoutRef.current)
      blurTimeoutRef.current = null
    }
    setFocused(true)
  }

  function handleTextareaBlur() {
    if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current)
    blurTimeoutRef.current = setTimeout(() => {
      setFocused(false)
      blurTimeoutRef.current = null
    }, 160)
  }

  async function sendMessage() {
    if ((!input.trim() && !selectedImage) || loading) return
    const userText = input.trim()
    const imgData = selectedImage
    const ta = textareaRef.current

    setInput('')
    setSelectedImage(null)
    if (fileInputRef.current) fileInputRef.current.value = ''

    if (ta && window.innerWidth < 768) {
      ta.blur()
    }

    const targetSessionId = resolvedActiveSessionId
    const targetSession = activeSession
    const safeUserText = userText || (imgData ? '[Attached Study Image / Diagram]' : '[Message]')
    const newMsg = {
      id: makeMsgId(),
      role: 'user',
      content: safeUserText,
      timestamp: new Date(),
      image: imgData ? (imgData.url || imgData.storageThumbnail) : undefined,
      storageImage: imgData ? imgData.storageThumbnail : undefined
    }

    const shouldAutoTitle = !targetSession?.subject && !targetSession?.titleLocked && isGenericSessionTitle(targetSession?.title)
    if (shouldAutoTitle) {
      const fallbackDefault = language === 'zh' ? '新对话' : 'New Chat'
      const fallbackTitle = deriveFallbackTitle(safeUserText, fallbackDefault, language)
      setSessions(prev => prev.map(s => s.id === targetSessionId ? { ...s, title: fallbackTitle } : s))
    }

    const historySnapshot = messages
    updateSessionMessages(targetSessionId, prev => [...prev, newMsg])
    saveMessageToCloud(newMsg, targetSessionId)

    const controller = new AbortController()
    abortControllerRef.current = controller
    setLoading(true)
    setStreamingSessionId(targetSessionId)
    setStreamingContent('')

    try {
      let answer = ''
      const baseContext = await buildUserContext()
      if (controller.signal.aborted) {
        const abortErr = new Error('Aborted')
        abortErr.name = 'AbortError'
        throw abortErr
      }
      const subjectContext = targetSession?.subject
        ? `\n\n=== ACTIVE CHAT TOPIC ===\nFocus this conversation on subject/topic: ${targetSession.subject}\n`
        : ''
      const context = `${baseContext}${subjectContext}`
      if (imgData) {
        answer = await analyzeImageWithGroq(
          imgData.base64,
          imgData.mimeType,
          userText || 'Describe this image and identify any academic tasks, tests, or schedule items shown',
          historySnapshot,
          context
        )
      } else {
        answer = await askGroqStream(userText, context, historySnapshot, (partial) => {
          setStreamingContent(partial)
        }, { signal: controller.signal })
      }
      setStreamingContent('')

      const { data: { user: currentUser } } = await supabase.auth.getUser()
      const actionResults = await parseAndExecuteActions(answer, currentUser, {
        image_url: imgData?.storageThumbnail || null,
        userPrompt: userText,
        skipDestructive: true
      })
      const executed = []
      const pendingConfirm = []
      if (actionResults && actionResults.length > 0) {
        const successes = actionResults.filter(r => r.success && !r.pendingConfirmation)
        const pending = actionResults.filter(r => r.pendingConfirmation)
        const failures = actionResults.filter(r => !r.success)
        executed.push(...successes)
        pendingConfirm.push(...pending)

        if (failures.length > 0) {
          console.error('Account action execution errors:', failures)
          showToast(`Action note: ${failures[0].error || 'Could not complete action'}`, 'error')
        }
        if (successes.length > 0) {
          showToast(successes.length === 1 ? successes[0].message : `Successfully recorded ${successes.length} items to your account!`, 'success')
        }
        if (pending.length > 0) {
          showToast(language === 'zh' ? '请在下方确认删除操作。' : 'Please confirm the delete action below.', 'info')
        }
      }

      const assistantMsg = {
        id: makeMsgId(),
        role: 'assistant',
        content: answer,
        timestamp: new Date(),
        fromStream: !imgData,
        ...(executed.length > 0 || pendingConfirm.length > 0
          ? { actionMeta: { executed, pendingConfirm } }
          : {})
      }
      updateSessionMessages(targetSessionId, prev => [...prev, assistantMsg])
      saveMessageToCloud(assistantMsg, targetSessionId)
      if (shouldAutoTitle) {
        triggerAiTitleGeneration(targetSessionId, safeUserText, answer, { respectLock: true })
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        const partial = stripStreamingActionTags(streamingContentRef.current || '').trim()
        if (partial) {
          const stoppedMsg = {
            id: makeMsgId(),
            role: 'assistant',
            content: partial,
            timestamp: new Date(),
            fromStream: true
          }
          updateSessionMessages(targetSessionId, prev => [...prev, stoppedMsg])
          saveMessageToCloud(stoppedMsg, targetSessionId)
        }
        return
      }
      console.warn('AI Helper chat error:', err)
      const friendlyNotice = formatAIErrorNotice(err, language, t)
      const errorMsg = {
        id: makeMsgId(),
        role: 'assistant',
        content: friendlyNotice,
        timestamp: new Date(),
        isError: true
      }
      updateSessionMessages(targetSessionId, prev => [...prev, errorMsg])
    } finally {
      abortControllerRef.current = null
      setStreamingContent('')
      setStreamingSessionId(null)
      setLoading(false)
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing && e.keyCode !== 229) {
      e.preventDefault()
      sendMessage()
    }
  }

  function markBusy(key, busy) {
    setBusyActionKeys(prev => {
      const next = new Set(prev)
      if (busy) next.add(key)
      else next.delete(key)
      return next
    })
  }

  async function handleConfirmPendingAction(sessionId, msgIndex, pendingIndex) {
    const busyKey = `${sessionId}:${msgIndex}:confirm:${pendingIndex}`
    if (busyActionKeys.has(busyKey)) return

    const sess = sessionsRef.current.find(s => s.id === sessionId)
    const targetMsg = sess?.messages?.[msgIndex]
    const pendingItem = targetMsg?.actionMeta?.pendingConfirm?.[pendingIndex]
    if (!pendingItem?.action) return

    markBusy(busyKey, true)
    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser()
      const res = await executeAccountAction(pendingItem.action, currentUser)
      if (res.success) {
        showToast(res.message || 'Action completed', 'success')
        updateSessionMessages(sessionId, prev => prev.map((m, idx) => {
          if (idx !== msgIndex || !m.actionMeta) return m
          return {
            ...m,
            actionMeta: {
              executed: [...(m.actionMeta.executed || []), res],
              pendingConfirm: (m.actionMeta.pendingConfirm || []).filter((_, pIdx) => pIdx !== pendingIndex)
            }
          }
        }))
      } else {
        showToast(res.error || 'Could not complete action', 'error')
      }
    } finally {
      markBusy(busyKey, false)
    }
  }

  function handleDismissPendingAction(sessionId, msgIndex, pendingIndex) {
    updateSessionMessages(sessionId, prev => prev.map((m, idx) => {
      if (idx !== msgIndex || !m.actionMeta) return m
      return {
        ...m,
        actionMeta: {
          ...m.actionMeta,
          pendingConfirm: (m.actionMeta.pendingConfirm || []).filter((_, pIdx) => pIdx !== pendingIndex)
        }
      }
    }))
  }

  async function handleUndoExecutedActions(sessionId, msgIndex) {
    const busyKey = `${sessionId}:${msgIndex}:undo`
    if (busyActionKeys.has(busyKey)) return

    const sess = sessionsRef.current.find(s => s.id === sessionId)
    const targetMsg = sess?.messages?.[msgIndex]
    const executed = targetMsg?.actionMeta?.executed || []
    const undoable = executed.filter(item => !item.undone && !item.duplicate && ['add_class', 'add_exam', 'add_assignment', 'add_reminder', 'log_diet'].includes(item.type))
    if (undoable.length === 0) return

    markBusy(busyKey, true)
    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser()
      let undoneCount = 0
      const undoneSet = new Set()
      for (const item of undoable) {
        const res = await undoAccountAction(item, currentUser)
        if (res.success) {
          undoneCount++
          undoneSet.add(item)
        }
      }
      if (undoneCount > 0) {
        showToast(`Undid ${undoneCount} action${undoneCount > 1 ? 's' : ''}.`, 'success')
        updateSessionMessages(sessionId, prev => prev.map((m, idx) => {
          if (idx !== msgIndex || !m.actionMeta) return m
          return {
            ...m,
            actionMeta: {
              ...m.actionMeta,
              executed: (m.actionMeta.executed || []).map(item =>
                undoneSet.has(item) ? { ...item, undone: true } : item
              )
            }
          }
        }))
      } else {
        showToast('Could not undo action.', 'error')
      }
    } finally {
      markBusy(busyKey, false)
    }
  }

  function fillPrompt(prompt) {
    setInput(prompt)
    requestAnimationFrame(() => textareaRef.current?.focus())
  }

  const getActionDesktopLabel = (action) => {
    if (action.labelKey) return t(action.labelKey)
    if (action.tKey) return t(`ai.${action.tKey}`)
    return action.desktop
  }

  const getActionMobileLabel = (action) => {
    if (action.mobileLabelKey) return t(action.mobileLabelKey)
    if (action.tKey) return t(`ai.mobile${action.tKey.charAt(0).toUpperCase() + action.tKey.slice(1)}`)
    return action.mobile
  }

  const getActionPrompt = (action) => {
    if (action.promptKey) return t(action.promptKey)
    if (action.prompt) return action.prompt
    if (action.tKey) return t(`ai.${action.tKey}`)
    return ''
  }

  const isActiveSessionStreaming = loading && streamingSessionId === resolvedActiveSessionId
  const isActiveSessionTitling = titlingSessionIds.has(resolvedActiveSessionId)
  const headerTitle = isManager
    ? (language === 'zh' ? '管理端 AI 助手' : 'Manager AI Assistant')
    : t('ai.title')
  const hasCustomSessionTitle = Boolean(activeSession && !isGenericSessionTitle(activeSession.title))
  const primaryHeaderTitle = hasCustomSessionTitle ? activeSession.title : headerTitle
  const headerSubtitle = isManager
    ? (language === 'zh' ? '查询学生档案、打卡、工单与学情数据' : 'Query student records, check-ins, feedback, and reports')
    : t('ai.subtitle')

  const groupedSessions = useMemo(() => groupSessionsByDate(sessions), [sessions])
  const groupLabels = {
    today: language === 'zh' ? '今天' : 'Today',
    yesterday: language === 'zh' ? '昨天' : 'Yesterday',
    earlier: language === 'zh' ? '更早' : 'Earlier'
  }
  const activeMenuSession = sessionMenu ? sessions.find(s => s.id === sessionMenu.sessionId) : null
  const activeMenuHasUserMessages = Boolean(
    activeMenuSession?.messages?.some(m => m?.role === 'user' && m?.content && !isWelcomeMessage(m.content))
  )
  const visibleMessages = useMemo(
    () => messages.map((msg, msgIndex) => ({ msg, msgIndex })).filter(({ msg }) => !isWelcomeMessage(msg?.content)),
    [messages]
  )
  const isEmptyConversation = visibleMessages.length === 0 && !isActiveSessionStreaming
  const starterPrompts = quickActions.slice(0, 6)

  const todayName = format(new Date(), 'EEEE')
  const todayIso = format(new Date(), 'yyyy-MM-dd')
  const todayClasses = useMemo(() => {
    return (studySnapshot.classes || [])
      .filter(c => (c.is_replacement ? c.date === todayIso : c.day === todayName))
      .sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')))
  }, [studySnapshot.classes, todayName, todayIso])
  const dueSoonAssignments = useMemo(
    () => (studySnapshot.assignments || []).filter(a => a.status !== 'Done').slice(0, 3),
    [studySnapshot.assignments]
  )
  const nextExam = (studySnapshot.exams || [])[0] || null
  const nextExamDays = nextExam?.exam_date ? daysFromToday(nextExam.exam_date) : null

  return (
    <>
      <SEO
        title={isManager ? 'Manager AI Assistant | Axon' : 'AI Helper | Axon'}
        description="Get instant answers, concept explanations, and revision schedules from your personal AI academic tutor."
      />
      {ConfirmDialog}
      {sessionMenu && activeMenuSession && (
        <div
          ref={sessionMenuRef}
          role="menu"
          className="ai-session-menu fixed z-[70] w-52 rounded-2xl border p-1.5 text-sm lg:w-44 lg:rounded-xl lg:text-xs"
          style={{ top: `${sessionMenu.top}px`, left: `${sessionMenu.left}px` }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => startRenamingSession(activeMenuSession)}
            className="!min-h-0 !min-w-0 flex w-full items-center gap-2.5 rounded-xl px-3 py-3 text-left font-medium transition-colors hover:bg-white/10 lg:gap-2 lg:rounded-lg lg:px-2.5 lg:py-2"
            style={{ color: 'var(--text-primary)' }}
          >
            <Pencil className="h-4 w-4 shrink-0 opacity-75 lg:h-3.5 lg:w-3.5" />
            <span className="truncate">{language === 'zh' ? '重命名' : 'Rename'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!activeMenuHasUserMessages || titlingSessionIds.has(activeMenuSession.id)}
            onClick={() => regenerateSessionTitle(activeMenuSession)}
            className="!min-h-0 !min-w-0 flex w-full items-center gap-2.5 rounded-xl px-3 py-3 text-left font-medium transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 lg:gap-2 lg:rounded-lg lg:px-2.5 lg:py-2"
            style={{ color: 'var(--text-primary)' }}
          >
            <Sparkles className="h-4 w-4 shrink-0 text-theme-400 lg:h-3.5 lg:w-3.5" />
            <span className="truncate">{language === 'zh' ? 'AI 重新生成标题' : 'Regenerate title'}</span>
          </button>
          {sessions.length > 1 && (
            <>
              <div className="my-1 border-t" style={{ borderColor: 'var(--border)' }} />
              <button
                type="button"
                role="menuitem"
                onClick={e => deleteSession(activeMenuSession.id, e)}
                className="!min-h-0 !min-w-0 flex w-full items-center gap-2.5 rounded-xl px-3 py-3 text-left font-medium text-rose-400 transition-colors hover:bg-rose-500/15 lg:gap-2 lg:rounded-lg lg:px-2.5 lg:py-2"
              >
                <Trash2 className="h-4 w-4 shrink-0 lg:h-3.5 lg:w-3.5" />
                <span className="truncate">{language === 'zh' ? '删除对话' : 'Delete'}</span>
              </button>
            </>
          )}
        </div>
      )}
      <main className="ai-helper-shell scrollbar-hide flex h-full min-w-0 flex-1 flex-col overflow-hidden pt-safe lg:px-6 lg:pb-5 lg:pt-4">
        <div className="hidden shrink-0 items-center justify-between gap-4 lg:mb-3.5 lg:flex">
          <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
            <h1 className="page-title mb-0 shrink-0">{headerTitle}</h1>
            {hasCustomSessionTitle && (
              <>
                <span className="text-sm text-slate-600">/</span>
                <span
                  className="min-w-0 truncate text-sm font-medium"
                  style={{ color: 'var(--text-muted)' }}
                  title={activeSession.title}
                >
                  {activeSession.title}
                </span>
              </>
            )}
            {isActiveSessionTitling && (
              <Sparkles className="h-3.5 w-3.5 shrink-0 self-center animate-pulse text-theme-400" />
            )}
            {activeSession?.subject && (
              <span className="max-w-[140px] shrink-0 self-center rounded-md bg-theme-500/15 px-1.5 py-0.5 text-[11px] font-medium text-theme-400">
                <span className="block truncate">{activeSession.subject}</span>
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => createNewSession()}
              className="btn-primary !min-h-0 h-9 px-3.5 py-0 text-xs font-semibold"
            >
              <MessageSquarePlus className="h-4 w-4 shrink-0" />
              <span>{language === 'zh' ? '新建对话' : 'New Chat'}</span>
            </button>

            {!isEmptyConversation && (
              <button
                type="button"
                onClick={clearChatHistory}
                aria-label="Clear chat"
                title={t('ai.clearChat') || 'Clear chat history'}
                className="btn-ghost !min-h-0 h-9 w-9 p-0 text-slate-400 hover:text-white"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setSessionMenu(null)
                setDesktopRightPanelOpen(prev => !prev)
              }}
              aria-label={desktopRightPanelOpen ? (language === 'zh' ? '收起右侧面板' : 'Collapse side panel') : (language === 'zh' ? '展开右侧面板' : 'Expand side panel')}
              title={desktopRightPanelOpen ? (language === 'zh' ? '收起右侧面板' : 'Collapse side panel') : (language === 'zh' ? '展开右侧面板' : 'Expand side panel')}
              className={`btn-ghost !min-h-0 h-9 w-9 p-0 ${
                desktopRightPanelOpen ? '!border-theme-500/35 !bg-theme-500/12 !text-theme-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              {desktopRightPanelOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 overflow-hidden lg:gap-4">
          <div className="ai-workspace-card relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:rounded-2xl">
            <section
              className={`ai-chatbox relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${isDragging ? 'ring-2 ring-inset ring-theme-400/70' : ''}`}
              onPaste={handlePaste}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              {isDragging && (
                <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm">
                  <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-theme-400 bg-theme-500/15 px-6 py-5 text-theme-200 shadow-xl">
                    <ImagePlus className="h-7 w-7 text-theme-300" />
                    <p className="text-sm font-semibold">
                      {language === 'zh' ? '松开即可上传图片分析' : 'Drop image to analyze'}
                    </p>
                  </div>
                </div>
              )}

              <header className="ai-chat-header flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4 lg:hidden">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className="ai-avatar grid h-8 w-8 shrink-0 place-items-center rounded-xl">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <h2
                      className="min-w-0 truncate font-heading text-[15px] font-semibold leading-snug"
                      style={{ color: 'var(--text-primary)' }}
                      title={primaryHeaderTitle}
                    >
                      {primaryHeaderTitle}
                    </h2>
                    {isActiveSessionTitling && (
                      <Sparkles className="h-3.5 w-3.5 shrink-0 animate-pulse text-theme-400" />
                    )}
                    {activeSession?.subject && (
                      <span className="max-w-[140px] shrink-0 rounded-md bg-theme-500/15 px-1.5 py-0.5 text-[11px] font-medium text-theme-400">
                        <span className="block truncate">{activeSession.subject}</span>
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {hasCustomSessionTitle ? headerTitle : headerSubtitle}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  className="!min-h-0 !min-w-0 flex h-10 w-10 items-center justify-center rounded-xl text-sm transition-colors hover:bg-white/10"
                  style={{ color: 'var(--text-muted)' }}
                  onClick={() => setSessionsDrawerOpen(true)}
                  aria-label="Open conversations"
                  title={language === 'zh' ? '对话列表' : 'Conversations'}
                >
                  <PanelLeftOpen className="h-[18px] w-[18px]" />
                </button>
              <button
                type="button"
                className="lg:hidden !min-h-0 !min-w-0 flex h-10 w-10 items-center justify-center rounded-xl text-sm text-theme-400 transition-colors hover:bg-theme-500/15"
                onClick={() => createNewSession()}
                aria-label="New chat"
                title={language === 'zh' ? '新建对话' : 'New chat'}
              >
                <MessageSquarePlus className="h-[18px] w-[18px]" />
              </button>
              {!isEmptyConversation && (
                <button
                  type="button"
                  className="ai-clear-button !min-h-0 !min-w-0 flex h-10 w-10 items-center justify-center rounded-xl text-sm transition-colors hover:bg-white/10 lg:h-8 lg:w-8 lg:rounded-lg"
                  style={{ color: 'var(--text-muted)' }}
                  onClick={clearChatHistory}
                  aria-label="Clear chat"
                  title={t('ai.clearChat') || 'Clear chat history'}
                >
                  <Trash2 className="h-[18px] w-[18px] lg:h-4 lg:w-4" />
                </button>
              )}
            </div>
          </header>

          {sessionsDrawerOpen && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm lg:hidden" onClick={() => { setSessionsDrawerOpen(false); setSessionMenu(null) }}>
              <div
                className="ai-session-drawer absolute inset-x-0 bottom-0 flex min-h-[58dvh] max-h-[84dvh] flex-col rounded-t-3xl border-t px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]"
                onClick={e => e.stopPropagation()}
              >
                <div className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-slate-500/40" />
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-heading text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                    {language === 'zh' ? '对话列表' : 'Conversations'} ({sessions.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => { setSessionsDrawerOpen(false); setSessionMenu(null) }}
                    aria-label="Close conversations"
                    className="!min-h-0 !min-w-0 flex h-10 w-10 items-center justify-center rounded-xl hover:bg-white/10"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => createNewSession()}
                  className="btn-primary !min-h-0 mb-4 w-full shrink-0 justify-center rounded-2xl py-3.5 text-sm font-semibold"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  <span>{language === 'zh' ? '新建对话' : 'New Chat'}</span>
                </button>
                <div
                  className="flex-1 overflow-y-auto pb-2"
                  onScroll={() => sessionMenu && setSessionMenu(null)}
                >
                  {groupedSessions.map((group, gIdx) => (
                    <div key={group.key} className={gIdx > 0 ? 'mt-4' : ''}>
                      <div className="ai-session-group-label px-3 pb-1.5 pt-1 text-xs font-semibold tracking-wide">
                        {groupLabels[group.key]}
                      </div>
                      <div className="space-y-1">
                        {group.sessions.map(sess => (
                          <SessionListItem
                            key={sess.id}
                            sess={sess}
                            isActive={sess.id === resolvedActiveSessionId}
                            isStreaming={loading && streamingSessionId === sess.id}
                            isTitling={titlingSessionIds.has(sess.id)}
                            isMenuOpen={sessionMenu?.sessionId === sess.id}
                            isRenaming={renamingSessionId === sess.id}
                            renameDraft={renameDraft}
                            renameInputRef={renameInputRef}
                            language={language}
                            alwaysShowMenuTrigger
                            mobileTouch
                            onSelect={() => { setActiveSessionId(sess.id); setSessionsDrawerOpen(false); setSessionMenu(null) }}
                            onOpenMenu={(el, e) => openSessionMenu(sess.id, el, e)}
                            onRenameChange={setRenameDraft}
                            onRenameCommit={commitRenameSession}
                            onRenameCancel={cancelRenameSession}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {isEmptyConversation ? (
            <div
              ref={messageListRef}
              className="ai-message-list dd-privacy-mask scrollbar-hide flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-8"
            >
              <div className="mx-auto flex w-full max-w-[680px] flex-col items-center text-center">
                <div className="ai-avatar mb-4 grid h-11 w-11 place-items-center rounded-2xl">
                  <Bot className="h-5 w-5" />
                </div>
                <h2 className="font-heading text-xl font-semibold tracking-tight md:text-2xl" style={{ color: 'var(--text-primary)' }}>
                  {isManager
                    ? (language === 'zh' ? 'Axon 管理端 AI 助手' : 'Axon Manager AI')
                    : (language === 'zh' ? '今天想聊点什么？' : 'How can I help with your studies?')}
                </h2>
                <p className="mt-1.5 max-w-md text-[13px] leading-relaxed md:text-sm" style={{ color: 'var(--text-muted)' }}>
                  {isManager
                    ? (language === 'zh' ? '已接入学生档案、打卡、反馈与学情数据，随时向我查询。' : 'Connected to student records, check-ins, feedback tickets, and reports.')
                    : (language === 'zh' ? '已同步你的课表、考试、作业与 CGPA，直接提问或让我帮你记录事项。' : 'Connected to your timetable, exams, assignments & CGPA — ask anything or manage your schedule.')}
                </p>
                <div className="mt-6 hidden w-full flex-wrap items-center justify-center gap-2 lg:flex">
                  {starterPrompts.map(action => (
                    <button
                      key={action.id || action.tKey || action.desktop}
                      type="button"
                      onClick={() => fillPrompt(getActionPrompt(action))}
                      className="ai-prompt-card !min-h-0 !min-w-0 inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-[13px] font-medium transition-colors"
                    >
                      <action.icon className="h-3.5 w-3.5 shrink-0 text-theme-400" />
                      <span>{getActionDesktopLabel(action)}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div
              ref={messageListRef}
              className="ai-message-list dd-privacy-mask scrollbar-hide flex min-h-0 flex-1 flex-col-reverse gap-4 overflow-y-auto overflow-x-hidden overscroll-contain px-4 py-4 md:gap-5 md:px-6 md:py-5 lg:px-7"
            >
              <div className="flex-1" />
              {isActiveSessionStreaming && (
                <div className="mx-auto w-full max-w-[840px]">
                  {streamingContent ? <StreamingMessage content={streamingContent} /> : <TypingIndicator />}
                </div>
              )}
              {[...visibleMessages].reverse().map(({ msg, msgIndex }) => {
                const undoBusy = busyActionKeys.has(`${resolvedActiveSessionId}:${msgIndex}:undo`)
                return (
                  <div key={msg.id || `${resolvedActiveSessionId}-msg-${msgIndex}`} className="mx-auto w-full max-w-[840px]">
                    <Message
                      msg={msg}
                      isManager={isManager}
                      undoBusy={undoBusy}
                      isPendingBusy={pIdx => busyActionKeys.has(`${resolvedActiveSessionId}:${msgIndex}:confirm:${pIdx}`)}
                      onConfirmPending={pIdx => handleConfirmPendingAction(resolvedActiveSessionId, msgIndex, pIdx)}
                      onDismissPending={pIdx => handleDismissPendingAction(resolvedActiveSessionId, msgIndex, pIdx)}
                      onUndo={() => handleUndoExecutedActions(resolvedActiveSessionId, msgIndex)}
                      onNavigate={path => navigate(path)}
                    />
                  </div>
                )
              })}
            </div>
          )}

          <div className="ai-composer-wrap shrink-0 border-t lg:border-0" style={{ borderColor: 'var(--border)' }}>
            {!focused && (
              <div className="ai-chip-rail scrollbar-hide overflow-x-auto px-4 pb-2 pt-3 lg:hidden">
                <div className="flex w-max gap-2">
                  {quickActions.map(action => (
                    <button
                      key={action.id || action.tKey || action.mobile}
                      type="button"
                      onClick={() => fillPrompt(getActionPrompt(action))}
                      className="ai-action-chip !min-h-0 !min-w-0 flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors"
                      style={{ minHeight: '34px' }}
                    >
                      <action.icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{getActionMobileLabel(action)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={`ai-composer mx-auto w-full max-w-[840px] transition-all duration-200 ease-out px-4 md:px-6 lg:px-7 ${
              focused ? 'pb-[calc(10px+env(safe-area-inset-bottom))] pt-1.5 lg:pb-3.5 lg:pt-2' : 'pb-[calc(82px+env(safe-area-inset-bottom))] pt-1.5 md:pb-3.5 lg:pb-3.5 lg:pt-2'
            }`}>
              {selectedImage && (
                <div className="relative mb-2 h-16 w-16 overflow-hidden rounded-lg border border-white/20 shadow-md">
                  <img
                    src={selectedImage.url}
                    alt={selectedImage.file?.name ? `Study document preview: ${selectedImage.file.name}` : 'Study document or notes preview'}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={removeImage}
                    aria-label={language === 'zh' ? '移除图片' : 'Remove image'}
                    className="!min-h-0 !min-w-0 absolute right-1 top-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-black/75 text-white backdrop-blur-md transition-colors hover:bg-black"
                    style={{ padding: 0 }}
                  >
                    <X className="h-3 w-3 shrink-0" />
                  </button>
                </div>
              )}
              {isRecording && (
                <div className="mb-2 flex items-center justify-between rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 shadow-sm">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-ping" />
                    <span>{t('ai.voiceListening')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={stopVoiceRecording}
                    className="!min-h-0 !min-w-0 rounded-lg bg-red-500 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-red-600"
                  >
                    {language === 'zh' ? '停止' : 'Stop'}
                  </button>
                </div>
              )}
              {isTranscribing && (
                <div className="mb-2 flex items-center gap-2 rounded-xl border border-purple-500/30 bg-purple-500/10 px-3.5 py-2 text-xs font-medium text-purple-300 shadow-sm">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-purple-400" />
                  <span>{t('ai.voiceTranscribing')}</span>
                </div>
              )}
              <div className={`ai-input-frame flex items-end gap-1.5 rounded-[1.35rem] border p-1.5 transition-all duration-200 ${
                focused ? 'is-focused' : ''
              }`}>
                <button
                  type="button"
                  className="!min-h-0 !min-w-0 mb-0.5 ml-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                  onClick={() => fileInputRef.current?.click()}
                  onPointerDown={e => e.preventDefault()}
                  onMouseDown={e => e.preventDefault()}
                  aria-label={t('ai.uploadImage') || 'Upload Image'}
                  title={t('ai.uploadImage') || 'Upload Image'}
                >
                  <ImagePlus className="h-4 w-4 shrink-0" />
                </button>
                <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleImageSelect} />

                <textarea
                  ref={textareaRef}
                  className="scrollbar-hide min-w-0 flex-1 resize-none border-0 bg-transparent px-1 py-2 text-base leading-snug outline-none shadow-none transition-colors duration-200 focus:border-0 focus:ring-0 focus:shadow-none"
                  style={{ color: 'var(--text-primary)', minHeight: '40px', maxHeight: '128px' }}
                  placeholder={t('ai.placeholder')}
                  rows={1}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onFocus={handleTextareaFocus}
                  onBlur={handleTextareaBlur}
                />
                <button
                  type="button"
                  className={`!min-h-0 !min-w-0 mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all duration-200 ${
                    isRecording
                      ? 'bg-red-500 text-white shadow-lg shadow-red-500/40 animate-pulse'
                      : isTranscribing
                      ? 'bg-purple-500/10 text-purple-400'
                      : 'text-slate-400 hover:bg-white/10 hover:text-white'
                  }`}
                  onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
                  onPointerDown={e => e.preventDefault()}
                  onMouseDown={e => e.preventDefault()}
                  disabled={isTranscribing || loading}
                  aria-label={t('ai.voiceRecord') || 'Record voice'}
                  title={t('ai.voiceRecord')}
                >
                  {isTranscribing ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : isRecording ? (
                    <Square className="h-3.5 w-3.5 shrink-0 fill-white" />
                  ) : (
                    <Mic className="h-4 w-4 shrink-0" />
                  )}
                </button>
                {isActiveSessionStreaming ? (
                  <button
                    type="button"
                    className="!min-h-0 !min-w-0 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500 text-white shadow-lg shadow-rose-500/25 transition-all hover:bg-rose-400"
                    onClick={stopGenerating}
                    onPointerDown={e => e.preventDefault()}
                    onMouseDown={e => e.preventDefault()}
                    aria-label={language === 'zh' ? '停止生成' : 'Stop generating'}
                    title={language === 'zh' ? '停止生成' : 'Stop generating'}
                  >
                    <Square className="h-4 w-4 fill-white" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ai-send-button !min-h-0 !min-w-0 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white transition-all disabled:opacity-35"
                    disabled={loading || (!input.trim() && !selectedImage)}
                    onClick={sendMessage}
                    onPointerDown={e => e.preventDefault()}
                    onMouseDown={e => e.preventDefault()}
                    aria-label={t('ai.sendMessage') || 'Send message'}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                )}
              </div>
              <p className="mt-2 hidden text-center text-[11px] lg:block" style={{ color: 'var(--text-muted)', opacity: 0.78 }}>
                {isManager
                  ? (language === 'zh'
                    ? 'Axon 管理端 AI 已接入学生档案、打卡、反馈与学情数据'
                    : 'Axon Manager AI is connected to student records, check-ins, feedback & reports')
                  : (language === 'zh'
                    ? 'Axon AI 已同步你的课表、考试、作业与学习记录，懂你的全部日程'
                    : 'Axon AI knows your timetable, exams, assignments & study progress')}
              </p>
            </div>
          </div>
            </section>
          </div>

          {desktopRightPanelOpen && (
            <aside className="ai-workspace-card hidden w-[300px] shrink-0 flex-col overflow-hidden rounded-2xl lg:flex xl:w-[324px]">
              <div className="shrink-0 border-b p-3" style={{ borderColor: 'rgba(148, 163, 184, 0.14)' }}>
                <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
                  <button
                    type="button"
                    onClick={() => setRightPanelTab('overview')}
                    className={`!min-h-0 !min-w-0 flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      rightPanelTab === 'overview'
                        ? 'bg-theme-500 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {isManager
                      ? t('ai.quickActions')
                      : (language === 'zh' ? '今日与快捷' : 'Context & Tools')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightPanelTab('history')}
                    className={`!min-h-0 !min-w-0 flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      rightPanelTab === 'history'
                        ? 'bg-theme-500 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {language === 'zh' ? '历史对话' : 'Chats'} ({sessions.length})
                  </button>
                </div>
              </div>

              {rightPanelTab === 'overview' ? (
                <div className="flex-1 space-y-4 overflow-y-auto scrollbar-hide p-3.5">
                  {!isManager && (
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => navigate('/timetable')}
                          className="ai-context-tile !min-h-0 !min-w-0 flex flex-col items-start rounded-xl border p-2.5 text-left transition-colors"
                        >
                          <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                            {language === 'zh' ? '今日课表' : 'Classes'}
                          </span>
                          <span className="mt-1 font-heading text-lg font-bold text-theme-400 tabular-nums">
                            {todayClasses.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('/assignments')}
                          className="ai-context-tile !min-h-0 !min-w-0 flex flex-col items-start rounded-xl border p-2.5 text-left transition-colors"
                        >
                          <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                            {language === 'zh' ? '待办作业' : 'Due'}
                          </span>
                          <span className="mt-1 font-heading text-lg font-bold text-amber-400 tabular-nums">
                            {dueSoonAssignments.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('/exams')}
                          className="ai-context-tile !min-h-0 !min-w-0 flex flex-col items-start rounded-xl border p-2.5 text-left transition-colors"
                        >
                          <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                            {language === 'zh' ? '下次考试' : 'Exam'}
                          </span>
                          <span className="mt-1 font-heading text-lg font-bold text-purple-400 tabular-nums">
                            {nextExamDays === null
                              ? '—'
                              : nextExamDays === 0
                              ? (language === 'zh' ? '今天' : 'Today')
                              : `${nextExamDays}d`}
                          </span>
                        </button>
                      </div>

                      <div>
                        <div className="mb-2 flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide" style={{ color: 'var(--text-muted)' }}>
                            <BookOpen className="h-3.5 w-3.5 text-theme-400" />
                            {language === 'zh' ? '今日日程（点击直接问 AI）' : "Today's Schedule"}
                          </span>
                          <button
                            type="button"
                            onClick={() => fillPrompt(language === 'zh' ? '帮我总结一下今天的课表、作业和安排' : 'Summarize my classes, deadlines, and plan for today')}
                            className="!min-h-0 !min-w-0 text-[11px] font-medium text-theme-400 hover:text-theme-300"
                          >
                            {language === 'zh' ? '总结今日' : 'Ask'}
                          </button>
                        </div>
                        {todayClasses.length === 0 ? (
                          <div className="ai-context-tile rounded-xl border px-3 py-2.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                            {language === 'zh' ? '今天没有排课，适合安排复习或运动打卡。' : 'No classes scheduled today — great time to revise or log a workout.'}
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {todayClasses.slice(0, 3).map(cls => (
                              <button
                                key={cls.id}
                                type="button"
                                onClick={() => fillPrompt(
                                  language === 'zh'
                                    ? `帮我准备今天 ${cls.subject} 这堂课的重点和复习建议`
                                    : `Help me prepare key notes and revision tips for ${cls.subject} today`
                                )}
                                className="ai-context-tile !min-h-0 !min-w-0 flex w-full flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors"
                              >
                                <span className="w-full truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {cls.subject}
                                </span>
                                <span className="mt-0.5 flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                  <Clock className="h-3 w-3 shrink-0 text-theme-400" />
                                  <span className="truncate">
                                    {formatTime(cls.start_time)}{cls.end_time ? ` - ${formatTime(cls.end_time)}` : ''}{cls.venue ? ` · ${cls.venue}` : ''}
                                  </span>
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {dueSoonAssignments.length > 0 && (
                        <div>
                          <div className="mb-2 flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide" style={{ color: 'var(--text-muted)' }}>
                              <ListTodo className="h-3.5 w-3.5 text-amber-400" />
                              {language === 'zh' ? '待办作业' : 'Due Soon'}
                            </span>
                          </div>
                          <div className="space-y-1.5">
                            {dueSoonAssignments.slice(0, 2).map(item => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => fillPrompt(
                                  language === 'zh'
                                    ? `帮我拆解一下「${item.title}」（${item.subject || '课程'}）的完成步骤和时间安排`
                                    : `Help me break down "${item.title}" (${item.subject || 'course'}) into actionable steps`
                                )}
                                className="ai-context-tile !min-h-0 !min-w-0 flex w-full flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors"
                              >
                                <span className="w-full truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {item.title}
                                </span>
                                <span className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                  {item.subject || (language === 'zh' ? '作业' : 'Assignment')}{item.deadline ? ` · ${item.deadline}` : ''}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <div>
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide" style={{ color: 'var(--text-muted)' }}>
                      <Sparkles className="h-3.5 w-3.5 text-theme-400" />
                      <span>{t('ai.quickActions')}</span>
                    </div>
                    <div className={isManager ? 'space-y-1.5' : 'grid grid-cols-2 gap-1.5'}>
                      {quickActions.map(action => (
                        <button
                          key={action.id || action.tKey || action.desktop}
                          type="button"
                          onClick={() => fillPrompt(getActionPrompt(action))}
                          className="ai-action-button !min-h-0 !min-w-0 flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition-colors"
                        >
                          <action.icon className="h-3.5 w-3.5 shrink-0 text-theme-400" />
                          <span className="truncate">{isManager ? getActionDesktopLabel(action) : getActionMobileLabel(action)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className="flex-1 overflow-y-auto scrollbar-hide px-2.5 py-3"
                  onScroll={() => sessionMenu && setSessionMenu(null)}
                >
                  {groupedSessions.map((group, gIdx) => (
                    <div key={group.key} className={gIdx > 0 ? 'mt-4' : ''}>
                      <div className="ai-session-group-label px-2.5 pb-1.5 pt-0.5 text-[11px] font-medium tracking-wide">
                        {groupLabels[group.key]}
                      </div>
                      <div className="space-y-0.5">
                        {group.sessions.map(sess => (
                          <SessionListItem
                            key={sess.id}
                            sess={sess}
                            isActive={sess.id === resolvedActiveSessionId}
                            isStreaming={loading && streamingSessionId === sess.id}
                            isTitling={titlingSessionIds.has(sess.id)}
                            isMenuOpen={sessionMenu?.sessionId === sess.id}
                            isRenaming={renamingSessionId === sess.id}
                            renameDraft={renameDraft}
                            renameInputRef={renameInputRef}
                            language={language}
                            onSelect={() => {
                              setActiveSessionId(sess.id)
                              setSessionMenu(null)
                            }}
                            onOpenMenu={(el, e) => openSessionMenu(sess.id, el, e)}
                            onRenameChange={setRenameDraft}
                            onRenameCommit={commitRenameSession}
                            onRenameCancel={cancelRenameSession}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          )}
        </div>
      </main>
    </>
  )
}

function getActionRoute(type, isManager = false) {
  if (!type) return null
  if (isManager) {
    if (type.includes('announcement')) return { path: '/manager/announcements', label: 'Announcements' }
    if (type.includes('preference') || type.includes('profile')) return { path: '/manager/settings', label: 'Settings' }
    return null
  }
  if (type.includes('class')) return { path: '/timetable', label: 'Timetable' }
  if (type.includes('exam_result')) return { path: '/results', label: 'Results' }
  if (type.includes('exam')) return { path: '/exams', label: 'Exams' }
  if (type.includes('assignment')) return { path: '/assignments', label: 'Assignments' }
  if (type.includes('reminder')) return { path: '/reminders', label: 'Reminders' }
  if (type.includes('exercise') || type.includes('diet') || type.includes('food')) return { path: '/health', label: 'Health' }
  if (type.includes('preference') || type.includes('profile')) return { path: '/settings', label: 'Settings' }
  return null
}

function Message({ msg, isManager, undoBusy, isPendingBusy, onConfirmPending, onDismissPending, onUndo, onNavigate }) {
  const isUser = msg.role === 'user'
  const executed = msg.actionMeta?.executed || []
  const pendingConfirm = msg.actionMeta?.pendingConfirm || []
  const hasUndoable = executed.some(item => !item.undone && !item.duplicate && ['add_class', 'add_exam', 'add_assignment', 'add_reminder', 'log_diet'].includes(item.type))
  const allUndone = executed.length > 0 && executed.every(item => item.undone)
  const routeInfo = executed.length > 0 ? getActionRoute(executed[0].type, isManager) : null
  const animClass = msg.fromStream ? '' : 'ai-message'

  return isUser ? (
    <div className={`${animClass} flex w-full min-w-0 justify-end`}>
      <div className="ai-user-bubble flex max-w-[85%] min-w-0 flex-col items-end break-words rounded-2xl rounded-br-md px-4 py-2.5 text-sm leading-relaxed text-white md:max-w-[72%] md:px-4 md:py-3">
        {msg.image && <img src={msg.image} alt="Student uploaded study notes or diagram" className="mb-2 max-h-64 rounded-xl object-contain" />}
        {msg.content && <span className="break-words whitespace-pre-wrap">{msg.content}</span>}
      </div>
    </div>
  ) : (
    <div className={`${animClass} flex w-full min-w-0 items-start gap-2.5`}>
      <div className="ai-avatar flex h-7 w-7 shrink-0 items-center justify-center rounded-full md:h-8 md:w-8">
        <Bot className="h-3.5 w-3.5 md:h-4 md:w-4" />
      </div>
      <div className={`ai-assistant-bubble min-w-0 max-w-[calc(100%-2.5rem)] overflow-hidden break-words rounded-2xl rounded-bl-md px-4 py-3 text-sm leading-relaxed md:max-w-[82%] md:px-5 md:py-4 ${
        msg.isError ? '!border-amber-500/30 !bg-amber-500/10' : ''
      }`}>
        {isWelcomeMessage(msg.content) ? <WelcomeContent content={msg.content} /> : <SafeMarkdown content={msg.content} />}

        {executed.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-1.5 font-medium text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {allUndone
                  ? 'Undone'
                  : executed.length === 1
                  ? executed[0].message
                  : `Synced ${executed.length} items to your account`}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {hasUndoable && onUndo && (
                <button
                  type="button"
                  disabled={undoBusy}
                  onClick={onUndo}
                  className="!min-h-0 !min-w-0 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-50"
                >
                  {undoBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" />}
                  <span>Undo</span>
                </button>
              )}
              {routeInfo && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate(routeInfo.path)}
                  className="!min-h-0 !min-w-0 inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 text-[11px] font-medium text-emerald-200 transition-colors hover:bg-emerald-500/30"
                >
                  <span>{routeInfo.label}</span>
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {pendingConfirm.length > 0 && (
          <div className="mt-3 space-y-2">
            {pendingConfirm.map((item, pIdx) => {
              const busy = isPendingBusy?.(pIdx) || false
              return (
                <div key={pIdx} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs">
                  <div className="flex min-w-0 items-center gap-2 font-medium text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    <span className="truncate">{item.message}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onDismissPending?.(pIdx)}
                      className="!min-h-0 !min-w-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onConfirmPending?.(pIdx)}
                      className="!min-h-0 !min-w-0 inline-flex items-center gap-1 rounded-lg bg-rose-500/80 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-50"
                    >
                      {busy && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>Confirm Delete</span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function SafeMarkdown({ content = '' }) {
  try {
    const cleanContent = stripActionTags(content || '')
    const html = markdownToHtml(cleanContent)
    return <div className="ai-formatted-content w-full min-w-0 overflow-x-auto" dangerouslySetInnerHTML={{ __html: html }} />
  } catch (err) {
    console.warn('SafeMarkdown fallback caught error:', err)
    return <div className="ai-formatted-content whitespace-pre-wrap">{stripActionTags(content || '')}</div>
  }
}

function WelcomeContent({ content }) {
  return content.split('\n\n').map((part, i) => {
    if (part.startsWith('Note:')) {
      return <div key={i} className="mt-3 rounded-xl border border-yellow-500/20 bg-yellow-500/10 px-3 py-2 text-xs leading-relaxed text-yellow-200/90">{part}</div>
    }
    return <p key={i} className="mb-2 last:mb-0">{part}</p>
  })
}

function StreamingMessage({ content = '' }) {
  const cleanLive = stripStreamingActionTags(content)
  return (
    <div className="flex w-full min-w-0 items-start gap-2.5">
      <div className="ai-avatar flex h-7 w-7 shrink-0 items-center justify-center rounded-full md:h-8 md:w-8">
        <Bot className="h-3.5 w-3.5 md:h-4 md:w-4" />
      </div>
      <div className="ai-assistant-bubble min-w-0 max-w-[calc(100%-2.5rem)] overflow-hidden break-words rounded-2xl rounded-bl-md px-4 py-3 text-sm leading-relaxed md:max-w-[82%] md:px-5 md:py-4">
        {cleanLive ? (
          <SafeMarkdown content={cleanLive} />
        ) : (
          <div className="flex items-center gap-1.5 py-1">
            <span className="typing-dot h-2 w-2 rounded-full bg-purple-400" />
            <span className="typing-dot h-2 w-2 rounded-full bg-purple-400" />
            <span className="typing-dot h-2 w-2 rounded-full bg-purple-400" />
          </div>
        )}
        <span className="ml-1 inline-block h-3.5 w-1.5 animate-pulse rounded-sm bg-theme-400 align-middle" />
      </div>
    </div>
  )
}

function TypingIndicator() {
  return (
    <div className="ai-message flex items-start gap-2.5">
      <div className="ai-avatar flex h-8 w-8 shrink-0 items-center justify-center rounded-full"><Bot className="h-4 w-4" /></div>
      <div className="ai-assistant-bubble flex w-fit items-center gap-1.5 rounded-2xl rounded-bl-md px-4 py-4">
        <span className="typing-dot h-2 w-2 rounded-full bg-purple-400" />
        <span className="typing-dot h-2 w-2 rounded-full bg-purple-400" />
        <span className="typing-dot h-2 w-2 rounded-full bg-purple-400" />
      </div>
    </div>
  )
}

function SessionListItem({
  sess,
  isActive,
  isStreaming,
  isTitling,
  isMenuOpen,
  isRenaming,
  renameDraft,
  renameInputRef,
  language,
  alwaysShowMenuTrigger = false,
  mobileTouch = false,
  onSelect,
  onOpenMenu,
  onRenameChange,
  onRenameCommit,
  onRenameCancel
}) {
  if (isRenaming) {
    return (
      <div className={`ai-session-item is-active flex items-center gap-1.5 ${mobileTouch ? 'rounded-xl px-2.5 py-2' : 'rounded-lg px-2 py-1.5'}`}>
        <input
          ref={renameInputRef}
          type="text"
          value={renameDraft}
          maxLength={60}
          onChange={e => onRenameChange(e.target.value)}
          onBlur={onRenameCommit}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent?.isComposing && e.keyCode !== 229) {
              e.preventDefault()
              onRenameCommit()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              onRenameCancel()
            }
          }}
          aria-label={language === 'zh' ? '重命名对话' : 'Rename conversation'}
          className={`min-w-0 flex-1 border border-theme-400/60 bg-black/15 leading-snug outline-none focus:border-theme-400 ${
            mobileTouch ? 'rounded-lg px-3 py-2 text-base' : 'rounded-md px-2 py-1 text-[13px]'
          }`}
          style={{ color: 'var(--text-primary)', fontSize: mobileTouch ? '16px' : '13px' }}
        />
        <button
          type="button"
          onMouseDown={e => e.preventDefault()}
          onClick={onRenameCommit}
          aria-label={language === 'zh' ? '保存标题' : 'Save title'}
          className={`!min-h-0 !min-w-0 flex shrink-0 items-center justify-center rounded-lg text-emerald-400 transition-colors hover:bg-emerald-500/15 ${
            mobileTouch ? 'h-9 w-9' : 'h-6 w-6 rounded-md'
          }`}
        >
          <Check className={mobileTouch ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
        </button>
        <button
          type="button"
          onMouseDown={e => e.preventDefault()}
          onClick={onRenameCancel}
          aria-label={language === 'zh' ? '取消重命名' : 'Cancel rename'}
          className={`!min-h-0 !min-w-0 flex shrink-0 items-center justify-center rounded-lg opacity-70 transition-colors hover:bg-white/10 hover:opacity-100 ${
            mobileTouch ? 'h-9 w-9' : 'h-6 w-6 rounded-md'
          }`}
        >
          <X className={mobileTouch ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
        </button>
      </div>
    )
  }

  return (
    <div
      className={`ai-session-item group relative flex items-center transition-colors ${
        mobileTouch ? 'rounded-xl' : 'rounded-lg'
      } ${isActive ? 'is-active' : ''} ${isMenuOpen ? 'is-menu-open' : ''}`}
    >
      <button
        type="button"
        onClick={onSelect}
        title={sess.title}
        className={`!min-h-0 !min-w-0 flex min-w-0 flex-1 flex-col items-start text-left ${
          mobileTouch
            ? 'rounded-xl px-3.5 py-3.5 pr-12'
            : `rounded-lg px-2.5 py-2 ${alwaysShowMenuTrigger ? 'pr-9' : ''}`
        }`}
      >
        <div className="flex w-full min-w-0 items-center gap-2">
          <span
            className={`block min-w-0 flex-1 truncate leading-snug ${
              mobileTouch ? 'text-[15px]' : 'text-[13px]'
            } ${isActive ? 'font-medium' : 'font-normal'}`}
          >
            {sess.title}
          </span>
          {(isStreaming || isTitling) && (
            <Loader2 className={`shrink-0 animate-spin text-theme-400 ${mobileTouch ? 'h-4 w-4' : 'h-3 w-3'}`} />
          )}
        </div>
        {sess.subject && sess.subject !== sess.title && (
          <span className={`mt-0.5 block max-w-full truncate font-medium text-theme-400 ${mobileTouch ? 'text-xs' : 'text-[10px]'}`}>
            {sess.subject}
          </span>
        )}
      </button>

      <div
        className={
          alwaysShowMenuTrigger
            ? `absolute inset-y-0 flex items-center ${mobileTouch ? 'right-1.5' : 'right-1'}`
            : `ai-session-action-veil absolute inset-y-0 right-0 flex items-center rounded-r-lg pl-5 pr-1 transition-opacity ${
                isMenuOpen
                  ? 'pointer-events-auto opacity-100'
                  : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100'
              }`
        }
      >
        <button
          type="button"
          onClick={e => onOpenMenu(e.currentTarget, e)}
          aria-label={language === 'zh' ? `更多操作：${sess.title}` : `More options for ${sess.title}`}
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
          className={`!min-h-0 !min-w-0 flex items-center justify-center transition-colors hover:bg-white/10 ${
            mobileTouch
              ? 'h-10 w-10 rounded-xl opacity-75 hover:opacity-100'
              : `h-7 w-7 rounded-md ${alwaysShowMenuTrigger ? 'opacity-65 hover:opacity-100' : 'opacity-80 hover:opacity-100'}`
          }`}
        >
          <MoreHorizontal className={mobileTouch ? 'h-5 w-5' : 'h-4 w-4'} />
        </button>
      </div>
    </div>
  )
}
