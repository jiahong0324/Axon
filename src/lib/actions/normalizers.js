export const COMMON_SE_COURSES = {
  'BMCS1013': 'Problem Solving and Programming',
  'BMIT1013': 'Computing Mathematics',
  'BMCS2033': 'Object-Oriented Programming',
  'BACS2063': 'Operating Systems',
  'BMCS2123': 'Database Development and Applications',
  'BMCS2113': 'Web Design and Development',
  'BACS2163': 'Software Engineering',
  'BACS2023': 'Data Structures and Algorithms',
  'BACS3013': 'Computer Networks',
  'BMCS3043': 'Mobile Application Development'
}

export const TIME_RANGE_SPLIT_RE = /(?:\s*[-–—~]\s*|\s+\bto\b\s+|\s*[至到]\s*)/i

export function normalizeDay(dayStr) {
  if (!dayStr) return null
  const d = String(dayStr).trim().toLowerCase()
  if (d.startsWith('mon') || d.includes('一') || d.startsWith('isnin')) return 'Monday'
  if (d.startsWith('tue') || d.includes('二') || d.startsWith('selasa')) return 'Tuesday'
  if (d.startsWith('wed') || d.includes('三') || d.startsWith('rabu')) return 'Wednesday'
  if (d.startsWith('thu') || d.includes('四') || d.startsWith('khamis')) return 'Thursday'
  if (d.startsWith('fri') || d.includes('五') || d.startsWith('jumaat')) return 'Friday'
  if (d.startsWith('sat') || d.includes('六') || d.startsWith('sabtu')) return 'Saturday'
  if (d.startsWith('sun') || d.includes('日') || d.includes('天') || d.startsWith('ahad')) return 'Sunday'
  return null
}

export function normalizeTime(timeStr, defaultTime = null) {
  if (!timeStr) return defaultTime
  let s = String(timeStr).trim().toLowerCase()
  if (TIME_RANGE_SPLIT_RE.test(s)) {
    s = s.split(TIME_RANGE_SPLIT_RE)[0].trim()
  }
  const isPm = s.includes('pm') || s.includes('下午') || s.includes('晚上')
  const isAm = s.includes('am') || s.includes('上午') || s.includes('早上')
  s = s.replace(/am|pm|上午|早上|下午|晚上|点|分/g, '').trim()
  s = s.replace('.', ':')
  const parts = s.split(':')
  let hour = parseInt(parts[0], 10)
  let minute = parts.length > 1 ? parseInt(parts[1], 10) : 0
  if (isNaN(hour)) return defaultTime
  if (isNaN(minute)) minute = 0
  if (isPm && hour < 12) hour += 12
  if (isAm && hour === 12) hour = 0
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function normalizeClassType(typeStr) {
  if (!typeStr) return 'C'
  const t = String(typeStr).trim().toUpperCase()
  if (t === 'P' || t.startsWith('PRAC') || t.startsWith('LAB') || t.includes('实验') || t.includes('上机')) return 'P'
  if (t === 'T' || t.startsWith('TUT') || t.includes('辅导')) return 'T'
  if (t === 'L' || t.startsWith('LEC') || t.includes('讲座') || t.includes('大课')) return 'L'
  if (t === 'C' || t.startsWith('CLASS') || t.includes('课')) return 'C'
  return 'C'
}

export function parseNutrient(v) {
  if (typeof v === 'number') return isNaN(v) ? 0 : v
  if (!v) return 0
  const cleaned = String(v).replace(/[^\d.]/g, '')
  return parseFloat(cleaned) || 0
}

export function normalizePrefKey(k) {
  const lk = String(k || '').trim().toLowerCase().replace(/[_\s-]+/g, '')
  if (lk === 'theme' || lk === 'darkmode' || lk === 'lightmode' || lk === 'appearance') return 'theme'
  if (lk.includes('accent') || lk === 'color' || lk === 'themecolor') return 'accentColor'
  if (lk.includes('font') || lk === 'size' || lk === 'fontsize') return 'fontSize'
  if (lk.includes('compact')) return 'compactMode'
  if (lk === 'language' || lk === 'applanguage' || lk === 'interfacelanguage') return 'appLanguage'
  if (lk === 'ailanguage') return 'aiLanguage'
  if (lk === 'aistyle') return 'aiStyle'
  if (lk.includes('timeformat') || lk === 'time') return 'timeFormat'
  if (lk.includes('firstday') || lk.includes('startofweek')) return 'firstDay'
  if (lk.includes('dailytip')) return 'dailyTipEnabled'
  if (lk.includes('classnotif')) return 'axon_class_notify'
  if (lk.includes('examnotif')) return 'axon_exam_notify'
  if (lk.includes('notifyminute') || lk.includes('leadtime')) return 'axon_notify_minutes'
  return k
}

export function normalizePrefValue(normKey, val) {
  let s = String(val || '').trim().toLowerCase()
  if (normKey === 'theme') {
    if (s.includes('dark')) return 'dark'
    if (s.includes('light')) return 'light'
    if (s.includes('sys') || s.includes('auto')) return 'system'
    return s
  }
  if (normKey === 'compactMode' || normKey === 'dailyTipEnabled' || normKey === 'axon_class_notify' || normKey === 'axon_exam_notify') {
    if (s === 'true' || s.includes('enable') || s.includes('on') || s.includes('yes')) return 'true'
    if (s === 'false' || s.includes('disable') || s.includes('off') || s.includes('no')) return 'false'
    return s
  }
  if (normKey === 'appLanguage') {
    if (s.includes('zh') || s.includes('中文') || s.includes('chinese')) return 'zh'
    if (s.includes('en') || s.includes('eng')) return 'en'
    return s
  }
  if (normKey === 'timeFormat') {
    if (s.includes('12')) return '12hr'
    if (s.includes('24')) return '24hr'
    return s
  }
  if (normKey === 'firstDay') {
    if (s.includes('sun')) return 'Sunday'
    if (s.includes('mon')) return 'Monday'
    return s
  }
  if (normKey === 'fontSize') {
    if (s.includes('sm')) return 'small'
    if (s.includes('lg') || s.includes('big') || s.includes('lar')) return 'large'
    return 'medium'
  }
  return String(val).trim()
}

export function extractDateFromText(text = '') {
  if (!text) return null
  const isoMatch = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/)
  if (isoMatch && isoMatch[1] !== '2026-10-15') return isoMatch[1]

  const monthNames = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
  }
  const currentYear = String(new Date().getFullYear())
  const datePattern = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+(20\d{2}))?\b/i
  const dmMatch = text.match(datePattern)
  if (dmMatch) {
    const day = dmMatch[1].padStart(2, '0')
    const mon = monthNames[dmMatch[2].slice(0, 3).toLowerCase()] || '01'
    const yr = dmMatch[3] || currentYear
    return `${yr}-${mon}-${day}`
  }

  const zhDateMatch = text.match(/(?:(\d{4})年)?\s*(\d{1,2})月(\d{1,2})日/)
  if (zhDateMatch) {
    const yr = zhDateMatch[1] || currentYear
    const mon = String(zhDateMatch[2]).padStart(2, '0')
    const day = String(zhDateMatch[3]).padStart(2, '0')
    return `${yr}-${mon}-${day}`
  }

  if (/tomorrow|明天|esok/i.test(text)) {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return d.toISOString().split('T')[0]
  }

  return null
}
