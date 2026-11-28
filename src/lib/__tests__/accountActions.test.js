import { describe, it, expect } from 'vitest'
import {
  parseAccountActions,
  isReadOnlyIntent,
  hasMutationIntent,
  isDestructiveAction,
  normalizeTime,
  normalizeDay
} from '../accountActions.js'

const timetableMd = `Here is your timetable:
| TYPE | COURSE | DAY | TIME | VENUE | LECTURER |
| --- | --- | --- | --- | --- | --- |
| L | ADVANCED DISCRETE MATHEMATICS | Monday | 08:00-10:00 | DK 4 | Ms Chong Voon Niang |
| L | OPERATING SYSTEMS | Tuesday | 10:00 to 12:00 | | Ms Chin Chai Lim |`

describe('accountActions parser & intent guards', () => {
  it('blocks table fallback and rogue tags on read-only timetable queries', () => {
    expect(isReadOnlyIntent('show me my timetable')).toBe(true)
    expect(isReadOnlyIntent('显示我的课表')).toBe(true)
    expect(isReadOnlyIntent('how do I turn on dark mode?')).toBe(true)

    expect(parseAccountActions(timetableMd, 'show me my timetable')).toEqual([])
    expect(parseAccountActions(timetableMd, '显示我的课表')).toEqual([])
    expect(parseAccountActions(timetableMd, '我的时间表')).toEqual([])
    expect(
      parseAccountActions(
        timetableMd + '\n<axon_action>{"type":"add_class","data":{"subject":"Math","day":"Monday","start_time":"08:00"}}</axon_action>',
        'show me my timetable'
      )
    ).toEqual([])
  })

  it('blocks table fallback on read-only exam and settings queries', () => {
    const examTable = '| COURSE | DATE | TIME |\n|---|---|---|\n| Math | 2026-12-01 | 09:00 |'
    expect(parseAccountActions(examTable, 'list my exams')).toEqual([])
    expect(parseAccountActions('Go to Settings to turn on dark mode.', 'how do I turn on dark mode?')).toEqual([])
  })

  it('parses class additions with to-ranges and preserves empty venue columns', () => {
    expect(hasMutationIntent('add these classes to my timetable')).toBe(true)
    const res = parseAccountActions('✅ Added to your timetable\n' + timetableMd, 'add these classes to my timetable')
    expect(res).toHaveLength(2)
    expect(res[0].type).toBe('add_class')
    expect(res[0].data.start_time).toBe('08:00')
    expect(res[0].data.end_time).toBe('10:00')
    expect(res[1].data.start_time).toBe('10:00')
    expect(res[1].data.end_time).toBe('12:00')
    expect(res[1].data.classroom).toBe('TBA')
    expect(res[1].data.lecturer).toBe('Ms Chin Chai Lim')
  })

  it('allows image-upload timetable imports without explicit text prompt', () => {
    const res = parseAccountActions(timetableMd, '', { image_url: 'data:image/jpeg;base64,abc' })
    expect(res).toHaveLength(2)
  })

  it('detects destructive actions for confirmation holding', () => {
    expect(isDestructiveAction({ type: 'delete_class', data: { subject: 'Math' } })).toBe(true)
    expect(isDestructiveAction({ type: 'add_class', data: { subject: 'Math' } })).toBe(false)
  })

  it('normalizes days and time ranges without breaking on "to"', () => {
    expect(normalizeDay('星期二')).toBe('Tuesday')
    expect(normalizeTime('10:00 to 12:00')).toBe('10:00')
    expect(normalizeTime('2:30pm')).toBe('14:30')
  })
})
