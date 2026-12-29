import {
  authenticateActiveUser,
  checkPersistentRateLimit,
  getServiceSupabase
} from './_security.js'

const CHAT_MODEL = 'openai/gpt-oss-120b'

const authSupabase = getServiceSupabase()

const MAX_PROMPT_CHARS = 20000
const MAX_STUDENT_CONTEXT_CHARS = 35000
const MAX_MANAGER_CONTEXT_CHARS = 120000
const MAX_BASE64_IMAGE_CHARS = 14 * 1024 * 1024
const MAX_BASE64_AUDIO_CHARS = 20 * 1024 * 1024

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'])
const ALLOWED_AUDIO_MIMES = new Set(['audio/webm', 'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg'])

function sanitizeMimeType(raw, allowedSet, fallback) {
  if (typeof raw !== 'string') return fallback
  const base = raw.split(';')[0].trim().toLowerCase()
  return allowedSet.has(base) ? base : fallback
}

export function createThinkFilter(onVisible) {
  let inThink = false
  let pending = ''
  const OPEN_TAG = '<think>'
  const CLOSE_TAG = '</think>'

  const longestPrefixMatch = (str, tag) => {
    const maxLen = Math.min(str.length, tag.length - 1)
    for (let len = maxLen; len > 0; len--) {
      if (str.endsWith(tag.slice(0, len))) return len
    }
    return 0
  }

  return {
    push(chunk) {
      if (!chunk) return
      let text = pending + chunk
      pending = ''
      let out = ''

      while (text.length > 0) {
        if (inThink) {
          const closeIdx = text.indexOf(CLOSE_TAG)
          if (closeIdx !== -1) {
            inThink = false
            text = text.slice(closeIdx + CLOSE_TAG.length)
          } else {
            const keep = longestPrefixMatch(text, CLOSE_TAG)
            pending = keep > 0 ? text.slice(text.length - keep) : ''
            text = ''
          }
        } else {
          const openIdx = text.indexOf(OPEN_TAG)
          if (openIdx !== -1) {
            out += text.slice(0, openIdx)
            inThink = true
            text = text.slice(openIdx + OPEN_TAG.length)
          } else {
            const keep = longestPrefixMatch(text, OPEN_TAG)
            if (keep > 0) {
              out += text.slice(0, text.length - keep)
              pending = text.slice(text.length - keep)
            } else {
              out += text
            }
            text = ''
          }
        }
      }

      if (out) onVisible(out)
    },
    flush() {
      if (!inThink && pending) {
        onVisible(pending)
      }
      pending = ''
    }
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 20000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function sendDatadogLog(metrics) {
  const ddKey = process.env.DATADOG_API_KEY
  if (!ddKey) return
  const ddSite = process.env.DATADOG_SITE || 'us5.datadoghq.com'
  try {
    await fetchWithTimeout(`https://http-intake.logs.${ddSite}/api/v2/logs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'DD-API-KEY': ddKey
      },
      body: JSON.stringify({
        ddsource: 'nodejs',
        ddtags: `env:${process.env.VERCEL_ENV || 'production'},service:axon-ai-companion,project:axon`,
        service: 'axon-ai-companion',
        hostname: 'vercel',
        timestamp: new Date().toISOString(),
        ...metrics
      })
    }, 1500)
  } catch (e) {
    // Non-blocking telemetry
  }
}

export default async function handler(req, res) {
  const startTime = Date.now()
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // Authenticate caller via Supabase JWT & verify active profile
  const auth = await authenticateActiveUser(authSupabase, req)
  if (auth.error) {
    return res.status(auth.status).json({ error: auth.error })
  }

  const caller = auth.user
  const callerRole = auth.role
  const requestedMode = req.body?.mode
  const rateLimitBucket = requestedMode === 'title' ? `ai-title:${caller.id}` : `ai:${caller.id}`
  const rateLimitMax = requestedMode === 'title' ? 60 : (callerRole === 'manager' ? 60 : 30)
  const allowed = await checkPersistentRateLimit(
    authSupabase,
    rateLimitBucket,
    rateLimitMax,
    60
  )
  if (!allowed) {
    return res.status(429).json({ error: 'Too many AI requests. Please wait a minute and try again.' })
  }

  const apiKey = process.env.GROQ_API_KEY
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY
  const openrouterKey = process.env.OPENROUTER_API_KEY
  const cfAccountId = (process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CF_ACCOUNT_ID || '').trim().replace(/^["']|["']$/g, '')
  const cfApiToken = (process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN || '').trim().replace(/^["']|["']$/g, '')

  if (!apiKey && !geminiKey && !openrouterKey && (!cfAccountId || !cfApiToken)) {
    return res.status(500).json({ error: 'No AI API keys configured (GROQ_API_KEY, GEMINI_API_KEY, or OPENROUTER_API_KEY)' })
  }

  try {
    const { mode, prompt, assistantReply = '', systemContext, base64Image, mimeType, history = [], stream = false } = req.body || {}
    if (mode !== 'diagnostic' && mode !== 'audio') {
      if (typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'A valid prompt string is required' })
      }
      if (prompt.length > MAX_PROMPT_CHARS) {
        return res.status(400).json({ error: 'Prompt is too long' })
      }
    }
    if (systemContext !== undefined && systemContext !== null) {
      if (typeof systemContext !== 'string') {
        return res.status(400).json({ error: 'Invalid systemContext format' })
      }
      const maxContextChars = callerRole === 'manager' ? MAX_MANAGER_CONTEXT_CHARS : MAX_STUDENT_CONTEXT_CHARS
      if (systemContext.length > maxContextChars) {
        return res.status(400).json({ error: 'Context payload is too large' })
      }
    }
    if (typeof base64Image === 'string' && base64Image.length > MAX_BASE64_IMAGE_CHARS) {
      return res.status(413).json({ error: 'Image payload too large' })
    }
    if (typeof req.body?.base64Audio === 'string' && req.body.base64Audio.length > MAX_BASE64_AUDIO_CHARS) {
      return res.status(413).json({ error: 'Audio payload too large' })
    }
    const safeMimeType = sanitizeMimeType(mimeType, ALLOWED_IMAGE_MIMES, 'image/jpeg')
    const cleanBase64 = typeof base64Image === 'string' ? base64Image.replace(/\s+/g, '') : ''

    if (mode === 'diagnostic') {
      if (callerRole !== 'manager') {
        return res.status(403).json({ error: 'Forbidden: manager privilege required' })
      }
      const diagResults = {}
      try {
        const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
          headers: { Authorization: `Bearer ${apiKey}` }
        })
        const modelsData = await modelsRes.json().catch(() => ({}))
        diagResults.availableModels = modelsRes.ok
          ? (modelsData.data || []).map(m => m.id).filter(id => id.includes('gpt') || id.includes('oss') || id.includes('llama'))
          : modelsData
      } catch (e) {
        diagResults.availableModels = { error: e.message }
      }

      const modelsToTest = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.3-70b-versatile']
      for (const m of modelsToTest) {
        try {
          const testRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`
            },
            body: JSON.stringify({
              model: m,
              messages: [{ role: 'user', content: 'Say OK in one word' }],
              max_tokens: 50
            })
          })
          const testData = await testRes.json().catch(() => ({}))
          diagResults[m] = {
            ok: testRes.ok,
            status: testRes.status,
            data: testData
          }
        } catch (err) {
          diagResults[m] = { error: err.message }
        }
      }
      return res.status(200).json({
        hasGroqKey: !!apiKey,
        results: diagResults
      })
    }
    
    const cleanHistory = (Array.isArray(history) ? history : [])
      .filter(msg => (msg.role === 'user' || msg.role === 'assistant') && msg.content && typeof msg.content === 'string')
      .filter(msg => !msg.content.includes('Selamat datang!') && !msg.content.includes('Welcome to the Manager AI Control Center'))
      .filter(msg => !msg.content.includes('Oops! Something went wrong') && !msg.content.includes('记忆已经装满') && !msg.content.includes('memory is full') && !msg.content.includes('Request too large'))
      .slice(-6)
      .map(msg => ({
        role: msg.role,
        content: msg.content.length > 1500 ? msg.content.slice(0, 1500) + '...' : msg.content
      }))

    if (mode === 'title') {
      const safeUserPrompt = String(prompt || '').trim().slice(0, 400)
      const safeAssistantSnippet = typeof assistantReply === 'string'
        ? assistantReply
            .replace(/<axon_action>[\s\S]*?(?:<\/axon_action>|$)/gi, '')
            .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '')
            .trim()
            .slice(0, 500)
        : ''

      const titleSystemPrompt = [
        'Generate a concise, natural conversation title summarizing the topic.',
        'Rules:',
        '- Match the exact language of the user message (Chinese -> 4-10 Chinese characters; English/Malay -> 2-5 short words).',
        '- Focus on the core subject/intent, removing conversational fillers like "我想知道", "帮我看看", "Can you", "Please".',
        '- Output ONLY the title text. No quotes, no markdown, no prefixes like "Title:", no trailing punctuation, no explanation.'
      ].join('\n')

      const titleUserContent = safeAssistantSnippet
        ? `User message:\n${safeUserPrompt}\n\nAssistant reply snippet:\n${safeAssistantSnippet}`
        : `User message:\n${safeUserPrompt}`

      const cleanTitleOutput = (raw) => {
        const stripped = String(raw || '')
          .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '')
          .split('\n')
          .map(line => line.trim())
          .find(Boolean) || ''
        return stripped
          .replace(/^(?:title|chat\s*title|topic|标题|对话标题|主题)\s*[:：\-–—]\s*/i, '')
          .replace(/^[`"'“”‘’《》【】\[\]()（）]+/, '')
          .replace(/[`"'“”‘’《》【】\[\]()（）。．.？?！!，,：:；;…]+$/g, '')
          .replace(/\s+/g, ' ')
          .trim()
      }

      if (apiKey) {
        const groqTitleModels = [
          { model: 'llama-3.1-8b-instant', maxTokens: 48 },
          { model: 'openai/gpt-oss-20b', maxTokens: 160 },
          { model: 'openai/gpt-oss-120b', maxTokens: 160 }
        ]
        for (const { model, maxTokens } of groqTitleModels) {
          try {
            const groqRes = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`
              },
              body: JSON.stringify({
                model,
                messages: [
                  { role: 'system', content: titleSystemPrompt },
                  { role: 'user', content: titleUserContent }
                ],
                max_tokens: maxTokens,
                temperature: 0.3
              })
            }, 8000)
            const data = await groqRes.json().catch(() => ({}))
            if (groqRes.ok) {
              const title = cleanTitleOutput(data.choices?.[0]?.message?.content || '')
              if (title) {
                return res.status(200).json({ content: title, provider: 'groq', model })
              }
            }
          } catch (_) {}
        }
      }

      if (geminiKey) {
        const geminiTitleModels = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash']
        for (const modelName of geminiTitleModels) {
          try {
            const geminiRes = await fetchWithTimeout(
              `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-goog-api-key': geminiKey
                },
                body: JSON.stringify({
                  systemInstruction: { parts: [{ text: titleSystemPrompt }] },
                  contents: [{ role: 'user', parts: [{ text: titleUserContent }] }],
                  generationConfig: { temperature: 0.3, maxOutputTokens: 64 }
                })
              },
              8000
            )
            const gData = await geminiRes.json().catch(() => ({}))
            if (geminiRes.ok) {
              const raw = gData.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || ''
              const title = cleanTitleOutput(raw)
              if (title) {
                return res.status(200).json({ content: title, provider: 'gemini', model: modelName, fallback: true })
              }
            }
          } catch (_) {}
        }
      }

      if (openrouterKey) {
        const orTitleModels = ['openai/gpt-4o-mini', 'google/gemini-2.5-flash']
        for (const modelName of orTitleModels) {
          try {
            const orRes = await fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${openrouterKey}`,
                'HTTP-Referer': 'https://axon-com.vercel.app',
                'X-Title': 'Axon'
              },
              body: JSON.stringify({
                model: modelName,
                messages: [
                  { role: 'system', content: titleSystemPrompt },
                  { role: 'user', content: titleUserContent }
                ],
                max_tokens: 48,
                temperature: 0.3
              })
            }, 8000)
            const data = await orRes.json().catch(() => ({}))
            if (orRes.ok) {
              const title = cleanTitleOutput(data.choices?.[0]?.message?.content || '')
              if (title) {
                return res.status(200).json({ content: title, provider: 'openrouter', model: modelName, fallback: true })
              }
            }
          } catch (_) {}
        }
      }

      if (cfAccountId && cfApiToken) {
        try {
          const resCf = await fetchWithTimeout(
            `https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/ai/run/@cf/meta/llama-3.1-8b-instruct`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${cfApiToken}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                messages: [
                  { role: 'system', content: titleSystemPrompt },
                  { role: 'user', content: titleUserContent }
                ]
              })
            },
            8000
          )
          const data = await resCf.json().catch(() => ({}))
          const title = cleanTitleOutput(data.result?.response || '')
          if (resCf.ok && title) {
            return res.status(200).json({ content: title, provider: 'cloudflare', model: '@cf/meta/llama-3.1-8b-instruct', fallback: true })
          }
        } catch (_) {}
      }

      return res.status(503).json({ error: 'Title generation unavailable' })
    }

    if (mode === 'audio') {
      if (!apiKey) {
        return res.status(500).json({ error: 'Missing GROQ_API_KEY environment variable for audio' })
      }
      const { base64Audio } = req.body || {}
      const audioMimeType = sanitizeMimeType(req.body?.mimeType, ALLOWED_AUDIO_MIMES, 'audio/webm')
      if (typeof base64Audio !== 'string' || !base64Audio) {
        return res.status(400).json({ error: 'Missing audio data' })
      }
      
      const buffer = Buffer.from(base64Audio.replace(/\s+/g, ''), 'base64')
      let ext = 'webm'
      if (audioMimeType.includes('mp4') || audioMimeType.includes('m4a')) ext = 'm4a'
      else if (audioMimeType.includes('wav')) ext = 'wav'
      else if (audioMimeType.includes('ogg')) ext = 'ogg'
      else if (audioMimeType.includes('mp3') || audioMimeType.includes('mpeg')) ext = 'mp3'

      const fileBlob = new Blob([buffer], { type: audioMimeType })
      
      const makeAudioRequest = async (modelName, endpoint = 'transcriptions') => {
        const formData = new FormData()
        formData.append('file', fileBlob, `voice.${ext}`)
        formData.append('model', modelName)
        formData.append('response_format', 'json')

        const res = await fetchWithTimeout(`https://api.groq.com/openai/v1/audio/${endpoint}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`
          },
          body: formData
        }, 22000)
        const data = await res.json().catch(() => ({}))
        return { ok: res.ok, status: res.status, data }
      }

      let result = await makeAudioRequest('whisper-large-v3-turbo', 'transcriptions')
      if (!result.ok) {
        result = await makeAudioRequest('whisper-large-v3', 'transcriptions')
      }

      if (!result.ok) {
        await sendDatadogLog({ message: 'Audio Transcription Failed', mode: 'audio', duration_ms: Date.now() - startTime, status: 'error', error: result.data?.error?.message || 'Groq Audio API error' })
        return res.status(result.status || 500).json({ error: result.data?.error?.message || 'Groq Audio API error' })
      }

      const content = (result.data?.text || '').trim()

      await sendDatadogLog({ message: 'Audio Transcription Success', mode: 'audio', duration_ms: Date.now() - startTime, status: 'success', completion_length: content.length })
      return res.status(200).json({ content })
    } else if (mode === 'vision') {
      const apiKey = process.env.GROQ_API_KEY
      const openrouterKey = process.env.OPENROUTER_API_KEY
      const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY
      const cfAccountId = (process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CF_ACCOUNT_ID || '').trim().replace(/^["']|["']$/g, '')
      const cfApiToken = (process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN || '').trim().replace(/^["']|["']$/g, '')

      const rawBase64 = cleanBase64.replace(/^data:image\/[a-zA-Z]+;base64,/, '')
      let lastErrorDetails = []

      const visionPromptText = (systemContext ? `${systemContext}\n\n` : '') + prompt

      // 1. Try Google Gemini API (if GEMINI_API_KEY is configured)
      if (geminiKey) {
        const geminiModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash']
        for (const modelName of geminiModels) {
          try {
            const body = {
              contents: [
                {
                  role: 'user',
                  parts: [
                    { text: 'Provide the final answer directly and exhaustively. DO NOT output internal reasoning. DO NOT use <think> tags. Do NOT skip, omit, or summarize any items in tables or grids. If showing the answer in a table format is a better, clearer, or more structured way to answer the user question (such as timetables, schedules, lists, or comparisons), always format the output into a clean Markdown table with clear columns. If asked who Jiahong is, state clearly that he is your creator and developer (the creator of Axon). If asked what model you are currently using, state clearly that you are powered by Google Gemini for vision and image analysis, customized by Axon and developed by Jiahong.\n\n' + visionPromptText },
                    {
                      inlineData: {
                        mimeType: safeMimeType,
                        data: rawBase64
                      }
                    }
                  ]
                }
              ],
              generationConfig: {
                temperature: 0.2,
                maxOutputTokens: 8192
              }
            }

            const geminiRes = await fetchWithTimeout(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': geminiKey
              },
              body: JSON.stringify(body)
            }, 22000)

            const data = await geminiRes.json().catch(() => ({}))
            if (geminiRes.ok) {
              const content = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || ''
              if (content) {
                let cleanContent = content.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim()
                await sendDatadogLog({
                  message: 'Vision OCR Success (Gemini)',
                  mode: 'vision',
                  provider: 'gemini',
                  model: modelName,
                  duration_ms: Date.now() - startTime,
                  status: 'success',
                  completion_length: cleanContent.length
                })
                return res.status(200).json({ content: cleanContent, provider: 'gemini', model: modelName })
              }
            } else {
              lastErrorDetails.push(`Gemini (${modelName}): ${data.error?.message || geminiRes.status}`)
            }
          } catch (err) {
            lastErrorDetails.push(`Gemini (${modelName}): ${err.message}`)
          }
        }
      }

      // 2. Try OpenRouter Vision API (if OPENROUTER_API_KEY is configured)
      if (openrouterKey) {
        const openrouterModels = [
          'google/gemini-2.5-flash',
          'meta-llama/llama-3.2-90b-vision-instruct',
          'meta-llama/llama-3.2-11b-vision-instruct',
          'openrouter/auto'
        ]
        for (const modelName of openrouterModels) {
          try {
            const body = {
              model: modelName,
              messages: [
                {
                  role: 'user',
                  content: [
                    { type: 'text', text: 'Provide the final answer directly and exhaustively. DO NOT output internal reasoning. DO NOT use <think> tags. Do NOT skip, omit, or summarize any items in tables or grids. If showing the answer in a table format is a better, clearer, or more structured way to answer the user question (such as timetables, schedules, lists, or comparisons), always format the output into a clean Markdown table with clear columns. If asked who Jiahong is, state clearly that he is your creator and developer (the creator of Axon).\n\n' + visionPromptText },
                    { type: 'image_url', image_url: { url: `data:${safeMimeType};base64,${rawBase64}` } }
                  ]
                }
              ],
              max_tokens: 2048,
              temperature: 0.2
            }

            const openrouterRes = await fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${openrouterKey}`,
                'HTTP-Referer': 'https://axon-com.vercel.app',
                'X-Title': 'Axon'
              },
              body: JSON.stringify(body)
            }, 22000)

            const data = await openrouterRes.json().catch(() => ({}))
            if (openrouterRes.ok) {
              let content = data.choices?.[0]?.message?.content || ''
              content = content.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim()
              if (content) {
                await sendDatadogLog({
                  message: 'Vision OCR Success (OpenRouter)',
                  mode: 'vision',
                  provider: 'openrouter',
                  model: modelName,
                  duration_ms: Date.now() - startTime,
                  status: 'success',
                  completion_length: content.length
                })
                return res.status(200).json({ content })
              }
            } else {
              lastErrorDetails.push(`OpenRouter (${modelName}): ${data.error?.message || openrouterRes.status}`)
            }
          } catch (err) {
            lastErrorDetails.push(`OpenRouter (${modelName}): ${err.message}`)
          }
        }
      }

      // 3. Try Cloudflare Workers AI as fallback
      if (cfAccountId && cfApiToken) {
        const makeCloudflareRequest = async (modelName = '@cf/meta/llama-3.2-11b-vision-instruct') => {
          const buffer = Buffer.from(rawBase64, 'base64')
          const imageArray = Array.from(buffer)

          const body = {
            image: imageArray,
            prompt: 'Provide the final answer directly and exhaustively. DO NOT output internal reasoning. DO NOT use <think> tags. Do NOT skip, omit, or summarize any items in tables or grids. If showing the answer in a table format is a better, clearer, or more structured way to answer the user question (such as timetables, schedules, lists, or comparisons), always format the output into a clean Markdown table with clear columns. If asked who Jiahong is, state clearly that he is your creator and developer (the creator of Axon).\n\n' + visionPromptText
          }

          const res = await fetchWithTimeout(`https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/ai/run/${modelName}`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${cfApiToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(body)
          }, 22000)

          const data = await res.json().catch(() => ({}))
          const content = data.result?.response || ''
          const errorMessage = data.errors?.[0]?.message || `Cloudflare AI Error (HTTP ${res.status})`
          return { ok: res.ok && !!content, status: res.status, content, error: errorMessage }
        }

        let result = await makeCloudflareRequest('@cf/meta/llama-3.2-11b-vision-instruct')
        if (!result.ok) {
          result = await makeCloudflareRequest('@cf/meta/llama-3.2-90b-vision-instruct')
        }

        if (result.ok) {
          let content = result.content.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim()
          await sendDatadogLog({
            message: 'Vision OCR Success (Cloudflare)',
            mode: 'vision',
            provider: 'cloudflare',
            duration_ms: Date.now() - startTime,
            status: 'success',
            completion_length: content.length
          })
          return res.status(200).json({ content })
        } else {
          lastErrorDetails.push(`Cloudflare: ${result.error}`)
        }
      }

      // 4. Try Groq Vision API (if GROQ_API_KEY is configured)
      if (apiKey) {
        const groqVisionModels = ['llama-3.2-11b-vision-preview', 'llama-3.2-90b-vision-preview']
        for (const modelName of groqVisionModels) {
          try {
            const body = {
              model: modelName,
              messages: [
                {
                  role: 'user',
                  content: [
                    { type: 'text', text: 'Provide the final answer directly and exhaustively. DO NOT output internal reasoning. DO NOT use <think> tags. Do NOT skip, omit, or summarize any items in tables or grids. If showing the answer in a table format is a better, clearer, or more structured way to answer the user question (such as timetables, schedules, lists, or comparisons), always format the output into a clean Markdown table with clear columns. If asked who Jiahong is, state clearly that he is your creator and developer (the creator of Axon).\n\n' + visionPromptText },
                    { type: 'image_url', image_url: { url: `data:${safeMimeType};base64,${rawBase64}` } }
                  ]
                }
              ],
              max_tokens: 2048,
              temperature: 0.2
            }

            const groqRes = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
              },
              body: JSON.stringify(body)
            }, 22000)

            const data = await groqRes.json().catch(() => ({}))
            if (groqRes.ok) {
              let content = data.choices?.[0]?.message?.content || ''
              content = content.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim()
              if (content) {
                await sendDatadogLog({
                  message: 'Vision OCR Success (Groq)',
                  mode: 'vision',
                  provider: 'groq',
                  model: modelName,
                  duration_ms: Date.now() - startTime,
                  status: 'success',
                  completion_length: content.length
                })
                return res.status(200).json({ content })
              }
            } else {
              lastErrorDetails.push(`Groq (${modelName}): ${data.error?.message || groqRes.status}`)
            }
          } catch (err) {
            lastErrorDetails.push(`Groq (${modelName}): ${err.message}`)
          }
        }
      }

      const summaryError = lastErrorDetails.length > 0 ? lastErrorDetails.join(' | ') : 'No valid vision provider API keys (GEMINI_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY, or CLOUDFLARE_ACCOUNT_ID) configured in Vercel settings.'
      await sendDatadogLog({
        message: 'Vision OCR Failed',
        mode: 'vision',
        duration_ms: Date.now() - startTime,
        status: 'error',
        error: summaryError
      })
      return res.status(500).json({ error: 'AI_RATE_LIMIT_OR_BUSY', message: 'Vision service is temporarily unavailable. Please try again shortly.' })
    } else {
      let lastError = 'All AI providers exhausted'
      let lastStatus = 500
      let lastErrorDetails = []
      const wantStream = stream === true

      let sseStarted = false
      const startSse = () => {
        if (sseStarted) return
        sseStarted = true
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no'
        })
      }
      const sendSse = (payload) => {
        startSse()
        res.write(`data: ${JSON.stringify(payload)}\n\n`)
      }

      const streamOpenAiLike = async (response, provider, model, fallback = false) => {
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let rawAccum = ''
        let visibleAccum = ''

        const filter = createThinkFilter((out) => {
          visibleAccum += out
          sendSse({ delta: out, provider, model, fallback })
        })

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
              try {
                const parsed = JSON.parse(dataStr)
                const delta = parsed.choices?.[0]?.delta?.content || ''
                if (delta) {
                  rawAccum += delta
                  filter.push(delta)
                }
              } catch (_) {}
            }
          }
          filter.flush()
        } catch (streamErr) {
          if (sseStarted) {
            sendSse({ error: 'Stream interrupted', message: streamErr?.message || 'Stream interrupted' })
            res.end()
            return true
          }
          throw streamErr
        } finally {
          reader.releaseLock()
        }

        const finalContent = visibleAccum.trim() || rawAccum.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim()
        if (!finalContent && !sseStarted) {
          return false
        }
        sendSse({ done: true, content: finalContent, provider, model, fallback })
        res.end()
        await sendDatadogLog({
          message: `AI Chat Stream Success (${provider})`,
          mode: 'chat_stream',
          provider,
          model,
          fallback_triggered: fallback,
          duration_ms: Date.now() - startTime,
          status: 'success',
          prompt_length: prompt?.length || 0,
          completion_length: finalContent.length
        })
        return true
      }

      const streamGemini = async (response, model, fallback = true) => {
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let visibleAccum = ''

        const filter = createThinkFilter((out) => {
          visibleAccum += out
          sendSse({ delta: out, provider: 'gemini', model, fallback })
        })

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
              try {
                const parsed = JSON.parse(dataStr)
                const chunkText = parsed.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || ''
                if (chunkText) {
                  filter.push(chunkText)
                }
              } catch (_) {}
            }
          }
          filter.flush()
        } catch (streamErr) {
          if (sseStarted) {
            sendSse({ error: 'Stream interrupted', message: streamErr?.message || 'Stream interrupted' })
            res.end()
            return true
          }
          throw streamErr
        } finally {
          reader.releaseLock()
        }

        const finalContent = visibleAccum.trim()
        if (!finalContent && !sseStarted) {
          return false
        }
        sendSse({ done: true, content: finalContent, provider: 'gemini', model, fallback })
        res.end()
        await sendDatadogLog({
          message: 'AI Chat Stream Success (Gemini Fallback)',
          mode: 'chat_stream',
          provider: 'gemini',
          model,
          fallback_triggered: fallback,
          duration_ms: Date.now() - startTime,
          status: 'success',
          prompt_length: prompt?.length || 0,
          completion_length: finalContent.length
        })
        return true
      }

      // 1. Try Groq (if GROQ_API_KEY is configured)
      if (apiKey) {
        const groqModelsToTry = [
          { model: 'openai/gpt-oss-120b', maxTokens: 1500 },
          { model: 'openai/gpt-oss-20b', maxTokens: 1500 }
        ]

        const groqContext = (systemContext ? `${systemContext}\n\n` : '') +
          'CRITICAL IDENTITY & MODEL INSTRUCTION: If the user asks what model you are currently using, which AI powers you, or whether you are ChatGPT or Gemini, explain clearly, accurately, and politely: "I am powered by ChatGPT (OpenAI\'s GPT architecture accelerated on Groq), customized by Axon and developed by Jiahong."'

        for (const { model, maxTokens } of groqModelsToTry) {
          try {
            const body = {
              model,
              messages: [
                { role: 'system', content: groqContext },
                ...cleanHistory,
                { role: 'user', content: prompt }
              ],
              max_tokens: maxTokens,
              temperature: 0.7,
              ...(wantStream ? { stream: true } : {})
            }

            const groqRes = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`
              },
              body: JSON.stringify(body)
            }, wantStream ? 30000 : 18000)

            if (wantStream) {
              if (groqRes.ok && groqRes.body) {
                const streamed = await streamOpenAiLike(groqRes, 'groq', model, false)
                if (streamed) return
                lastErrorDetails.push(`Groq (${model}): Empty stream response`)
                continue
              }
              const errData = await groqRes.json().catch(() => ({}))
              lastStatus = groqRes.status || 500
              lastError = errData.error?.message || `Groq API error (${lastStatus})`
              lastErrorDetails.push(`Groq (${model}): ${lastError}`)
              continue
            }

            const data = await groqRes.json().catch(() => ({}))
            if (groqRes.ok) {
              let content = data.choices?.[0]?.message?.content || data.choices?.[0]?.message?.reasoning || ''
              content = content.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim()
              if (content) {
                await sendDatadogLog({
                  message: 'AI Chat Success (Groq)',
                  mode: 'chat',
                  provider: 'groq',
                  model,
                  duration_ms: Date.now() - startTime,
                  status: 'success',
                  prompt_length: prompt?.length || 0,
                  completion_length: content.length
                })
                return res.status(200).json({ content, provider: 'groq', model })
              }
            } else {
              lastStatus = groqRes.status || 500
              lastError = data.error?.message || `Groq API error (${lastStatus})`
              lastErrorDetails.push(`Groq (${model}): ${lastError}`)
            }
          } catch (err) {
            lastError = `Groq (${model}): ${err.message}`
            lastErrorDetails.push(lastError)
          }
        }
      }

      // 2. Try Google Gemini API (if GEMINI_API_KEY is configured)
      const geminiFallbackKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY
      if (geminiFallbackKey) {
        const geminiModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash']

        let geminiContents = []
        for (const msg of cleanHistory) {
          const role = msg.role === 'assistant' ? 'model' : 'user'
          if (geminiContents.length === 0 && role === 'model') continue
          if (geminiContents.length > 0 && geminiContents[geminiContents.length - 1].role === role) {
            geminiContents[geminiContents.length - 1].parts[0].text += `\n\n${msg.content}`
          } else {
            geminiContents.push({ role, parts: [{ text: msg.content }] })
          }
        }
        if (geminiContents.length > 0 && geminiContents[geminiContents.length - 1].role === 'user') {
          geminiContents[geminiContents.length - 1].parts[0].text += `\n\n${prompt}`
        } else {
          geminiContents.push({ role: 'user', parts: [{ text: prompt }] })
        }

        for (const modelName of geminiModels) {
          try {
            const geminiBody = {
              contents: geminiContents,
              generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 2048
              }
            }
            const geminiContext = (systemContext ? `${systemContext}\n\n` : '') +
              'CRITICAL IDENTITY & MODEL INSTRUCTION: If the user asks what model you are currently using, which AI powers you, or whether you are ChatGPT or Gemini, explain clearly, accurately, and politely: "I am powered by Google Gemini, customized by Axon and developed by Jiahong."'
            geminiBody.systemInstruction = {
              parts: [{ text: geminiContext }]
            }

            const geminiEndpoint = wantStream
              ? `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:streamGenerateContent?alt=sse`
              : `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`

            const geminiRes = await fetchWithTimeout(geminiEndpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': geminiFallbackKey
              },
              body: JSON.stringify(geminiBody)
            }, wantStream ? 30000 : 18000)

            if (wantStream) {
              if (geminiRes.ok && geminiRes.body) {
                const streamed = await streamGemini(geminiRes, modelName, true)
                if (streamed) return
                lastErrorDetails.push(`Gemini (${modelName}): Empty stream response`)
                continue
              }
              const gErrData = await geminiRes.json().catch(() => ({}))
              lastErrorDetails.push(`Gemini (${modelName}): ${gErrData.error?.message || `HTTP ${geminiRes.status}`}`)
              continue
            }

            const gData = await geminiRes.json().catch(() => ({}))
            if (geminiRes.ok) {
              const gContent = gData.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || ''
              if (gContent) {
                const cleanContent = gContent.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim()
                await sendDatadogLog({
                  message: 'AI Chat Success (Gemini Fallback)',
                  mode: 'chat',
                  provider: 'gemini',
                  model: modelName,
                  fallback_triggered: true,
                  duration_ms: Date.now() - startTime,
                  status: 'success',
                  prompt_length: prompt?.length || 0,
                  completion_length: cleanContent.length
                })
                return res.status(200).json({ content: cleanContent, provider: 'gemini', model: modelName, fallback: true })
              }
            } else {
              const gErr = gData.error?.message || `HTTP ${geminiRes.status}`
              lastErrorDetails.push(`Gemini (${modelName}): ${gErr}`)
            }
          } catch (e) {
            lastErrorDetails.push(`Gemini (${modelName}): ${e.message}`)
          }
        }
      }

      // 3. Try OpenRouter API (if OPENROUTER_API_KEY is configured)
      const openrouterFallbackKey = process.env.OPENROUTER_API_KEY
      if (openrouterFallbackKey) {
        const openrouterModels = [
          'openai/gpt-oss-120b',
          'google/gemini-2.5-flash',
          'openai/gpt-4o-mini',
          'openrouter/auto'
        ]

        for (const modelName of openrouterModels) {
          try {
            const openrouterContext = (systemContext ? `${systemContext}\n\n` : '') +
              `CRITICAL IDENTITY & MODEL INSTRUCTION: If the user asks what model you are currently using, which AI powers you, or whether you are ChatGPT or Gemini, explain clearly, accurately, and politely: "I am powered by ${modelName.includes('gemini') ? 'Google Gemini' : 'ChatGPT (OpenAI)'}, customized by Axon and developed by Jiahong."`

            const body = {
              model: modelName,
              messages: [
                { role: 'system', content: openrouterContext },
                ...cleanHistory,
                { role: 'user', content: prompt }
              ],
              max_tokens: 2048,
              temperature: 0.7,
              ...(wantStream ? { stream: true } : {})
            }

            const openrouterRes = await fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${openrouterFallbackKey}`,
                'HTTP-Referer': 'https://axon-com.vercel.app',
                'X-Title': 'Axon'
              },
              body: JSON.stringify(body)
            }, wantStream ? 30000 : 18000)

            if (wantStream) {
              if (openrouterRes.ok && openrouterRes.body) {
                const streamed = await streamOpenAiLike(openrouterRes, 'openrouter', modelName, true)
                if (streamed) return
                lastErrorDetails.push(`OpenRouter (${modelName}): Empty stream response`)
                continue
              }
              const oErrData = await openrouterRes.json().catch(() => ({}))
              lastErrorDetails.push(`OpenRouter (${modelName}): ${oErrData.error?.message || `HTTP ${openrouterRes.status}`}`)
              continue
            }

            const data = await openrouterRes.json().catch(() => ({}))
            if (openrouterRes.ok) {
              let content = data.choices?.[0]?.message?.content || ''
              content = content.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim()
              if (content) {
                await sendDatadogLog({
                  message: 'AI Chat Success (OpenRouter Fallback)',
                  mode: 'chat',
                  provider: 'openrouter',
                  model: modelName,
                  fallback_triggered: true,
                  duration_ms: Date.now() - startTime,
                  status: 'success',
                  prompt_length: prompt?.length || 0,
                  completion_length: content.length
                })
                return res.status(200).json({ content, provider: 'openrouter', model: modelName, fallback: true })
              }
            } else {
              const oErr = data.error?.message || `HTTP ${openrouterRes.status}`
              lastErrorDetails.push(`OpenRouter (${modelName}): ${oErr}`)
            }
          } catch (err) {
            lastErrorDetails.push(`OpenRouter (${modelName}): ${err.message}`)
          }
        }
      }

      // 4. Try Cloudflare Workers AI Fallback (if configured)
      const cfFallbackAccountId = (process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CF_ACCOUNT_ID || '').trim().replace(/^["']|["']$/g, '')
      const cfFallbackApiToken = (process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN || '').trim().replace(/^["']|["']$/g, '')
      if (cfFallbackAccountId && cfFallbackApiToken) {
        const cfModels = [
          '@cf/meta/llama-3.3-70b-instruct',
          '@cf/meta/llama-3.1-8b-instruct'
        ]

        for (const modelName of cfModels) {
          try {
            const body = {
              messages: [
                ...(systemContext ? [{ role: 'system', content: systemContext }] : []),
                ...cleanHistory,
                { role: 'user', content: prompt }
              ]
            }

            const resCf = await fetchWithTimeout(`https://api.cloudflare.com/client/v4/accounts/${cfFallbackAccountId}/ai/run/${modelName}`, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${cfFallbackApiToken}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify(body)
            }, 18000)

            const data = await resCf.json().catch(() => ({}))
            const content = data.result?.response || ''
            if (resCf.ok && content) {
              const cleanContent = content.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim()
              await sendDatadogLog({
                message: 'AI Chat Success (Cloudflare Fallback)',
                mode: 'chat',
                provider: 'cloudflare',
                model: modelName,
                fallback_triggered: true,
                duration_ms: Date.now() - startTime,
                status: 'success',
                prompt_length: prompt?.length || 0,
                completion_length: cleanContent.length
              })
              if (wantStream) {
                startSse()
                sendSse({ delta: cleanContent, provider: 'cloudflare', model: modelName, fallback: true })
                sendSse({ done: true, content: cleanContent, provider: 'cloudflare', model: modelName, fallback: true })
                return res.end()
              }
              return res.status(200).json({ content: cleanContent, provider: 'cloudflare', model: modelName, fallback: true })
            } else {
              const cfErr = data.errors?.[0]?.message || `HTTP ${resCf.status}`
              lastErrorDetails.push(`Cloudflare (${modelName}): ${cfErr}`)
            }
          } catch (err) {
            lastErrorDetails.push(`Cloudflare (${modelName}): ${err.message}`)
          }
        }
      }

      const summaryError = lastErrorDetails.length > 0 ? lastErrorDetails.join(' | ') : lastError
      await sendDatadogLog({
        message: 'AI Chat Failed',
        mode: 'chat',
        duration_ms: Date.now() - startTime,
        status: 'error',
        error: summaryError
      })
      return res.status(lastStatus || 500).json({ error: 'AI is temporarily unavailable. Please try again shortly.' })
    }
  } catch (error) {
    await sendDatadogLog({
      message: 'AI Proxy Exception',
      duration_ms: Date.now() - startTime,
      status: 'error',
      error: error?.message || 'Groq proxy failed'
    })
    return res.status(500).json({ error: 'Groq proxy failed' })
  }
}
