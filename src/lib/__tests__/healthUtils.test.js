import { describe, it, expect } from 'vitest'
import { calculateStreakAndStats, getLevelInfo } from '../exerciseUtils'
import { calculateDayNutrition, getMealTypeFromTime, formatMealTime } from '../nutritionUtils'

describe('Exercise streak, freeze shield, and XP engine', () => {
  it('computes consecutive streaks and bridges 1 missed day using a freeze shield', () => {
    const logs = [
      { log_date: '2026-10-10', activity_type: 'Gym', xp_earned: 20 },
      { log_date: '2026-10-11', activity_type: 'Run', xp_earned: 20 },
      // 2026-10-12 missed -> protected by freeze
      { log_date: '2026-10-13', activity_type: 'Yoga', xp_earned: 20 }
    ]

    const stats = calculateStreakAndStats(logs, 4, 2, '2026-10-13', 0, ['2026-10-12'])
    expect(stats.currentStreak).toBe(3)
    expect(stats.longestStreak).toBe(3)
    expect(stats.isCheckedInToday).toBe(true)
    expect(stats.frozenDates).toContain('2026-10-12')
    expect(stats.badgeStatuses.find(b => b.id === '3_day')?.unlocked).toBe(true)
    expect(stats.badgeStatuses.find(b => b.id === 'variety_3')?.unlocked).toBe(true)
  })

  it('calculates levels monotonically from XP', () => {
    const lvl1 = getLevelInfo(0)
    const lvlHigher = getLevelInfo(400)
    expect(lvl1.level).toBe(1)
    expect(lvlHigher.level).toBeGreaterThan(lvl1.level)
  })
})

describe('Nutrition calculation & meal time helpers', () => {
  it('infers meal type from 24-hour clock time', () => {
    expect(getMealTypeFromTime('08:30')).toBe('Breakfast')
    expect(getMealTypeFromTime('12:45')).toBe('Lunch')
    expect(getMealTypeFromTime('19:15')).toBe('Dinner')
    expect(getMealTypeFromTime('15:30')).toBe('Snack')
  })

  it('formats meal times and aggregates daily macros accurately', () => {
    expect(formatMealTime('13:05')).toContain('1:05')
    const logs = [
      { date: '2026-10-13', name: 'Chicken Rice', calories: 650, protein: 42, carbs: 70, fats: 18, meal_type: 'Lunch' },
      { date: '2026-10-13', name: 'Greek Yogurt', calories: 150, protein: 15, carbs: 12, fats: 4, meal_type: 'Snack' },
      { date: '2026-10-12', name: 'Old Meal', calories: 900, protein: 30, carbs: 100, fats: 30, meal_type: 'Dinner' }
    ]
    const day = calculateDayNutrition(logs, '2026-10-13', { calories: 2000, protein: 120, carbs: 250, fats: 65 })
    expect(day.consumedCalories).toBe(800)
    expect(day.consumedProtein).toBe(57)
    expect(day.consumedCarbs).toBe(82)
    expect(day.consumedFats).toBe(22)
    expect(day.remainingCalories).toBe(1200)
    expect(day.dayLogs).toHaveLength(2)
  })
})
