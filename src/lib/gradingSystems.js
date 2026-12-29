// Grading scale registry with default 4.0 preset and optional custom overrides

export const GRADING_SYSTEM_STORAGE_KEY = 'axon_grading_system'
export const CUSTOM_GRADES_STORAGE_KEY = 'axon_custom_grading_scale'

export const GRADING_SYSTEMS = {
  tarumt: {
    id: 'tarumt',
    name: 'Standard 4.0 Scale',
    shortName: 'Standard',
    subtitle: '4.0 Scale · 80+ Distinction · 50+ Pass',
    isDefault: true,
    firstClassThreshold: 3.75,
    upperSecondThreshold: 3.0,
    lowerSecondThreshold: 2.5,
    passThreshold: 2.0,
    grades: [
      { grade: 'A+', point: 4.0000, minMark: 90, markRange: '90 - 100', description: 'High Distinction' },
      { grade: 'A',  point: 4.0000, minMark: 80, markRange: '80 - 89',  description: 'Distinction' },
      { grade: 'A-', point: 3.6700, minMark: 75, markRange: '75 - 79',  description: 'Distinction' },
      { grade: 'B+', point: 3.3300, minMark: 70, markRange: '70 - 74',  description: 'Merit' },
      { grade: 'B',  point: 3.0000, minMark: 65, markRange: '65 - 69',  description: 'Merit' },
      { grade: 'B-', point: 2.6700, minMark: 60, markRange: '60 - 64',  description: 'Merit' },
      { grade: 'C+', point: 2.3300, minMark: 55, markRange: '55 - 59',  description: 'Pass' },
      { grade: 'C',  point: 2.0000, minMark: 50, markRange: '50 - 54',  description: 'Pass' },
      { grade: 'F',  point: 0.0000, minMark: 0,  markRange: '0 - 49',   description: 'Fail' }
    ]
  },
  malaysia_public: {
    id: 'malaysia_public',
    name: 'Public 4.0 Scale',
    shortName: 'Public 4.0',
    subtitle: 'Includes C-, D+, D · 3.70 First Class',
    firstClassThreshold: 3.70,
    upperSecondThreshold: 3.0,
    lowerSecondThreshold: 2.5,
    passThreshold: 2.0,
    grades: [
      { grade: 'A+', point: 4.0000, minMark: 90, markRange: '90 - 100', description: 'Distinction' },
      { grade: 'A',  point: 4.0000, minMark: 80, markRange: '80 - 89',  description: 'Distinction' },
      { grade: 'A-', point: 3.7000, minMark: 75, markRange: '75 - 79',  description: 'Distinction' },
      { grade: 'B+', point: 3.3000, minMark: 70, markRange: '70 - 74',  description: 'Good' },
      { grade: 'B',  point: 3.0000, minMark: 65, markRange: '65 - 69',  description: 'Good' },
      { grade: 'B-', point: 2.7000, minMark: 60, markRange: '60 - 64',  description: 'Good' },
      { grade: 'C+', point: 2.3000, minMark: 55, markRange: '55 - 59',  description: 'Pass' },
      { grade: 'C',  point: 2.0000, minMark: 50, markRange: '50 - 54',  description: 'Pass' },
      { grade: 'C-', point: 1.7000, minMark: 45, markRange: '45 - 49',  description: 'Conditional Pass' },
      { grade: 'D+', point: 1.3000, minMark: 40, markRange: '40 - 44',  description: 'Fail / Repeat' },
      { grade: 'D',  point: 1.0000, minMark: 35, markRange: '35 - 39',  description: 'Fail' },
      { grade: 'F',  point: 0.0000, minMark: 0,  markRange: '0 - 34',   description: 'Fail' }
    ]
  },
  malaysia_private: {
    id: 'malaysia_private',
    name: 'Private 4.0 Scale',
    shortName: 'Private 4.0',
    subtitle: 'Includes D (40 - 49) · 3.67 First Class',
    firstClassThreshold: 3.67,
    upperSecondThreshold: 3.0,
    lowerSecondThreshold: 2.5,
    passThreshold: 2.0,
    grades: [
      { grade: 'A+', point: 4.0000, minMark: 90, markRange: '90 - 100', description: 'High Distinction' },
      { grade: 'A',  point: 4.0000, minMark: 80, markRange: '80 - 89',  description: 'Distinction' },
      { grade: 'A-', point: 3.6700, minMark: 75, markRange: '75 - 79',  description: 'Distinction' },
      { grade: 'B+', point: 3.3300, minMark: 70, markRange: '70 - 74',  description: 'Merit' },
      { grade: 'B',  point: 3.0000, minMark: 65, markRange: '65 - 69',  description: 'Merit' },
      { grade: 'B-', point: 2.6700, minMark: 60, markRange: '60 - 64',  description: 'Merit' },
      { grade: 'C+', point: 2.3300, minMark: 55, markRange: '55 - 59',  description: 'Pass' },
      { grade: 'C',  point: 2.0000, minMark: 50, markRange: '50 - 54',  description: 'Pass' },
      { grade: 'D',  point: 1.0000, minMark: 40, markRange: '40 - 49',  description: 'Marginal Fail' },
      { grade: 'F',  point: 0.0000, minMark: 0,  markRange: '0 - 39',   description: 'Fail' }
    ]
  },
  us_international: {
    id: 'us_international',
    name: 'International 4.0 Scale',
    shortName: 'International 4.0',
    subtitle: '90 / 80 / 70 / 60 Cutoffs',
    firstClassThreshold: 3.70,
    upperSecondThreshold: 3.3,
    lowerSecondThreshold: 2.7,
    passThreshold: 2.0,
    grades: [
      { grade: 'A+', point: 4.0000, minMark: 97, markRange: '97 - 100', description: 'Summa Cum Laude' },
      { grade: 'A',  point: 4.0000, minMark: 93, markRange: '93 - 96',  description: 'Excellent' },
      { grade: 'A-', point: 3.7000, minMark: 90, markRange: '90 - 92',  description: 'Excellent' },
      { grade: 'B+', point: 3.3000, minMark: 87, markRange: '87 - 89',  description: 'Very Good' },
      { grade: 'B',  point: 3.0000, minMark: 83, markRange: '83 - 86',  description: 'Good' },
      { grade: 'B-', point: 2.7000, minMark: 80, markRange: '80 - 82',  description: 'Above Average' },
      { grade: 'C+', point: 2.3000, minMark: 77, markRange: '77 - 79',  description: 'Satisfactory' },
      { grade: 'C',  point: 2.0000, minMark: 73, markRange: '73 - 76',  description: 'Satisfactory' },
      { grade: 'C-', point: 1.7000, minMark: 70, markRange: '70 - 72',  description: 'Passing' },
      { grade: 'D',  point: 1.0000, minMark: 60, markRange: '60 - 69',  description: 'Minimum Pass' },
      { grade: 'F',  point: 0.0000, minMark: 0,  markRange: '0 - 59',   description: 'Fail' }
    ]
  }
}

export const GRADING_SYSTEM_LIST = Object.values(GRADING_SYSTEMS)

function defaultDescriptionForPoint(point) {
  if (point >= 3.67) return 'Distinction'
  if (point >= 2.67) return 'Merit'
  if (point >= 2.0) return 'Pass'
  return 'Fail'
}

function formatRangeBound(val) {
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(1)))
}

export function normalizeCustomGrades(rawGrades) {
  if (!Array.isArray(rawGrades) || rawGrades.length === 0) return null

  const seen = new Set()
  const cleaned = []

  for (const row of rawGrades) {
    if (!row || typeof row !== 'object') continue
    const grade = String(row.grade || '').trim().toUpperCase().slice(0, 6)
    if (!grade || seen.has(grade)) continue

    const rawPoint = Number(row.point)
    const rawMin = Number(row.minMark)
    if (!Number.isFinite(rawPoint) || !Number.isFinite(rawMin)) continue

    const point = Number(Math.min(5, Math.max(0, rawPoint)).toFixed(4))
    const minMark = Number(Math.min(100, Math.max(0, rawMin)).toFixed(1))

    seen.add(grade)
    cleaned.push({
      grade,
      point,
      minMark,
      description: String(row.description || '').trim() || defaultDescriptionForPoint(point)
    })
  }

  if (cleaned.length === 0) return null

  cleaned.sort((a, b) => {
    if (b.minMark !== a.minMark) return b.minMark - a.minMark
    return b.point - a.point
  })

  return cleaned.map((row, idx) => {
    let upper = 100
    if (idx > 0) {
      const prevMin = cleaned[idx - 1].minMark
      const step = Number.isInteger(prevMin) && Number.isInteger(row.minMark) ? 1 : 0.1
      upper = Math.max(row.minMark, Number((prevMin - step).toFixed(1)))
    }
    const markRange = upper <= row.minMark
      ? formatRangeBound(row.minMark)
      : `${formatRangeBound(row.minMark)} - ${formatRangeBound(upper)}`
    return {
      ...row,
      markRange
    }
  })
}

export function serializeCustomGrades(grades) {
  const normalized = normalizeCustomGrades(grades)
  if (!normalized) return ''
  return JSON.stringify(
    normalized.map(g => ({
      g: g.grade,
      p: g.point,
      m: g.minMark,
      ...(g.description ? { d: g.description } : {})
    }))
  )
}

export function parseCustomGrades(raw) {
  if (!raw) return null
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!Array.isArray(parsed) || parsed.length === 0) return null
    const expanded = parsed.map(item => {
      if (!item || typeof item !== 'object') return null
      if ('g' in item) {
        return { grade: item.g, point: item.p, minMark: item.m, description: item.d }
      }
      return item
    })
    return normalizeCustomGrades(expanded)
  } catch (_) {
    return null
  }
}

export function gradesMatchPreset(grades, presetId) {
  const preset = GRADING_SYSTEMS[presetId]
  const normalized = normalizeCustomGrades(grades)
  if (!preset || !normalized || normalized.length !== preset.grades.length) return false
  return normalized.every((row, i) => {
    const target = preset.grades[i]
    return (
      row.grade === target.grade &&
      Math.abs(row.point - target.point) < 1e-4 &&
      Math.abs(row.minMark - target.minMark) < 1e-4
    )
  })
}

export function getActiveGradingSystemId() {
  if (typeof localStorage === 'undefined') return 'tarumt'
  try {
    const saved = localStorage.getItem(GRADING_SYSTEM_STORAGE_KEY)
    if (saved && GRADING_SYSTEMS[saved]) return saved
  } catch (_) {}
  return 'tarumt'
}

export function setActiveGradingSystemId(systemId) {
  const validId = GRADING_SYSTEMS[systemId] ? systemId : 'tarumt'
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(GRADING_SYSTEM_STORAGE_KEY, validId)
    } catch (_) {}
  }
  return validId
}

export function getCustomGrades() {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(CUSTOM_GRADES_STORAGE_KEY)
    return parseCustomGrades(raw)
  } catch (_) {
    return null
  }
}

export function setCustomGrades(grades) {
  const serialized = serializeCustomGrades(grades)
  if (typeof localStorage !== 'undefined') {
    try {
      if (serialized) {
        localStorage.setItem(CUSTOM_GRADES_STORAGE_KEY, serialized)
      } else {
        localStorage.removeItem(CUSTOM_GRADES_STORAGE_KEY)
      }
    } catch (_) {}
  }
  return parseCustomGrades(serialized)
}

export function getActiveGradingSystem() {
  const presetId = getActiveGradingSystemId()
  const base = GRADING_SYSTEMS[presetId] || GRADING_SYSTEMS.tarumt
  const customGrades = getCustomGrades()
  if (customGrades && !gradesMatchPreset(customGrades, presetId)) {
    return {
      ...base,
      grades: customGrades,
      isCustom: true
    }
  }
  return {
    ...base,
    isCustom: false
  }
}

export function getGradingSystem(systemOrId) {
  if (systemOrId && typeof systemOrId === 'object' && Array.isArray(systemOrId.grades)) {
    return systemOrId
  }
  if (typeof systemOrId === 'string' && GRADING_SYSTEMS[systemOrId]) {
    return GRADING_SYSTEMS[systemOrId]
  }
  return getActiveGradingSystem()
}
