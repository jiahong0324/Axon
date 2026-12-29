import { describe, it, expect } from 'vitest'
import {
  GRADING_SYSTEMS,
  getGradePoint,
  getGradeFromMark,
  calculateSemesterGPA,
  calculateOverallCGPA,
  getAcademicStanding,
  normalizeCustomGrades,
  serializeCustomGrades,
  parseCustomGrades,
  gradesMatchPreset
} from '../tarumtGrading'

describe('Grading systems, custom scales & CGPA engine', () => {
  it('calculates default standard GPA and CGPA accurately', () => {
    const courses = [
      { credit_hours: 3, grade: 'A' },   // 12.00
      { credit_hours: 3, grade: 'A-' },  // 11.01
      { credit_hours: 4, grade: 'B+' }   // 13.32
    ]
    const sem = calculateSemesterGPA(courses, 'tarumt')
    expect(sem.totalCredits).toBe(10)
    expect(sem.gpa).toBe('3.6330')

    const overall = calculateOverallCGPA([
      { courses },
      { courses: [{ credit_hours: 4, grade: 'A+' }] }
    ], 'tarumt')
    expect(overall.overallCredits).toBe(14)
    expect(Number(overall.cgpa)).toBeCloseTo((12 + 11.01 + 13.32 + 16) / 14, 3)
  })

  it('supports Public 4.0 scale (3.70 for A- and C-/D grades)', () => {
    expect(getGradePoint('A-', 'malaysia_public')).toBe(3.7)
    expect(getGradePoint('A-', 'tarumt')).toBe(3.67)
    expect(getGradePoint('C-', 'malaysia_public')).toBe(1.7)
    expect(getGradeFromMark(46, 'malaysia_public').grade).toBe('C-')
    expect(getGradeFromMark(46, 'tarumt').grade).toBe('F')
  })

  it('supports International 4.0 scale mark cutoffs', () => {
    expect(getGradeFromMark(94, 'us_international').grade).toBe('A')
    expect(getGradeFromMark(98, 'us_international').grade).toBe('A+')
    expect(getGradeFromMark(65, 'us_international').grade).toBe('D')
    expect(getGradeFromMark(55, 'us_international').grade).toBe('F')
  })

  it('computes academic standing thresholds per selected grading system', () => {
    expect(getAcademicStanding(3.72, 30, 'tarumt').title).toBe('Second Class Upper Honours')
    expect(getAcademicStanding(3.72, 30, 'malaysia_public').title).toBe('First Class Honours')
    expect(getAcademicStanding(3.72, 30, 'malaysia_private').title).toBe('First Class Honours')
    expect(getAcademicStanding(1.85, 18, 'tarumt').title).toBe('Academic Probation Risk')
    expect(Object.keys(GRADING_SYSTEMS).length).toBeGreaterThanOrEqual(4)
  })

  it('normalizes, sorts, derives ranges, and round-trips custom grading scales', () => {
    const raw = [
      { grade: 'f', minMark: 0, point: 0 },
      { grade: 'a', minMark: 85, point: 4.0 },
      { grade: 'b', minMark: 70, point: 3.2 },
      { grade: 'b', minMark: 60, point: 2.5 } // duplicate ignored
    ]
    const normalized = normalizeCustomGrades(raw)
    expect(normalized.map(g => g.grade)).toEqual(['A', 'B', 'F'])
    expect(normalized.map(g => g.markRange)).toEqual(['85 - 100', '70 - 84', '0 - 69'])

    const serialized = serializeCustomGrades(normalized)
    const parsed = parseCustomGrades(serialized)
    expect(parsed).toEqual(normalized)

    const customSystem = { ...GRADING_SYSTEMS.tarumt, grades: parsed, isCustom: true }
    expect(getGradeFromMark(85, customSystem).grade).toBe('A')
    expect(getGradeFromMark(72, customSystem).grade).toBe('B')
    expect(getGradePoint('B', customSystem)).toBe(3.2)
    expect(gradesMatchPreset(GRADING_SYSTEMS.tarumt.grades, 'tarumt')).toBe(true)
    expect(gradesMatchPreset(parsed, 'tarumt')).toBe(false)
  })

  it('does not mention TAR UMT in UI-facing preset labels', () => {
    for (const preset of Object.values(GRADING_SYSTEMS)) {
      expect(preset.name).not.toMatch(/TAR\s*UMT/i)
      expect(preset.shortName).not.toMatch(/TAR\s*UMT/i)
      expect(preset.subtitle).not.toMatch(/TAR\s*UMT|5\.6/i)
    }
  })
})
