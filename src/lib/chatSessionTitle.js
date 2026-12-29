export const GENERIC_SESSION_TITLES = new Set([
  'General Chat',
  'New Chat',
  'Untitled Chat',
  '新对话'
])

export function isGenericSessionTitle(title = '') {
  const clean = String(title || '').trim()
  return !clean || GENERIC_SESSION_TITLES.has(clean)
}

function hasCjk(text = '') {
  return /[\u3400-\u9fff]/.test(text)
}

export function sanitizeGeneratedTitle(raw = '') {
  let text = String(raw || '')
    .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '')
    .replace(/\r\n/g, '\n')
    .trim()

  if (!text) return ''

  // Use the first non-empty line only
  const firstLine = text
    .split('\n')
    .map(line => line.trim())
    .find(Boolean) || ''

  text = firstLine
    .replace(/^(?:title|chat\s*title|topic|标题|对话标题|主题)\s*[:：\-–—]\s*/i, '')
    .replace(/^[-*•\d.)\s]+(?=\S)/, '')
    .replace(/^[`"'“”‘’《》【】\[\]()（）]+/, '')
    .replace(/[`"'“”‘’《》【】\[\]()（）。．.？?！!，,：:；;…]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()

  if (!text) return ''

  const maxLen = hasCjk(text) ? 20 : 40
  if (text.length > maxLen) {
    if (hasCjk(text)) {
      text = text.slice(0, maxLen).trim()
    } else {
      const sliced = text.slice(0, maxLen)
      const lastSpace = sliced.lastIndexOf(' ')
      text = (lastSpace > 12 ? sliced.slice(0, lastSpace) : sliced).trim()
    }
  }

  return text
}

const ZH_FILLER_PREFIX = /^(?:你好[，,。！!\s]*|请问[，,：\s]*|我想知道|我想问一下|我想问|帮我看看|帮我查一下|帮我查|帮我看一下|帮我找一下|帮我|能不能帮我|可以帮我|麻烦帮我|麻烦)+/
const EN_FILLER_PREFIX = /^(?:(?:hi|hello|hey)[,!.\s]+|(?:please|can you|could you|would you|i want to know|tell me|help me|show me)\s+)+/i

export function deriveFallbackTitle(text = '', fallback = 'New Chat', language = 'en') {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  if (!clean) return fallback

  if (clean === '[Attached Study Image / Diagram]' || clean === '[Message]') {
    return language === 'zh' ? '图片分析' : 'Image Analysis'
  }

  let candidate = clean
  if (hasCjk(candidate)) {
    const stripped = candidate.replace(ZH_FILLER_PREFIX, '').replace(/^[，,：:\s]+/, '').trim()
    if (stripped.length >= 2) candidate = stripped
  } else {
    const stripped = candidate.replace(EN_FILLER_PREFIX, '').trim()
    if (stripped.length >= 3) {
      candidate = stripped.charAt(0).toUpperCase() + stripped.slice(1)
    }
  }

  candidate = candidate.replace(/[。．.？?！!，,：:；;]+$/g, '').trim() || clean
  const maxLen = hasCjk(candidate) ? 14 : 28
  if (candidate.length <= maxLen) return candidate
  return `${candidate.slice(0, maxLen).trim()}…`
}

function getStartOfDayMs(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

export function groupSessionsByDate(sessions = [], now = new Date()) {
  const todayStart = getStartOfDayMs(now)
  const yesterdayStart = todayStart - 24 * 60 * 60 * 1000

  const buckets = {
    today: [],
    yesterday: [],
    earlier: []
  }

  sessions.forEach((sess, index) => {
    const rawTs = sess?.updatedAt || sess?.createdAt
    const parsed = rawTs ? new Date(rawTs) : null
    const timeMs = parsed && !Number.isNaN(parsed.getTime()) ? parsed.getTime() : 0
    const entry = { sess, timeMs, index }

    if (timeMs >= todayStart) {
      buckets.today.push(entry)
    } else if (timeMs >= yesterdayStart) {
      buckets.yesterday.push(entry)
    } else {
      buckets.earlier.push(entry)
    }
  })

  const sortBucket = list =>
    list
      .sort((a, b) => (b.timeMs - a.timeMs) || (a.index - b.index))
      .map(item => item.sess)

  const groups = []
  if (buckets.today.length > 0) groups.push({ key: 'today', sessions: sortBucket(buckets.today) })
  if (buckets.yesterday.length > 0) groups.push({ key: 'yesterday', sessions: sortBucket(buckets.yesterday) })
  if (buckets.earlier.length > 0) groups.push({ key: 'earlier', sessions: sortBucket(buckets.earlier) })
  return groups
}
