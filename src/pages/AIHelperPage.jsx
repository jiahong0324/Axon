import {
  ArrowUp,
  Bot,
  Brain,
  CalendarClock,
  Code2,
  FileText,
  HelpCircle,
  Languages,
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
  MessageSquare,
  PanelLeftOpen
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { buildUserContext } from '../lib/buildUserContext'
import { askGroqStream, analyzeImageWithGroq, transcribeAudioWithGroq } from '../lib/groq'
import { parseAndExecuteActions, executeAccountAction, undoAccountAction, stripActionTags } from '../lib/accountActions'
import { markdownToHtml } from '../lib/markdown'
import { useLanguage } from '../components/LanguageProvider'
import { useToast } from '../components/Toast'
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

const studentWelcome = {
  role: 'assistant',
  content: `Selamat datang! I am Axon, your AI Study Helper.

Ask me anything or let me manage your account — record exams, add assignments, schedule classes, log workouts (+XP), or explain concepts!

Note: I have secure access to your database (timetable, exams, assignments & CGPA) to give you personalized help!`,
  timestamp: new Date()
}

const managerWelcome = {
  role: 'assistant',
  content: `Welcome to the Manager AI Control Center!

I have secure access to your university database. Ask me about student profiles, check-in activity, feedback tickets, announcements, exams, or performance reports!`,
  timestamp: new Date()
}

function safelyPersistChat(key, chatMessages) {
  try {
    localStorage.setItem(key, JSON.stringify(chatMessages))
  } catch (err) {
    console.warn('LocalStorage quota limit reached, pruning images from older messages:', err)
    try {
      // Keep image only on the last 2 messages, prune older images
      const pruned = chatMessages.map((m, idx) => {
        if (idx < chatMessages.length - 2 && m.image) {
          return { ...m, image: undefined }
        }
        return m
      })
      localStorage.setItem(key, JSON.stringify(pruned))
    } catch (e2) {
      try {
        const textOnly = chatMessages.map(m => ({ ...m, image: undefined }))
        localStorage.setItem(key, JSON.stringify(textOnly))
      } catch (e3) {}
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

function loadInitialSessions(sessionsKey, legacyChatKey, welcomeMsg) {
  try {
    const raw = JSON.parse(localStorage.getItem(sessionsKey) || 'null')
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map(s => ({
        ...s,
        messages: Array.isArray(s.messages) && s.messages.length > 0
          ? s.messages.map(m => isWelcomeMessage(m.content) ? { ...m, content: welcomeMsg.content } : m)
          : [welcomeMsg]
      }))
    }
  } catch (e) {
    console.warn('Failed to parse AI sessions:', e)
  }

  let legacyMessages = [welcomeMsg]
  try {
    const saved = JSON.parse(localStorage.getItem(legacyChatKey) || '[]')
    if (Array.isArray(saved) && saved.length > 0) {
      legacyMessages = saved.map(m => isWelcomeMessage(m.content) ? { ...m, content: welcomeMsg.content } : m)
    }
  } catch (_) {}

  return [createSessionObject(welcomeMsg, { id: 'default', title: 'General Chat', messages: legacyMessages })]
}

function safelyPersistSessions(sessionsKey, sessions) {
  try {
    localStorage.setItem(sessionsKey, JSON.stringify(sessions))
  } catch (err) {
    try {
      const pruned = sessions.map((s, sIdx) => ({
        ...s,
        messages: (s.messages || []).map((m, idx, arr) =>
          (sIdx === 0 && idx >= arr.length - 2) ? m : { ...m, image: undefined }
        )
      }))
      localStorage.setItem(sessionsKey, JSON.stringify(pruned))
    } catch (_) {
      try {
        const textOnly = sessions.map(s => ({
          ...s,
          messages: (s.messages || []).map(m => ({ ...m, image: undefined }))
        }))
        localStorage.setItem(sessionsKey, JSON.stringify(textOnly))
      } catch (_) {}
    }
  }
}

function deriveSessionTitle(text = '', fallback = 'New Chat') {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  if (!clean) return fallback
  return clean.length > 34 ? `${clean.slice(0, 34)}…` : clean
}

export default function AIHelperPage({ role = 'student' }) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isManager = role === 'manager'
  const welcomeMessage = isManager ? managerWelcome : studentWelcome
  const quickActions = isManager ? managerActions : studentActions
  const { t, language } = useLanguage()
  const { showToast } = useToast()

  const legacyChatKey = isManager ? 'aiManagerChat' : 'aiChat'
  const sessionsKey = isManager ? 'axon_ai_manager_sessions_v1' : 'axon_ai_sessions_v1'

  const [sessions, setSessions] = useState(() => loadInitialSessions(sessionsKey, legacyChatKey, welcomeMessage))
  const [activeSessionId, setActiveSessionId] = useState(() => {
    const initial = loadInitialSessions(sessionsKey, legacyChatKey, welcomeMessage)
    return initial[0]?.id || 'default'
  })
  const [sessionsDrawerOpen, setSessionsDrawerOpen] = useState(false)
  const [sidebarTab, setSidebarTab] = useState('chats')

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0]
  const messages = activeSession?.messages || [welcomeMessage]
  const activeSessionIdRef = useRef(activeSessionId)

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId
  }, [activeSessionId])

  const setMessages = (updater) => {
    const targetId = activeSessionIdRef.current
    setSessions(prev => prev.map(sess => {
      if (sess.id !== targetId) return sess
      const nextMsgs = typeof updater === 'function' ? updater(sess.messages || [welcomeMessage]) : updater
      return {
        ...sess,
        updatedAt: new Date().toISOString(),
        messages: nextMsgs
      }
    }))
  }

  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [streamingContent, setStreamingContent] = useState('')
  const [focused, setFocused] = useState(false)
  const [selectedImage, setSelectedImage] = useState(null)
  const [syncingCloud, setSyncingCloud] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const textareaRef = useRef(null)
  const fileInputRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const audioChunksRef = useRef([])
  const blurTimeoutRef = useRef(null)
  const loadingRef = useRef(false)

  useEffect(() => {
    loadingRef.current = loading
  }, [loading])

  useEffect(() => {
    return () => {
      if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      const newHeight = Math.max(42, Math.min(textareaRef.current.scrollHeight, 128))
      textareaRef.current.style.height = `${newHeight}px`
      textareaRef.current.style.overflowY = textareaRef.current.scrollHeight > 128 ? 'auto' : 'hidden'
    }
  }, [input])

  useEffect(() => {
    syncAIChatWithSupabase()

    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        syncAIChatWithSupabase()
      }
    })

    function handleAutoRefresh() {
      if (document.visibilityState === 'visible' && !loadingRef.current) {
        syncAIChatWithSupabase()
      }
    }

    window.addEventListener('visibilitychange', handleAutoRefresh)
    window.addEventListener('focus', handleAutoRefresh)

    const channel = supabase
      .channel('ai-chat-auto-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'student_ai_chats' }, () => {
        syncAIChatWithSupabase()
      })
      .subscribe()

    return () => {
      authSub?.subscription?.unsubscribe()
      window.removeEventListener('visibilitychange', handleAutoRefresh)
      window.removeEventListener('focus', handleAutoRefresh)
      supabase.removeChannel(channel)
    }
  }, [isManager])

  useEffect(() => {
    const subjectParam = (searchParams.get('subject') || '').trim()
    const promptParam = (searchParams.get('prompt') || '').trim()
    if (!subjectParam && !promptParam) return

    if (subjectParam) {
      setSessions(prev => {
        const existing = prev.find(s => (s.subject || '').toLowerCase() === subjectParam.toLowerCase())
        if (existing) {
          setActiveSessionId(existing.id)
          return prev
        }
        const created = createSessionObject(welcomeMessage, {
          title: subjectParam,
          subject: subjectParam
        })
        setActiveSessionId(created.id)
        return [created, ...prev]
      })
    }
    if (promptParam) {
      setInput(promptParam)
      requestAnimationFrame(() => textareaRef.current?.focus())
    }
    setSearchParams({}, { replace: true })
  }, [searchParams])

  function createNewSession(subject = '') {
    const cleanSubject = String(subject || '').trim()
    const created = createSessionObject(welcomeMessage, {
      title: cleanSubject || (language === 'zh' ? '新对话' : 'New Chat'),
      subject: cleanSubject
    })
    setSessions(prev => [created, ...prev])
    setActiveSessionId(created.id)
    setSessionsDrawerOpen(false)
    requestAnimationFrame(() => textareaRef.current?.focus())
  }

  function deleteSession(sessionId, e) {
    e?.stopPropagation()
    setSessions(prev => {
      const remaining = prev.filter(s => s.id !== sessionId)
      if (remaining.length === 0) {
        const fresh = createSessionObject(welcomeMessage, { id: 'default', title: 'General Chat' })
        setActiveSessionId(fresh.id)
        return [fresh]
      }
      if (activeSessionId === sessionId) {
        setActiveSessionId(remaining[0].id)
      }
      return remaining
    })
  }

  async function syncAIChatWithSupabase() {
    try {
      setSyncingCloud(true)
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
          role: m.role,
          content: isWelcomeMessage(m.content) ? welcomeMessage.content : m.content,
          image: m.image || undefined,
          timestamp: new Date(m.created_at)
        }))
        setSessions(prev => {
          const hasDefault = prev.some(s => s.id === 'default')
          if (!hasDefault) return prev
          return prev.map(s => s.id === 'default' ? { ...s, messages: formatted } : s)
        })
        safelyPersistChat(legacyChatKey, formatted)
      } else {
        // If cloud is empty or missing records, sync localStorage + legacy metadata chat history to cloud
        const localSaved = JSON.parse(localStorage.getItem(legacyChatKey) || '[]')
        const legacyMeta = !isManager && Array.isArray(user.user_metadata?.axon_ai_chats) ? user.user_metadata.axon_ai_chats : []
        const combinedSource = localSaved.filter(m => m.content && !isWelcomeMessage(m.content)).length > 0 ? localSaved : legacyMeta
        const toUpload = combinedSource.filter(m => m?.content && !isWelcomeMessage(m.content)).map(m => ({
          user_id: user.id,
          role: m.role,
          content: (m.content && m.content.trim()) || (m.image ? '[Attached Study Image / Diagram]' : '[Message]'),
          image: m.image || null,
          is_manager: isManager
        }))
        if (toUpload.length > 0) {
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
    } finally {
      setSyncingCloud(false)
    }
  }

  async function saveMessageToCloud(msg) {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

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
        console.warn('Insert with image failed, falling back to text query record:', error.message)
        await supabase.from('student_ai_chats').insert({ ...payload, image: null })
      }
    } catch (e) {
      console.warn('saveMessageToCloud caught exception:', e)
    }
  }

  async function clearChatHistory() {
    const isDefault = activeSessionId === 'default'
    const confirmMsg = language === 'zh'
      ? (isDefault ? '确定要清空当前对话的聊天记录吗？' : '确定要清空当前话题的聊天记录吗？')
      : 'Clear messages in this conversation?'
    if (!window.confirm(confirmMsg)) return

    setMessages([welcomeMessage])
    if (isDefault) {
      safelyPersistChat(legacyChatKey, [welcomeMessage])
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
      } catch (e) {}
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

        // Storage thumbnail (640px @ 0.75) ensuring clear chat display while keeping localStorage lightweight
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
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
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
              } catch (err) {
                showToast(t('ai.voiceError') || 'Could not transcribe voice.', 'error')
              } finally {
                setIsTranscribing(false)
              }
            } else {
              setIsTranscribing(false)
            }
          }
          reader.readAsDataURL(audioBlob)
        } catch (e) {
          setIsTranscribing(false)
        }
      }

      mediaRecorder.start()
      setIsRecording(true)
    } catch (err) {
      showToast(t('ai.voiceError') || 'Microphone access denied or unavailable.', 'error')
    }
  }

  function stopVoiceRecording() {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
    }
  }

  useEffect(() => {
    safelyPersistSessions(sessionsKey, sessions)
    const def = sessions.find(s => s.id === 'default')
    if (def) safelyPersistChat(legacyChatKey, def.messages || [welcomeMessage])
  }, [sessions, sessionsKey, legacyChatKey])

  useEffect(() => {
    if (focused) {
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
    // Delay unfocus layout changes slightly so tapping Send/Upload/Mic on mobile
    // fires onClick before the composer shifts position.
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

    if (ta) {
      ta.blur()
    }

    const safeUserText = userText || (imgData ? '[Attached Study Image / Diagram]' : '[Message]')
    const newMsg = {
      role: 'user',
      content: safeUserText,
      timestamp: new Date(),
      image: imgData ? (imgData.url || imgData.storageThumbnail) : undefined,
      storageImage: imgData ? imgData.storageThumbnail : undefined
    }

    const targetSessionId = activeSessionId
    const isGenericTitle = !activeSession?.subject && ['General Chat', 'New Chat', '新对话'].includes(activeSession?.title)
    if (isGenericTitle && userText) {
      const nextTitle = deriveSessionTitle(userText)
      setSessions(prev => prev.map(s => s.id === targetSessionId ? { ...s, title: nextTitle } : s))
    }

    const historySnapshot = messages
    setMessages(prev => [...prev, newMsg])
    saveMessageToCloud(newMsg)
    setLoading(true)
    setStreamingContent('')

    try {
      let answer = ''
      const baseContext = await buildUserContext()
      const subjectContext = activeSession?.subject
        ? `\n\n=== ACTIVE CHAT TOPIC ===\nFocus this conversation on subject/topic: ${activeSession.subject}\n`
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
        })
      }
      setStreamingContent('')

      // Execute autonomous account actions requested by user (hold destructive delete_* for confirmation)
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
          showToast('Please confirm the delete action below.', 'info')
        }
      }

      const assistantMsg = {
        role: 'assistant',
        content: answer,
        timestamp: new Date(),
        ...(executed.length > 0 || pendingConfirm.length > 0
          ? { actionMeta: { executed, pendingConfirm } }
          : {})
      }
      setMessages(prev => [...prev, assistantMsg])
      saveMessageToCloud(assistantMsg)
    } catch (err) {
      console.warn('AI Helper chat error:', err)
      const friendlyNotice = t('ai.memoryLimitReached') || (
        language === 'zh'
          ? '可以先尝试点击右上角的 **垃圾桶图标 🗑️（清空聊天）** 释放记忆试试～\n\n如果清空后还是不能用，非常抱歉！🥹 因为 Axon 是一款完全免费向大家开放的学习平台，我们能提供的免费 AI 算力与请求额度确实有限。如果遇到使用高峰导致限额，请**稍等 3～5 分钟**后再试，非常感谢你的包容与体谅！✨'
          : "You can try tapping the **trash icon 🗑️ (Clear chat)** in the top right corner to reset my memory~\n\nIf it still doesn't work, we're really sorry! 🥹 Since Axon is a completely free study companion, our free AI computing resources and rate limits are limited. If peak usage limit has been reached, please **wait 3–5 minutes** and try again. Thank you so much for your kind patience and understanding! ✨"
      )
      const assistantMsg = { role: 'assistant', content: friendlyNotice, timestamp: new Date() }
      setMessages(prev => [...prev, assistantMsg])
      saveMessageToCloud(assistantMsg)
    } finally {
      setStreamingContent('')
      setLoading(false)
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing && e.keyCode !== 229) {
      e.preventDefault()
      sendMessage()
    }
  }

  async function handleConfirmPendingAction(msgIndex, pendingIndex) {
    const targetMsg = messages[msgIndex]
    const pendingItem = targetMsg?.actionMeta?.pendingConfirm?.[pendingIndex]
    if (!pendingItem?.action) return

    const { data: { user: currentUser } } = await supabase.auth.getUser()
    const res = await executeAccountAction(pendingItem.action, currentUser)
    if (res.success) {
      showToast(res.message || 'Action completed', 'success')
      setMessages(prev => prev.map((m, idx) => {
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
  }

  function handleDismissPendingAction(msgIndex, pendingIndex) {
    setMessages(prev => prev.map((m, idx) => {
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

  async function handleUndoExecutedActions(msgIndex) {
    const targetMsg = messages[msgIndex]
    const executed = targetMsg?.actionMeta?.executed || []
    const undoable = executed.filter(item => !item.undone && !item.duplicate && ['add_class', 'add_exam', 'add_assignment', 'add_reminder', 'log_diet'].includes(item.type))
    if (undoable.length === 0) return

    const { data: { user: currentUser } } = await supabase.auth.getUser()
    let undoneCount = 0
    for (const item of undoable) {
      const res = await undoAccountAction(item, currentUser)
      if (res.success) undoneCount++
    }
    if (undoneCount > 0) {
      showToast(`Undid ${undoneCount} action${undoneCount > 1 ? 's' : ''}.`, 'success')
      setMessages(prev => prev.map((m, idx) => {
        if (idx !== msgIndex || !m.actionMeta) return m
        return {
          ...m,
          actionMeta: {
            ...m.actionMeta,
            executed: (m.actionMeta.executed || []).map(item =>
              undoable.includes(item) ? { ...item, undone: true } : item
            )
          }
        }
      }))
    } else {
      showToast('Could not undo action.', 'error')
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

  return (
    <>
      <SEO title="AI Helper | Axon" description="Get instant answers, concept explanations, and revision schedules from your personal AI academic tutor." />
      <main className="ai-helper-shell scrollbar-hide flex h-full flex-1 flex-col overflow-hidden pt-safe md:h-full md:flex-row md:gap-5 md:overflow-hidden md:p-6" style={{ background: 'var(--bg-primary)' }}>
      <aside className="ai-helper-panel card hidden w-68 shrink-0 md:flex md:flex-col md:h-full md:overflow-hidden">
        <div className="mb-3 flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
          <button
            type="button"
            onClick={() => setSidebarTab('chats')}
            className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${sidebarTab === 'chats' ? 'bg-theme-500 text-white' : 'text-slate-400 hover:text-white'}`}
          >
            {language === 'zh' ? '对话列表' : 'Chats'} ({sessions.length})
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab('actions')}
            className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${sidebarTab === 'actions' ? 'bg-theme-500 text-white' : 'text-slate-400 hover:text-white'}`}
          >
            {t('ai.quickActions')}
          </button>
        </div>

        {sidebarTab === 'chats' ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <button
              type="button"
              onClick={() => createNewSession()}
              className="btn-primary mb-3 w-full justify-center py-2 text-xs"
            >
              <MessageSquarePlus className="h-4 w-4" />
              <span>{language === 'zh' ? '新建对话' : 'New Chat'}</span>
            </button>
            <div className="flex-1 space-y-1.5 overflow-y-auto scrollbar-hide pr-0.5">
              {sessions.map(sess => {
                const isActive = sess.id === activeSession?.id
                return (
                  <div
                    key={sess.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveSessionId(sess.id)}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setActiveSessionId(sess.id) }}
                    className={`group flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition-all cursor-pointer ${
                      isActive
                        ? 'border-theme-500/40 bg-theme-500/15 text-white'
                        : 'border-transparent bg-white/[0.02] text-slate-300 hover:border-white/10 hover:bg-white/5'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 text-theme-400" />
                        <p className="truncate font-medium">{sess.title}</p>
                      </div>
                      {sess.subject && (
                        <span className="mt-1 inline-block rounded-md bg-theme-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-theme-300">
                          {sess.subject}
                        </span>
                      )}
                    </div>
                    {sessions.length > 1 && (
                      <button
                        type="button"
                        onClick={e => deleteSession(sess.id, e)}
                        aria-label={`Delete conversation ${sess.title}`}
                        className="opacity-0 group-hover:opacity-100 rounded-lg p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 transition-all"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="flex-1 space-y-2 overflow-y-auto scrollbar-hide">
            {quickActions.map(action => (
              <button
                key={action.id || action.tKey || action.desktop}
                className="ai-action-button btn-ghost w-full justify-start text-left text-sm"
                onClick={() => fillPrompt(getActionPrompt(action))}
              >
                <action.icon className="h-4 w-4 text-theme-300" />
                <span>{getActionDesktopLabel(action)}</span>
              </button>
            ))}
          </div>
        )}
      </aside>

      <section
        className={`ai-chatbox relative flex min-h-0 flex-1 flex-col overflow-hidden md:card md:p-0 ${isDragging ? 'ring-2 ring-theme-400/70' : ''}`}
        onPaste={handlePaste}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <header className="ai-chat-header flex shrink-0 items-center justify-between border-b px-4 py-3 md:px-5 md:py-4" style={{ borderColor: 'var(--border)' }}>
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-theme-500 to-purple-600 text-white shadow-lg shadow-theme-500/20">
              <Bot className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate font-heading text-base font-bold md:text-xl">{t('ai.title')}</h1>
              <p className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>{t('ai.subtitle')}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="md:hidden min-h-0 min-w-0 rounded-xl p-2 text-sm text-slate-300 transition-colors hover:bg-white/5"
              onClick={() => setSessionsDrawerOpen(true)}
              aria-label="Open conversations"
              title="Conversations"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="min-h-0 min-w-0 rounded-xl p-2 text-sm text-theme-300 transition-colors hover:bg-theme-500/15"
              onClick={() => createNewSession()}
              aria-label="New chat"
              title={language === 'zh' ? '新建对话' : 'New chat'}
            >
              <MessageSquarePlus className="h-4 w-4" />
            </button>
            <button className="ai-clear-button min-h-0 min-w-0 rounded-xl p-2 text-sm transition-colors hover:bg-white/5" style={{ color: 'var(--text-muted)' }} onClick={clearChatHistory} aria-label="Clear chat" title="Clear chat history">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </header>

        {sessionsDrawerOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm md:hidden" onClick={() => setSessionsDrawerOpen(false)}>
            <div className="absolute inset-x-0 bottom-0 max-h-[70vh] rounded-t-2xl border-t border-white/10 bg-[#0F172A] p-4 pb-safe flex flex-col" onClick={e => e.stopPropagation()}>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-heading text-sm font-bold text-white">{language === 'zh' ? '对话列表' : 'Conversations'}</h3>
                <button type="button" onClick={() => setSessionsDrawerOpen(false)} aria-label="Close conversations" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <button type="button" onClick={() => createNewSession()} className="btn-primary mb-3 w-full justify-center py-2 text-xs">
                <MessageSquarePlus className="h-4 w-4" />
                <span>{language === 'zh' ? '新建对话' : 'New Chat'}</span>
              </button>
              <div className="flex-1 space-y-1.5 overflow-y-auto">
                {sessions.map(sess => (
                  <div
                    key={sess.id}
                    onClick={() => { setActiveSessionId(sess.id); setSessionsDrawerOpen(false) }}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                      sess.id === activeSession?.id ? 'border-theme-500/40 bg-theme-500/15 text-white' : 'border-white/5 bg-white/[0.02] text-slate-300'
                    }`}
                  >
                    <span className="truncate font-medium">{sess.title}</span>
                    {sessions.length > 1 && (
                      <button type="button" onClick={e => deleteSession(sess.id, e)} aria-label={`Delete ${sess.title}`} className="rounded-lg p-1 text-slate-400 hover:text-rose-300">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="ai-message-list dd-privacy-mask scrollbar-hide flex min-h-0 flex-1 flex-col-reverse gap-3 overflow-y-auto overflow-x-hidden overscroll-contain px-3 py-3.5 md:px-5 md:py-5">
          <div className="flex-1" />
          {loading && (streamingContent ? <StreamingMessage content={streamingContent} /> : <TypingIndicator />)}
          {[...messages].reverse().map((msg, i) => {
            const msgIndex = messages.length - 1 - i
            return (
              <Message
                key={`msg-${msgIndex}`}
                msg={msg}
                onConfirmPending={pIdx => handleConfirmPendingAction(msgIndex, pIdx)}
                onDismissPending={pIdx => handleDismissPendingAction(msgIndex, pIdx)}
                onUndo={() => handleUndoExecutedActions(msgIndex)}
                onNavigate={path => navigate(path)}
              />
            )
          })}
        </div>

        <div className="ai-composer-wrap shrink-0 border-t backdrop-blur-xl md:border-0" style={{ borderColor: 'var(--border)' }}>
          {!focused && (
            <div className="ai-chip-rail scrollbar-hide overflow-x-auto px-4 pb-2 pt-3 md:hidden">
              <div className="flex w-max gap-2">
                {quickActions.map(action => (
                  <button
                    key={action.id || action.tKey || action.mobile}
                    onClick={() => fillPrompt(getActionPrompt(action))}
                    className="ai-action-chip flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors"
                    style={{ minHeight: '34px', minWidth: 'auto' }}
                  >
                    <action.icon className="h-3.5 w-3.5" />
                    <span>{getActionMobileLabel(action)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className={`ai-composer transition-all duration-300 ease-out px-4 md:p-3 ${
            focused ? 'pb-[calc(10px+env(safe-area-inset-bottom))] pt-1' : 'pb-[calc(82px+env(safe-area-inset-bottom))] pt-1 md:pb-3'
          }`}>
            {selectedImage && (
              <div className="mb-2 relative h-16 w-16 overflow-hidden rounded-lg border border-white/20 shadow-md">
                <img src={selectedImage.url} alt={selectedImage.file?.name ? `Study document preview: ${selectedImage.file.name}` : "Study document or notes preview"} className="h-full w-full object-cover" />
                <button 
                  onClick={removeImage} 
                  className="absolute right-1 top-1 flex h-5 w-5 min-h-[20px] min-w-[20px] shrink-0 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-md transition-colors hover:bg-black"
                  style={{ padding: 0 }}
                >
                  <X className="h-3 w-3 shrink-0" />
                </button>
              </div>
            )}
            {isRecording && (
              <div className="mb-2 flex items-center justify-between rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 shadow-sm animate-pulse">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-ping" />
                  <span>{t('ai.voiceListening')}</span>
                </div>
                <button
                  type="button"
                  onClick={stopVoiceRecording}
                  className="rounded-lg bg-red-500 px-2.5 py-1 text-white hover:bg-red-600 transition-colors"
                >
                  Stop
                </button>
              </div>
            )}
            {isTranscribing && (
              <div className="mb-2 flex items-center gap-2 rounded-xl border border-purple-500/30 bg-purple-500/10 px-3.5 py-2 text-xs font-medium text-purple-300 shadow-sm">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-purple-400" />
                <span>{t('ai.voiceTranscribing')}</span>
              </div>
            )}
            <div className={`ai-input-frame flex items-end gap-2 rounded-[1.35rem] border p-1.5 transition-all duration-300 ${
              focused ? 'is-focused' : ''
            }`}>
              <button
                type="button"
                className="mb-1 ml-1 flex h-8 w-8 min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                onClick={() => fileInputRef.current?.click()}
                onPointerDown={e => e.preventDefault()}
                onMouseDown={e => e.preventDefault()}
                title="Upload Image"
              >
                <ImagePlus className="h-4 w-4 shrink-0" />
              </button>
              <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleImageSelect} />
              
              <textarea
                ref={textareaRef}
                className="scrollbar-hide flex-1 resize-none border-0 bg-transparent px-1 py-2.5 text-base outline-none shadow-none transition-colors duration-200 focus:border-0 focus:ring-0 focus:shadow-none"
                style={{ color: 'var(--text-primary)', maxHeight: '128px', height: '42px' }}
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
                className={`mb-1 mr-0.5 flex h-9 w-9 min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-xl transition-all duration-200 ${
                  isRecording
                    ? 'bg-red-500 text-white shadow-lg shadow-red-500/40 animate-pulse'
                    : isTranscribing
                    ? 'text-purple-400 bg-purple-500/10'
                    : 'text-slate-400 hover:bg-white/10 hover:text-white'
                }`}
                onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
                onPointerDown={e => e.preventDefault()}
                onMouseDown={e => e.preventDefault()}
                disabled={isTranscribing || loading}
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
              <button
                type="button"
                className="ai-send-button flex h-11 min-h-[44px] w-11 min-w-[44px] shrink-0 items-center justify-center rounded-2xl text-white transition-all disabled:opacity-40"
                disabled={loading || (!input.trim() && !selectedImage)}
                onClick={sendMessage}
                onPointerDown={e => e.preventDefault()}
                onMouseDown={e => e.preventDefault()}
                aria-label="Send message"
              >
                <ArrowUp className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  </>
  )
}

function getActionRoute(type) {
  if (!type) return null
  if (type.includes('class')) return { path: '/timetable', label: 'Timetable' }
  if (type.includes('exam_result')) return { path: '/results', label: 'Results' }
  if (type.includes('exam')) return { path: '/exams', label: 'Exams' }
  if (type.includes('assignment')) return { path: '/assignments', label: 'Assignments' }
  if (type.includes('reminder')) return { path: '/reminders', label: 'Reminders' }
  if (type.includes('exercise') || type.includes('diet') || type.includes('food')) return { path: '/health', label: 'Health' }
  if (type.includes('preference') || type.includes('profile')) return { path: '/settings', label: 'Settings' }
  return null
}

function Message({ msg, onConfirmPending, onDismissPending, onUndo, onNavigate }) {
  const isUser = msg.role === 'user'
  const executed = msg.actionMeta?.executed || []
  const pendingConfirm = msg.actionMeta?.pendingConfirm || []
  const hasUndoable = executed.some(item => !item.undone && !item.duplicate && ['add_class', 'add_exam', 'add_assignment', 'add_reminder', 'log_diet'].includes(item.type))
  const allUndone = executed.length > 0 && executed.every(item => item.undone)
  const routeInfo = executed.length > 0 ? getActionRoute(executed[0].type) : null

  return isUser ? (
    <div className="ai-message flex w-full min-w-0 justify-end">
      <div className="ai-user-bubble flex flex-col items-end max-w-[86%] min-w-0 break-words rounded-2xl rounded-br-md px-3.5 py-2.5 text-sm leading-relaxed text-white md:max-w-[72%] md:px-4 md:py-3">
        {msg.image && <img src={msg.image} alt="Student uploaded study notes or diagram" className="mb-2 max-h-64 rounded-xl object-contain" />}
        {msg.content && <span className="break-words">{msg.content}</span>}
      </div>
    </div>
  ) : (
    <div className="ai-message flex w-full min-w-0 items-start gap-2 md:gap-2.5">
      <div className="ai-avatar flex h-7 w-7 shrink-0 items-center justify-center rounded-full md:h-8 md:w-8">
        <Bot className="h-3.5 w-3.5 md:h-4 md:w-4" />
      </div>
      <div className="ai-assistant-bubble min-w-0 max-w-[calc(100%-2.25rem)] break-words rounded-2xl rounded-bl-md px-3.5 py-3 text-sm leading-relaxed overflow-hidden md:max-w-[88%] md:px-5 md:py-4">
        {isWelcomeMessage(msg.content) ? <WelcomeContent content={msg.content} /> : <SafeMarkdown content={msg.content} />}

        {executed.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs">
            <div className="flex items-center gap-1.5 text-emerald-300 font-medium min-w-0">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {allUndone
                  ? 'Undone'
                  : executed.length === 1
                  ? executed[0].message
                  : `Synced ${executed.length} items to your account`}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {hasUndoable && onUndo && (
                <button
                  type="button"
                  onClick={onUndo}
                  className="!min-h-0 !min-w-0 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10 transition-colors"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Undo</span>
                </button>
              )}
              {routeInfo && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate(routeInfo.path)}
                  className="!min-h-0 !min-w-0 inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/30 transition-colors"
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
            {pendingConfirm.map((item, pIdx) => (
              <div key={pIdx} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-amber-200 font-medium min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span className="truncate">{item.message}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onDismissPending?.(pIdx)}
                    className="!min-h-0 !min-w-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/10 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => onConfirmPending?.(pIdx)}
                    className="!min-h-0 !min-w-0 rounded-lg bg-rose-500/80 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 transition-colors"
                  >
                    Confirm Delete
                  </button>
                </div>
              </div>
            ))}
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
  const cleanLive = stripActionTags(content).replace(/<(?:axon_)?a?c?t?i?o?n?$/i, '')
  return (
    <div className="ai-message flex w-full min-w-0 items-start gap-2 md:gap-2.5">
      <div className="ai-avatar flex h-7 w-7 shrink-0 items-center justify-center rounded-full md:h-8 md:w-8">
        <Bot className="h-3.5 w-3.5 md:h-4 md:w-4" />
      </div>
      <div className="ai-assistant-bubble min-w-0 max-w-[calc(100%-2.25rem)] break-words rounded-2xl rounded-bl-md px-3.5 py-3 text-sm leading-relaxed overflow-hidden md:max-w-[88%] md:px-5 md:py-4">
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

function isWelcomeMessage(content = '') {
  return content.includes('Selamat datang!') || content.includes('secure access to your database') || content.includes('secure access to your university database') || content.includes('Welcome to the Manager AI Control Center')
}
