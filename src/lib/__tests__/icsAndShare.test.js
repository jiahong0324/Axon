import { describe, it, expect } from 'vitest'
import { buildTimetableIcs, buildExamsIcs, escapeIcsText } from '../icsExport'
import {
  encodeTimetableShare,
  decodeTimetableShare,
  buildShareUrl,
  formatShareCode,
  findCommonFreeSlots
} from '../timetableShare'

describe('ICS Calendar Exporter', () => {
  it('escapes RFC 5545 special characters cleanly', () => {
    expect(escapeIcsText('Room A, Block B; Floor 2\nBring ID')).toBe('Room A\\, Block B\\; Floor 2\\nBring ID')
  })

  it('generates valid VCALENDAR weekly recurrence for classes and single events for replacements', () => {
    const ics = buildTimetableIcs([
      { id: '1', subject: 'BACS2023 Algorithms', day: 'Monday', start_time: '09:00', end_time: '11:00', class_type: 'L', classroom: 'DK A', lecturer: 'Dr Tan' },
      { id: '2', subject: 'Makeup Lab', day: 'Friday', date: '2026-10-16', is_replacement: true, start_time: '14:00', end_time: '16:00', class_type: 'P', classroom: 'Lab 3' }
    ], {
      calendarName: 'Sem 1',
      semesterStartDate: '2026-10-05',
      semesterEndDate: '2026-12-20',
      timeZone: 'Asia/Kuala_Lumpur'
    })

    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20261220T235959Z')
    expect(ics).toContain('SUMMARY:BACS2023 Algorithms [L]')
    expect(ics).toContain('SUMMARY:Makeup Lab [P] (Replacement)')
    expect(ics).toContain('END:VCALENDAR')
  })

  it('generates valid VEVENTs with reminders for exams', () => {
    const ics = buildExamsIcs([
      { id: 'ex1', subject: 'Operating Systems', exam_type: 'Final', exam_date: '2026-12-10', start_time: '09:00', end_time: '11:00', venue: 'Main Hall' }
    ], { timeZone: 'Asia/Kuala_Lumpur' })

    expect(ics).toContain('DTSTART;TZID=Asia/Kuala_Lumpur:20261210T090000')
    expect(ics).toContain('LOCATION:Main Hall')
    expect(ics).toContain('TRIGGER:-P1D')
    expect(ics).toContain('TRIGGER:-PT1H')
  })
})

describe('Timetable Sharing & Common Free-Slot Finder', () => {
  const myClasses = [
    { day: 'Monday', start_time: '09:00', end_time: '11:00', subject: 'Algorithms', class_type: 'L', classroom: 'DK1' },
    { day: 'Monday', start_time: '14:00', end_time: '16:00', subject: 'OS Lab', class_type: 'P', classroom: 'Lab2' }
  ]
  const friendClasses = [
    { day: 'Monday', start_time: '10:00', end_time: '12:00', subject: 'Networks', class_type: 'L', classroom: 'DK3' },
    { day: 'Monday', start_time: '15:00', end_time: '17:00', subject: 'Database', class_type: 'T', classroom: 'B201' }
  ]

  it('round-trips compact timetable tokens via both share URL and AXON-TT share code', () => {
    const token = encodeTimetableShare('Alex', myClasses)
    const fromUrl = decodeTimetableShare(buildShareUrl('https://axon-com.vercel.app', token))
    const fromCode = decodeTimetableShare(formatShareCode(token))

    expect(fromUrl?.name).toBe('Alex')
    expect(fromUrl?.classes).toHaveLength(2)
    expect(fromUrl?.classes[0].subject).toBe('Algorithms')
    expect(fromCode?.classes[1].start_time).toBe('14:00')
    expect(decodeTimetableShare('not-a-valid-token!!!')).toBeNull()
  })

  it('computes exact overlapping free slots across multiple friends', () => {
    const slots = findCommonFreeSlots([myClasses, friendClasses], {
      startHour: 8,
      endHour: 19,
      minDurationMin: 60,
      days: ['Monday']
    })

    // Busy union on Monday: 09:00-12:00 and 14:00-17:00
    // Free slots >= 60m within 08:00-19:00: 08:00-09:00 (60m), 12:00-14:00 (120m), 17:00-19:00 (120m)
    expect(slots.Monday).toEqual([
      { start: '08:00', end: '09:00', durationMin: 60 },
      { start: '12:00', end: '14:00', durationMin: 120 },
      { start: '17:00', end: '19:00', durationMin: 120 }
    ])
  })
})
