// Multi-university grading scale registry with TAR UMT as default preset

export const GRADING_SYSTEM_STORAGE_KEY = 'axon_grading_system'

export const GRADING_SYSTEMS = {
  tarumt: {
    id: 'tarumt',
    name: 'TAR UMT Grading Scale',
    shortName: 'TAR UMT (5.6)',
    subtitle: '5.6 Standard Scale · June 2023 Intake & Onwards',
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
    name: 'Malaysian Public Universities (UM / USM / UTM / UPM)',
    shortName: 'MY Public (4.0)',
    subtitle: 'Standard 4.0 Scale · UM, USM, UTM, UPM, UKM',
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
    name: 'Malaysian Private Universities (UTAR / MMU / Sunway)',
    shortName: 'UTAR / MMU / Private',
    subtitle: 'Standard 4.0 Scale · 3.67 First Class Honours',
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
    name: 'US / International 4.0 Scale',
    shortName: 'US / Intl (4.0)',
    subtitle: 'Standard 90/80/70/60 International 4.0 Scale',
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

export function getGradingSystem(systemId) {
  const resolved = systemId && GRADING_SYSTEMS[systemId] ? systemId : getActiveGradingSystemId()
  return GRADING_SYSTEMS[resolved] || GRADING_SYSTEMS.tarumt
}
