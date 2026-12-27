import { describe, it, expect } from 'vitest'
import {
  GRADING_SYSTEMS,
  getGradePoint,
  getGradeFromMark,
  calculateSemesterGPA,
  calculateOverallCGPA,
  getAcademicStanding
} from '../tarumtGrading'

describe('Multi-university grading systems & CGPA engine', () => {
  it('calculates TAR UMT GPA and CGPA accurately', () => {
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

  it('supports Malaysian Public University scale (3.70 for A- and C-/D grades)', () => {
    expect(getGradePoint('A-', 'malaysia_public')).toBe(3.7)
    expect(getGradePoint('A-', 'tarumt')).toBe(3.67)
    expect(getGradePoint('C-', 'malaysia_public')).toBe(1.7)
    expect(getGradeFromMark(46, 'malaysia_public').grade).toBe('C-')
    expect(getGradeFromMark(46, 'tarumt').grade).toBe('F')
  })

  it('supports US / International 4.0 scale mark cutoffs', () => {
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
})
