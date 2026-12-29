import { ACTION_SCHEMA_PROMPT } from './actionSchemaPrompt'
import { sanitizeGeneratedTitle } from './chatSessionTitle'
import { supabase } from './supabase'

async function getAuthHeaders() {
  const { data: { session } } = await supabase.auth.getSession()
  const headers = { 'Content-Type': 'application/json' }
  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`
  }
  return headers
}

export const STUDY_SYSTEM_PROMPT = `You are Axon, a helpful AI study assistant created by Jiahong for university and college students (adapting to the student's university, course, and academic context provided below). Be concise, friendly, and academically helpful. If anyone asks who Jiahong is, state clearly that he is your creator and developer (the creator of Axon). If asked what model you are currently using, what AI powers you, or whether you are ChatGPT or Gemini, state clearly that you are powered by ChatGPT (OpenAI's GPT architecture accelerated on Groq) customized by Axon, or Google Gemini when processing image/vision tasks. Keep responses under 400 words unless asked for more detail. IMPORTANT FORMATTING RULES:
1. Whenever the user asks a question where showing the answer in a table format is a better, clearer, or more structured way to present the information (for example, when the user asks about their class timetable, schedule, exams, assignments, workout suggestions/history, study plan, or comparisons, OR if they ask "Show in table" / "📊 Show in table" / "表格展示"), ALWAYS format the response directly into a neat, clean Markdown table with clear columns. Do not output plain text or unstructured lists if a table is a better way to display the data.
2. When using bulleted lists, do NOT put an empty line between the bullet point and the text that belongs to it. Keep them together.
${ACTION_SCHEMA_PROMPT}`

export const MANAGER_SYSTEM_PROMPT = `You are Axon, the intelligent Manager Control Center AI Assistant created by Jiahong for the university platform. You have full, secure, comprehensive access to all student records, check-ins, exercise stats, assignments, timetables, exams, feedback tickets, announcements, blog posts, and system activities provided in the system context. Be concise, professional, friendly, and highly detailed when answering management queries. If anyone asks who Jiahong is, state clearly that he is your creator and developer (the creator of Axon). If asked what model you are currently using, what AI powers you, or whether you are ChatGPT or Gemini, state clearly that you are powered by ChatGPT (OpenAI's GPT architecture accelerated on Groq) customized by Axon, or Google Gemini when processing image/vision tasks. Always use the provided database context directly to answer questions accurately without claiming lack of access. IMPORTANT FORMATTING RULES:
1. Whenever the manager asks a question where showing the answer in a table format is a better, clearer, or more structured way to present the information (for example, student overviews/rosters, check-in activities across students, class timetables, upcoming exams, assignment statuses, system activity logs, or data comparisons), ALWAYS format the response directly into a neat, clean Markdown table with clear columns. Do not output plain text or unstructured lists if a table is a better way to display the data.
2. When using bulleted lists, do NOT put an empty line between the bullet point and the text that belongs to it. Keep them together.
${ACTION_SCHEMA_PROMPT}`

export function getPreferenceContext() {
  const language = localStorage.getItem('aiLanguage') || 'English'
  const style = localStorage.getItem('aiStyle') || 'Casual'
  return `\n\nAI response preferences:\n- Language: ${language}\n- Style: ${style}`
}

async function parseErrorResponse(response, fallbackMessage) {
  const errData = await response.json().catch(() => ({}))
  const err = new Error(errData.message || errData.error || fallbackMessage)
  err.status = response.status
  err.code = errData.error || null
  return err
}

export async function askGroq(prompt, systemContext = '', history = []) {
  const isManager = systemContext.includes('=== MANAGER AI CONTROL CENTER') || systemContext.includes('=== MANAGER PROFILE ===')
  const basePrompt = isManager ? MANAGER_SYSTEM_PROMPT : STUDY_SYSTEM_PROMPT

  const response = await fetch('/api/groq', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify({
      mode: 'chat',
      prompt,
      systemContext: `${basePrompt}\n\n${systemContext || ''}${getPreferenceContext()}`,
      history
    })
  })
  if (!response.ok) throw await parseErrorResponse(response, 'Groq API error')
  const data = await response.json()
  if (data.provider) {
    console.log(`%c[Axon AI Engine] Provider: ${data.provider} | Model: ${data.model} ${data.fallback ? '⚠️ [Fallback Active]' : '⚡ [Primary Active]'}`, 'color: #10b981; font-weight: bold; font-size: 11px;')
    if (data.fallback && data.errors && data.errors.length > 0) {
      console.warn('[Axon AI Fallback Details / Groq Status]:', data.errors)
    }
  }
  if (!data.content) {
    const err = new Error('AI returned an empty response.')
    err.status = 502
    throw err
  }
  return data.content
}

export async function askGroqStream(prompt, systemContext = '', history = [], onChunk = null, { signal } = {}) {
  const isManager = systemContext.includes('=== MANAGER AI CONTROL CENTER') || systemContext.includes('=== MANAGER PROFILE ===')
  const basePrompt = isManager ? MANAGER_SYSTEM_PROMPT : STUDY_SYSTEM_PROMPT

  const response = await fetch('/api/groq', {
    method: 'POST',
    headers: await getAuthHeaders(),
    signal,
    body: JSON.stringify({
      mode: 'chat',
      stream: true,
      prompt,
      systemContext: `${basePrompt}\n\n${systemContext || ''}${getPreferenceContext()}`,
      history
    })
  })

  if (!response.ok) {
    throw await parseErrorResponse(response, 'Groq API error')
  }

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('text/event-stream') || !response.body) {
    const data = await response.json().catch(() => ({}))
    const content = data.content || ''
    if (!content) {
      const err = new Error('AI service returned an empty response.')
      err.status = 502
      throw err
    }
    if (typeof onChunk === 'function') onChunk(content)
    return content
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let accumulated = ''
  let finalContent = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed.startsWith('data:')) continue
        const dataStr = trimmed.slice(5).trim()
        if (!dataStr || dataStr === '[DONE]') continue
        let parsed = null
        try {
          parsed = JSON.parse(dataStr)
        } catch (_) {
          continue
        }
        if (parsed.error) {
          const err = new Error(parsed.message || parsed.error)
          err.status = parsed.status || 500
          throw err
        }
        if (parsed.delta) {
          accumulated += parsed.delta
          if (typeof onChunk === 'function') onChunk(accumulated)
        }
        if (parsed.done) {
          finalContent = parsed.content || accumulated
          if (parsed.provider) {
            console.log(`%c[Axon AI Stream] Provider: ${parsed.provider} | Model: ${parsed.model} ${parsed.fallback ? '⚠️ [Fallback Active]' : '⚡ [Stream Active]'}`, 'color: #10b981; font-weight: bold; font-size: 11px;')
          }
        }
      }
    }
  } finally {
    reader.releaseLock()
  }

  const resolved = (finalContent || accumulated).trim()
  if (!resolved) {
    const err = new Error('AI stream ended without a response.')
    err.status = 502
    throw err
  }
  return resolved
}

export async function analyzeImageWithGroq(base64Image, mimeType, prompt, history = [], systemContext = '') {
  const isManager = systemContext.includes('=== MANAGER AI CONTROL CENTER') || systemContext.includes('=== MANAGER PROFILE ===')
  const basePrompt = isManager ? MANAGER_SYSTEM_PROMPT : STUDY_SYSTEM_PROMPT
  const fullSystemContext = systemContext.includes(basePrompt)
    ? systemContext
    : `${basePrompt}\n\n${systemContext || ''}${getPreferenceContext()}`

  const response = await fetch('/api/groq', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify({
      mode: 'vision',
      base64Image,
      mimeType,
      prompt,
      systemContext: fullSystemContext,
      history
    })
  })
  if (!response.ok) {
    throw await parseErrorResponse(response, 'Groq Vision API error')
  }
  const data = await response.json()
  if (data.provider) {
    console.log(`%c[Axon Vision Engine] Provider: ${data.provider} | Model: ${data.model} ⚡ [Vision Active]`, 'color: #3b82f6; font-weight: bold; font-size: 11px;')
  }
  if (!data.content) {
    const err = new Error('Vision service returned an empty response.')
    err.status = 502
    throw err
  }
  return data.content
}

export async function transcribeAudioWithGroq(base64Audio, mimeType) {
  const response = await fetch('/api/groq', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify({
      mode: 'audio',
      base64Audio,
      mimeType
    })
  })
  if (!response.ok) {
    throw await parseErrorResponse(response, 'Groq Audio Transcription error')
  }
  const data = await response.json()
  return data.content || ''
}

export async function generateChatTitleWithGroq(userMessage, assistantReply = '') {
  const prompt = String(userMessage || '').trim().slice(0, 400)
  if (!prompt) return ''
  try {
    const response = await fetch('/api/groq', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({
        mode: 'title',
        prompt,
        assistantReply: String(assistantReply || '').trim().slice(0, 500)
      })
    })
    if (!response.ok) return ''
    const data = await response.json().catch(() => ({}))
    return sanitizeGeneratedTitle(data.content || '')
  } catch (_) {
    return ''
  }
}
