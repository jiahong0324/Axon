// RFC 5545 (.ics) Calendar Exporter for Axon Timetables & Exams

const DAY_TO_RRULE = {
  Sunday: 'SU',
  Monday: 'MO',
  Tuesday: 'TU',
  Wednesday: 'WE',
  Thursday: 'TH',
  Friday: 'FR',
  Saturday: 'SA'
}

const DAY_TO_JS_INDEX = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6
}

export function escapeIcsText(value = '') {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

function parseTimeHHMM(timeStr) {
  if (!timeStr) return null
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})/)
  if (!match) return null
  const hours = Math.min(23, Math.max(0, parseInt(match[1], 10)))
  const minutes = Math.min(59, Math.max(0, parseInt(match[2], 10)))
  return { hours, minutes }
}

function formatLocalDateTime(dateObj, hours, minutes) {
  return `${dateObj.getFullYear()}${pad2(dateObj.getMonth() + 1)}${pad2(dateObj.getDate())}T${pad2(hours)}${pad2(minutes)}00`
}

function formatUtcStamp(date = new Date()) {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
}

function resolveBaseDate(dateStr) {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

function nextOccurrenceOnOrAfter(baseDate, targetDayIndex) {
  const result = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate())
  const diff = (targetDayIndex - result.getDay() + 7) % 7
  result.setDate(result.getDate() + diff)
  return result
}

export function buildTimetableIcs(classes = [], options = {}) {
  const {
    calendarName = 'Axon Timetable',
    semesterStartDate = '',
    semesterEndDate = '',
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kuala_Lumpur',
    weeksDefault = 14
  } = options

  const stamp = formatUtcStamp()
  const baseStart = resolveBaseDate(semesterStartDate)
  const untilDate = semesterEndDate && /^\d{4}-\d{2}-\d{2}$/.test(semesterEndDate)
    ? resolveBaseDate(semesterEndDate)
    : new Date(baseStart.getFullYear(), baseStart.getMonth(), baseStart.getDate() + weeksDefault * 7)
  const untilStr = `${untilDate.getFullYear()}${pad2(untilDate.getMonth() + 1)}${pad2(untilDate.getDate())}T235959Z`

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Axon//Student Academic Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    `X-WR-TIMEZONE:${escapeIcsText(timeZone)}`
  ]

  classes.forEach((cls, idx) => {
    const dayKey = cls?.day
    const rruleDay = DAY_TO_RRULE[dayKey]
    const dayIdx = DAY_TO_JS_INDEX[dayKey]
    const start = parseTimeHHMM(cls?.start_time)
    const end = parseTimeHHMM(cls?.end_time) || (start ? { hours: Math.min(23, start.hours + 1), minutes: start.minutes } : null)
    if (!start || !end) return

    const summary = cls.class_type
      ? `${cls.subject || 'Class'} [${cls.class_type}]`
      : (cls.subject || 'Class')
    const location = cls.classroom || cls.venue || ''
    const descParts = []
    if (cls.lecturer) descParts.push(`Lecturer: ${cls.lecturer}`)
    if (cls.class_type) descParts.push(`Type: ${cls.class_type}`)
    if (cls.notes) descParts.push(cls.notes)

    const uid = `axon-class-${cls.id || idx}-${Date.now()}@axon-com.vercel.app`

    if (cls.is_replacement && cls.date && /^\d{4}-\d{2}-\d{2}$/.test(cls.date)) {
      const eventDate = resolveBaseDate(cls.date)
      lines.push(
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${stamp}`,
        `DTSTART;TZID=${timeZone}:${formatLocalDateTime(eventDate, start.hours, start.minutes)}`,
        `DTEND;TZID=${timeZone}:${formatLocalDateTime(eventDate, end.hours, end.minutes)}`,
        `SUMMARY:${escapeIcsText(`${summary} (Replacement)`)}`,
        ...(location ? [`LOCATION:${escapeIcsText(location)}`] : []),
        ...(descParts.length ? [`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`] : []),
        'BEGIN:VALARM',
        'TRIGGER:-PT15M',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`${summary} starts in 15 minutes`)}`,
        'END:VALARM',
        'END:VEVENT'
      )
      return
    }

    if (rruleDay === undefined || dayIdx === undefined) return
    const firstDate = nextOccurrenceOnOrAfter(baseStart, dayIdx)

    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=${timeZone}:${formatLocalDateTime(firstDate, start.hours, start.minutes)}`,
      `DTEND;TZID=${timeZone}:${formatLocalDateTime(firstDate, end.hours, end.minutes)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${rruleDay};UNTIL=${untilStr}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      ...(location ? [`LOCATION:${escapeIcsText(location)}`] : []),
      ...(descParts.length ? [`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`] : []),
      'BEGIN:VALARM',
      'TRIGGER:-PT15M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`${summary} starts in 15 minutes`)}`,
      'END:VALARM',
      'END:VEVENT'
    )
  })

  lines.push('END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}

export function buildExamsIcs(exams = [], options = {}) {
  const {
    calendarName = 'Axon Exams',
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kuala_Lumpur'
  } = options
  const stamp = formatUtcStamp()

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Axon//Student Academic Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    `X-WR-TIMEZONE:${escapeIcsText(timeZone)}`
  ]

  exams.forEach((exam, idx) => {
    if (!exam?.exam_date || !/^\d{4}-\d{2}-\d{2}$/.test(exam.exam_date)) return
    const dateObj = resolveBaseDate(exam.exam_date)
    const start = parseTimeHHMM(exam.start_time) || { hours: 9, minutes: 0 }
    const end = parseTimeHHMM(exam.end_time) || { hours: Math.min(23, start.hours + 2), minutes: start.minutes }

    const summary = `${exam.subject || 'Exam'}${exam.exam_type ? ` (${exam.exam_type})` : ''}`
    const descParts = []
    if (exam.exam_type) descParts.push(`Type: ${exam.exam_type}`)
    if (exam.notes) descParts.push(exam.notes)

    lines.push(
      'BEGIN:VEVENT',
      `UID:axon-exam-${exam.id || idx}-${Date.now()}@axon-com.vercel.app`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=${timeZone}:${formatLocalDateTime(dateObj, start.hours, start.minutes)}`,
      `DTEND;TZID=${timeZone}:${formatLocalDateTime(dateObj, end.hours, end.minutes)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      ...(exam.venue ? [`LOCATION:${escapeIcsText(exam.venue)}`] : []),
      ...(descParts.length ? [`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`] : []),
      'BEGIN:VALARM',
      'TRIGGER:-P1D',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`${summary} is tomorrow`)}`,
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:-PT1H',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`${summary} starts in 1 hour`)}`,
      'END:VALARM',
      'END:VEVENT'
    )
  })

  lines.push('END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}

export function downloadIcsFile(icsContent, filename = 'axon-schedule.ics') {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.ics') ? filename : `${filename}.ics`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
