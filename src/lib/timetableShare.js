// Zero-DB-migration timetable sharing (URL-safe compact encoding) & Common Free-Slot Finder

export const SHARE_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const SHARE_PREFIX = 'AXON-TT:'

export function timeToMinutes(timeStr) {
  if (!timeStr) return null
  const m = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})/)
  if (!m) return null
  const h = parseInt(m[1], 10)
  const min = parseInt(m[2], 10)
  if (h < 0 || h > 23 || min < 0 || min > 59) return null
  return h * 60 + min
}

export function minutesToTime(totalMinutes) {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str)
  let binary = ''
  bytes.forEach(b => { binary += String.fromCharCode(b) })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(b64) {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

export function encodeTimetableShare(ownerName = 'Student', classes = []) {
  const safeName = String(ownerName || 'Student').trim().slice(0, 40)
  const compactClasses = (Array.isArray(classes) ? classes : [])
    .filter(c => !c?.is_replacement && SHARE_DAYS.includes(c?.day))
    .map(c => {
      const s = timeToMinutes(c.start_time)
      const e = timeToMinutes(c.end_time)
      if (s === null || e === null || e <= s) return null
      return [
        SHARE_DAYS.indexOf(c.day),
        s,
        e,
        String(c.subject || 'Class').trim().slice(0, 40),
        String(c.class_type || 'L').trim().slice(0, 4),
        String(c.classroom || c.venue || '').trim().slice(0, 24)
      ]
    })
    .filter(Boolean)
    .slice(0, 80)

  const payload = { v: 1, n: safeName, c: compactClasses }
  return toBase64Url(JSON.stringify(payload))
}

export function extractShareToken(rawInput = '') {
  const trimmed = String(rawInput || '').trim()
  if (!trimmed) return ''
  if (trimmed.startsWith(SHARE_PREFIX)) return trimmed.slice(SHARE_PREFIX.length).trim()
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed)
      return url.searchParams.get('d') || url.searchParams.get('compare') || ''
    }
  } catch (_) {}
  return trimmed
}

export function decodeTimetableShare(rawInput) {
  const token = extractShareToken(rawInput)
  if (!token || token.length > 16000) return null
  try {
    const parsed = JSON.parse(fromBase64Url(token))
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.c)) return null
    const classes = parsed.c
      .filter(row => Array.isArray(row) && row.length >= 4)
      .map((row, idx) => {
        const [dayIdx, startMin, endMin, subject, classType, classroom] = row
        const day = SHARE_DAYS[dayIdx]
        if (!day || !Number.isFinite(startMin) || !Number.isFinite(endMin) || endMin <= startMin) return null
        return {
          id: `shared-${idx}`,
          day,
          start_time: minutesToTime(startMin),
          end_time: minutesToTime(endMin),
          subject: String(subject || 'Class').slice(0, 60),
          class_type: String(classType || 'L').slice(0, 6),
          classroom: String(classroom || '').slice(0, 40)
        }
      })
      .filter(Boolean)
    return {
      name: String(parsed.n || 'Friend').slice(0, 50),
      classes
    }
  } catch {
    return null
  }
}

export function buildShareUrl(origin, token) {
  const cleanOrigin = (origin || 'https://axon-com.vercel.app').replace(/\/$/, '')
  return `${cleanOrigin}/share/timetable?d=${encodeURIComponent(token)}`
}

export function formatShareCode(token) {
  return `${SHARE_PREFIX}${token}`
}

/**
 * Given an array of class lists (e.g. [myClasses, friend1Classes, friend2Classes]),
 * merges all busy intervals per day and returns the overlapping FREE windows.
 */
export function findCommonFreeSlots(schedules = [], options = {}) {
  const {
    startHour = 8,
    endHour = 20,
    minDurationMin = 60,
    days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
  } = options

  const dayStart = Math.max(0, startHour * 60)
  const dayEnd = Math.min(24 * 60, endHour * 60)
  if (dayEnd <= dayStart) return {}

  const allClasses = schedules.flat().filter(Boolean)
  const result = {}

  for (const day of days) {
    const busy = allClasses
      .filter(c => c.day === day)
      .map(c => {
        const s = timeToMinutes(c.start_time)
        const e = timeToMinutes(c.end_time)
        if (s === null || e === null || e <= s) return null
        return [Math.max(dayStart, s), Math.min(dayEnd, e)]
      })
      .filter(interval => interval && interval[1] > interval[0])
      .sort((a, b) => a[0] - b[0])

    // Merge overlapping busy intervals
    const merged = []
    for (const interval of busy) {
      if (!merged.length || interval[0] > merged[merged.length - 1][1]) {
        merged.push([...interval])
      } else {
        merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], interval[1])
      }
    }

    // Invert busy intervals into free slots
    const free = []
    let cursor = dayStart
    for (const [bStart, bEnd] of merged) {
      if (bStart - cursor >= minDurationMin) {
        free.push({
          start: minutesToTime(cursor),
          end: minutesToTime(bEnd === cursor ? cursor : bStart),
          durationMin: bStart - cursor
        })
      }
      cursor = Math.max(cursor, bEnd)
    }
    if (dayEnd - cursor >= minDurationMin) {
      free.push({
        start: minutesToTime(cursor),
        end: minutesToTime(dayEnd),
        durationMin: dayEnd - cursor
      })
    }

    result[day] = free
  }

  return result
}
