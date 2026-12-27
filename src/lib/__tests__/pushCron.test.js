import { describe, it, expect } from 'vitest'
import {
  DEFAULT_TIME_ZONE,
  resolveSafeTimeZone,
  getZonedParts,
  zonedDate,
  isDue,
  addDays,
  runInBatches
} from '../../../api/send-push.js'

describe('Push cron multi-timezone scheduling & batching', () => {
  it('falls back safely for invalid IANA timezones', () => {
    expect(resolveSafeTimeZone('Asia/Tokyo')).toBe('Asia/Tokyo')
    expect(resolveSafeTimeZone('Invalid/Zone')).toBe(DEFAULT_TIME_ZONE)
    expect(resolveSafeTimeZone('')).toBe(DEFAULT_TIME_ZONE)
  })

  it('converts wall-clock date+time to accurate UTC across timezones', () => {
    // 2026-10-15 09:00 in Kuala Lumpur (+08:00) === 2026-10-15T01:00:00.000Z
    const klDate = zonedDate('2026-10-15', '09:00', 'Asia/Kuala_Lumpur')
    expect(klDate.toISOString()).toBe('2026-10-15T01:00:00.000Z')

    // 2026-10-15 09:00 in UTC === 2026-10-15T09:00:00.000Z
    const utcDate = zonedDate('2026-10-15', '09:00', 'UTC')
    expect(utcDate.toISOString()).toBe('2026-10-15T09:00:00.000Z')

    const parts = getZonedParts(new Date('2026-10-15T01:00:00.000Z'), 'Asia/Kuala_Lumpur')
    expect(parts.date).toBe('2026-10-15')
    expect(parts.time).toBe('09:00')
    expect(parts.weekday).toBe('Thursday')
  })

  it('respects late-delivery window boundaries and date math', () => {
    const scheduled = new Date('2026-10-15T01:00:00.000Z')
    expect(isDue(scheduled.getTime() - 1000, scheduled, 10)).toBe(false)
    expect(isDue(scheduled.getTime(), scheduled, 10)).toBe(true)
    expect(isDue(scheduled.getTime() + 10 * 60 * 1000, scheduled, 10)).toBe(true)
    expect(isDue(scheduled.getTime() + 11 * 60 * 1000, scheduled, 10)).toBe(false)
    expect(addDays('2026-10-30', 3)).toBe('2026-11-02')
  })

  it('executes push workers in bounded concurrency batches without exceeding batchSize', async () => {
    let active = 0
    let maxActive = 0
    const items = Array.from({ length: 12 }, (_, i) => i)

    const output = await runInBatches(items, 4, async (n) => {
      active += 1
      if (active > maxActive) maxActive = active
      await new Promise(resolve => setTimeout(resolve, 5))
      active -= 1
      return n * 2
    })

    expect(maxActive).toBeLessThanOrEqual(4)
    expect(output).toEqual(items.map(n => n * 2))
  })
})
