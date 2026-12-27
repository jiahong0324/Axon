import { getTodayStr } from '../exerciseUtils.js'
import { getTodayDateStr, getCurrentTimeStr } from '../nutritionUtils.js'
import {
  TIME_RANGE_SPLIT_RE,
  normalizeDay,
  normalizeTime,
  parseNutrient,
  extractDateFromText
} from './normalizers.js'

function getCol(parts, headers, pattern) {
  const idx = headers.findIndex(h => pattern.test(h))
  return idx >= 0 && parts[idx] ? parts[idx] : null
}

function splitTableRow(row) {
  const trimmed = String(row || '').trim()
  const cells = trimmed.split('|').map(s => s.trim())
  if (trimmed.startsWith('|')) cells.shift()
  if (trimmed.endsWith('|')) cells.pop()
  return cells
}

const MUTATION_INTENT_RE = /\b(add|create|insert|schedule|put|record|log|track|save|import|upload|update|edit|modify|change|set|enable|disable|turn\s+on|turn\s+off|switch|delete|remove|cancel|drop|clear|mark|complete|finish|did|ate|had|worked\s*out)\b|(?:添加|加课|新增|创建|安排|记录|打卡|导入|上传|修改|更新|更改|设置|开启|关闭|切换|删除|移除|取消|完成|吃了|运动了|tambah|rekod|kemas\s*kini|padam)/i

const READ_ONLY_INTENT_RE = /^(?:(?:please\s+|pls\s+|can\s+you\s+|could\s+you\s+|would\s+you\s+|help\s+me\s+)?(?:show|display|view|list|print|give\s+me|tell\s+me|what(?:'s|\s+is|\s+are)|how\s+(?:do|can|to)|why|when\s+is|where\s+is|who\s+is|check|see|look\s+at|summarize|summary|explain|compare|suggest|recommend|tunjuk|senarai|semak)\b|显示|查看|看看|列出|给我看|告诉我|什么是|有哪些|怎么|如何|总结|解释|推荐|建议)|\b(?:show\s+me\s+my|view\s+my|list\s+my|what\s+is\s+my|what\s+are\s+my|check\s+my|display\s+my)\b/i

const HOW_TO_QUESTION_RE = /^(?:please\s+|can\s+you\s+tell\s+me\s+)?(?:how\s+(?:do\s+i|can\s+i|to)|what\s+(?:is|are)|why\s+(?:is|are|do|does)|where\s+(?:is|are|can\s+i)|explain\s+how|怎么|如何|什么是|为什么|在哪里)/i

const ACTION_CONFIRMATION_HEADER_RE = /(?:✅|Added to your|Workout logged|Reminder created|Updated your|Deleted from your|Successfully recorded|已添加到|已记录到|打卡成功|已更新|已创建提醒)/i

export function hasMutationIntent(userPrompt = '') {
  if (!userPrompt || typeof userPrompt !== 'string') return false
  return MUTATION_INTENT_RE.test(userPrompt.trim())
}

export function isReadOnlyIntent(userPrompt = '') {
  if (!userPrompt || typeof userPrompt !== 'string') return false
  const trimmed = userPrompt.trim()
  if (!trimmed) return false
  if (HOW_TO_QUESTION_RE.test(trimmed)) return true
  if (hasMutationIntent(trimmed)) return false
  return READ_ONLY_INTENT_RE.test(trimmed)
}

export function isDestructiveAction(action) {
  return Boolean(action?.type && String(action.type).startsWith('delete_'))
}

/**
 * Fallback parser that reconstructs actions from markdown confirmation tables
 * with dynamic column position detection and flexible header names.
 */
export function parseTableFallback(content = '', userPrompt = '', contextMeta = {}) {
  if (isReadOnlyIntent(userPrompt)) return []
  const hasImage = Boolean(contextMeta?.hasImage || contextMeta?.image_url)
  if (!hasMutationIntent(userPrompt) && !hasImage && !ACTION_CONFIRMATION_HEADER_RE.test(content)) {
    return []
  }

  const actions = []
  const lines = content.split('\n').map(l => l.trim()).filter(l => l.startsWith('|'))
  if (lines.length < 2) return actions

  let headerIndex = -1
  let headers = []
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    if (!raw.replace(/[|\s\-:]/g, '')) continue
    const parts = splitTableRow(raw).map(s => s.toLowerCase())
    if (parts.filter(Boolean).length >= 2) {
      headerIndex = i
      headers = parts
      break
    }
  }

  if (headerIndex === -1 || headerIndex >= lines.length - 1) return actions

  const isClassTable = headers.some(h => /day|hari|星期|周期/i.test(h)) && headers.some(h => /time|masa|时间/i.test(h))
  const isWorkoutTable = headers.some(h => /activity|workout|exercise|运动|健身/i.test(h))
  const isDietTable = headers.some(h => /calorie|kcal|protein|热量|卡路里/i.test(h))
  const isExamTable = headers.some(h => /exam|test|quiz|考试|测验/i.test(h)) || (headers.some(h => /course|subject|科目/i.test(h)) && headers.some(h => /date|日期/i.test(h)) && !isClassTable)
  const isAssignTable = headers.some(h => /assignment|task|coursework|作业|任务/i.test(h)) || headers.some(h => /deadline|due|截止/i.test(h))
  const isSettingsTable = headers.some(h => /setting|preference|设置|偏好/i.test(h)) && headers.some(h => /value|status|值|状态/i.test(h))
  const isResultTable = headers.some(h => /grade|score|成绩/i.test(h)) && headers.some(h => /credit|学分/i.test(h))
  const isReminderTable = headers.some(h => /reminder|remind|提醒/i.test(h)) && headers.some(h => /time|时间/i.test(h))

  for (let i = headerIndex + 1; i < lines.length; i++) {
    const line = lines[i]
    if (!line.replace(/[|\s\-:]/g, '')) continue
    const parts = splitTableRow(line)
    if (parts.filter(Boolean).length < 2) continue

    if (isWorkoutTable) {
      const act = getCol(parts, headers, /activity|workout|exercise|运动/i) || parts[0]
      const rawDate = getCol(parts, headers, /date|日期/i)
      const date = (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && rawDate !== '2026-10-15') ? rawDate : getTodayStr()
      if (act && !/activity|workout/i.test(act)) {
        actions.push({
          type: 'log_exercise',
          data: { activity_type: act, log_date: date }
        })
        break
      }
    } else if (isClassTable) {
      const subj = getCol(parts, headers, /subject|course|class|module|name|科目/i) || parts[0]
      const rawDay = getCol(parts, headers, /day|hari|星期|周期/i)
      const day = normalizeDay(rawDay)
      const rawTime = getCol(parts, headers, /time|masa|时间/i)
      const room = getCol(parts, headers, /venue|room|loc|classroom|地点/i) || 'TBA'
      const lec = getCol(parts, headers, /lecturer|teacher|instructor|讲师/i) || 'TBA'
      const type = getCol(parts, headers, /type|jenis|类型/i) || 'C'

      let startTime = normalizeTime(rawTime)
      let endTime = null
      if (rawTime && TIME_RANGE_SPLIT_RE.test(rawTime)) {
        const tParts = rawTime.split(TIME_RANGE_SPLIT_RE)
        startTime = normalizeTime(tParts[0])
        endTime = normalizeTime(tParts[1])
      }
      if (subj && day && startTime) {
        actions.push({
          type: 'add_class',
          data: {
            subject: subj,
            day,
            start_time: startTime,
            end_time: endTime || startTime,
            classroom: room,
            lecturer: lec,
            class_type: type,
            color: 'pink'
          }
        })
      }
    } else if (isExamTable) {
      const subj = getCol(parts, headers, /subject|course|module|name|title|科目/i) || parts[0]
      const rawDate = getCol(parts, headers, /date|tarikh|日期/i)
      const date = extractDateFromText(rawDate)
      const rawTime = getCol(parts, headers, /time|masa|时间/i)
      const startTime = normalizeTime(rawTime)
      const venue = getCol(parts, headers, /venue|room|loc|地点/i) || 'TBA'
      const type = getCol(parts, headers, /type|jenis|类型/i) || 'Exam'

      if (subj && date && startTime) {
        actions.push({
          type: 'add_exam',
          data: {
            subject: subj,
            exam_date: date,
            start_time: startTime,
            end_time: startTime,
            venue: venue.replace(/Alert.*/i, '').trim() || 'TBA',
            exam_type: type
          }
        })
      }
    } else if (isAssignTable) {
      const title = getCol(parts, headers, /assignment|task|coursework|title|name|作业/i) || parts[0]
      const rawDate = getCol(parts, headers, /deadline|due|tarikh|截止/i)
      const deadline = extractDateFromText(rawDate)
      const subj = getCol(parts, headers, /subject|course|科目/i) || ''
      const prio = getCol(parts, headers, /priority|优先级/i) || 'Medium'

      if (title && deadline) {
        actions.push({
          type: 'add_assignment',
          data: {
            title,
            subject: subj,
            deadline,
            priority: /high/i.test(prio) ? 'High' : /low/i.test(prio) ? 'Low' : 'Medium',
            status: 'Pending'
          }
        })
      }
    } else if (isDietTable) {
      const name = getCol(parts, headers, /food|item|meal|dish|食物|菜品/i) || parts[0]
      const rawCal = getCol(parts, headers, /calorie|kcal|热量|卡路里/i)
      const cal = parseNutrient(rawCal)
      const rawProt = getCol(parts, headers, /protein|蛋白质/i)
      const prot = parseNutrient(rawProt)
      const rawCarb = getCol(parts, headers, /carb|碳水/i)
      const carbs = parseNutrient(rawCarb)
      const rawFat = getCol(parts, headers, /fat|脂肪/i)
      const fats = parseNutrient(rawFat)
      const mealType = getCol(parts, headers, /meal\s*type|type|餐别/i) || 'Snack'
      const portion = getCol(parts, headers, /portion|份量/i) || ''

      if (name && (cal > 0 || prot > 0)) {
        actions.push({
          type: 'log_diet',
          data: {
            name,
            calories: cal,
            protein: prot,
            carbs,
            fats,
            meal_type: mealType,
            notes: portion,
            date: getTodayDateStr(),
            meal_time: getCurrentTimeStr()
          }
        })
      }
    } else if (isSettingsTable) {
      const k = getCol(parts, headers, /setting|preference|设置/i) || parts[0]
      const v = getCol(parts, headers, /value|status|值/i) || parts[1]
      if (k && v) {
        actions.push({ type: 'update_preference', data: { key: k, value: v } })
      }
    } else if (isResultTable) {
      const code = getCol(parts, headers, /code|course|subject|科目/i) || parts[0]
      const grade = getCol(parts, headers, /grade|score|成绩/i)
      const credit = getCol(parts, headers, /credit|ch|学分/i)
      const sem = getCol(parts, headers, /semester|term|学期/i) || 'Year 1 Semester 1'
      if (code && grade) {
        actions.push({
          type: 'add_exam_result',
          data: {
            course_code: code,
            grade: grade.toUpperCase(),
            credit_hours: parseInt(credit, 10) || 3,
            semester_name: sem
          }
        })
      }
    } else if (isReminderTable) {
      const title = getCol(parts, headers, /reminder|task|remind|提醒/i) || parts[0]
      const rawTime = getCol(parts, headers, /time|时间/i)
      const time = normalizeTime(rawTime)
      const repeat = getCol(parts, headers, /repeat|频率/i) || 'once'
      if (title && time) {
        actions.push({
          type: 'add_reminder',
          data: {
            title,
            reminder_time: time,
            repeat_type: /daily/i.test(repeat) ? 'daily' : /weekday/i.test(repeat) ? 'weekdays' : /week/i.test(repeat) ? 'weekly' : 'once'
          }
        })
      }
    }
  }

  return actions
}

export function parseConversationalIntent(content = '', userPrompt = '') {
  if (isReadOnlyIntent(userPrompt)) return []
  const actions = []
  const combo = `${userPrompt}\n${content}`

  const isWorkoutReq = /(log|check\s*in|record|track|did|completed?)\s*(my\s*)?(workout|gym|exercise|run|training)|workout\s*today|gym\s*today|运动打卡|健身打卡/i.test(userPrompt)
  const isWorkoutConfirmed = /(logged|checked\s*in|recorded|done|great job|streak|active|\+20\s*xp|打卡成功|已记录)/i.test(content)
  const isWorkoutDenied = /(please specify|what workout|which activity|could you tell me)/i.test(content)

  if (isWorkoutReq && isWorkoutConfirmed && !isWorkoutDenied) {
    let act = 'Gym'
    if (/run|jog|跑步/i.test(combo)) act = 'Run'
    else if (/swim|游泳/i.test(combo)) act = 'Swim'
    else if (/yoga|瑜伽/i.test(combo)) act = 'Yoga'
    else if (/basketball|篮球/i.test(combo)) act = 'Basketball'
    else if (/walk|散步|徒步/i.test(combo)) act = 'Walk'

    actions.push({
      type: 'log_exercise',
      data: { activity_type: act, log_date: getTodayStr() }
    })
    return actions
  }

  if (/dark\s*mode|theme\s*to\s*dark|switch.*dark|深色模式|暗黑模式/i.test(userPrompt)) {
    actions.push({ type: 'update_preference', data: { key: 'theme', value: 'dark' } })
    return actions
  } else if (/light\s*mode|theme\s*to\s*light|switch.*light|浅色模式|明亮模式/i.test(userPrompt)) {
    actions.push({ type: 'update_preference', data: { key: 'theme', value: 'light' } })
    return actions
  }

  const accentMatch = userPrompt.match(/accent\s*(?:color)?\s*(?:to\s*)?(purple|blue|emerald|green|rose|pink|amber|orange|cyan|indigo)/i)
  if (accentMatch) {
    actions.push({ type: 'update_preference', data: { key: 'accentColor', value: accentMatch[1].toLowerCase() } })
    return actions
  }

  const fontMatch = userPrompt.match(/font\s*(?:size)?\s*(?:to\s*)?(small|medium|large)/i)
  if (fontMatch) {
    actions.push({ type: 'update_preference', data: { key: 'fontSize', value: fontMatch[1].toLowerCase() } })
    return actions
  }

  const isClassReq = /(add|put|schedule|insert).*(class|timetable|course|lecture|tutorial|practical)|(加课|添加课表|加到课表)/i.test(userPrompt)
  const isClassConfirmed = /(added|scheduled|put on your schedule|inserted|已添加|已安排|安排在|已加入课表)/i.test(content)
  if (isClassReq && isClassConfirmed) {
    const dayMatch = combo.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun|周一|周二|周三|周四|周五|周六|周日|星期一|星期二|星期三|星期四|星期五|星期六|星期日)\b/i)
    const normDay = dayMatch ? normalizeDay(dayMatch[1]) : null

    const timeRangeMatch = combo.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:-|to|~)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/i)
    const singleTimeMatch = !timeRangeMatch ? combo.match(/\b(?:at\s*)?(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i) : null

    let start = null
    let end = null
    if (timeRangeMatch) {
      start = normalizeTime(timeRangeMatch[1])
      end = normalizeTime(timeRangeMatch[2])
    } else if (singleTimeMatch) {
      start = normalizeTime(singleTimeMatch[1])
      const [h, m] = start.split(':').map(Number)
      end = `${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}`
    }

    const courseCodeMatch = combo.match(/\b([A-Z]{4}\d{4})\b/i)
    let subject = courseCodeMatch ? courseCodeMatch[1].toUpperCase() : ''
    if (!subject) {
      const nameMatch = userPrompt.match(/(?:name|course|subject|class)\s+([A-Za-z0-9\s]{2,20})/i)
      if (nameMatch) subject = nameMatch[1].trim()
    }
    if (!subject) {
      const addedMatch = content.match(/(?:added|scheduled)\s+([A-Za-z0-9\s]+?)\s+(?:on|for|every|to|at)/i)
      if (addedMatch) subject = addedMatch[1].trim()
    }

    if (subject && normDay && start) {
      actions.push({
        type: 'add_class',
        data: {
          subject,
          day: normDay,
          start_time: start,
          end_time: end || start,
          classroom: 'TBA',
          lecturer: 'TBA',
          class_type: /practical|lab|实验/i.test(combo) ? 'P' : /tutorial|辅导/i.test(combo) ? 'T' : /lecture|大课/i.test(combo) ? 'L' : 'C',
          color: 'pink'
        }
      })
      return actions
    }
  }

  const isExamReq = /(add|record|schedule|got\s*a).*(exam|test|quiz|midterm|final|测验|考试)/i.test(userPrompt)
  const isExamConfirmed = /(added|recorded|scheduled|countdown|已添加|已记录)/i.test(content)
  if (isExamReq && isExamConfirmed) {
    const examDate = extractDateFromText(combo)
    const timeMatch = combo.match(/\b(?:at\s*)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/i)
    const startTime = timeMatch ? normalizeTime(timeMatch[1]) : null

    const courseCodeMatch = combo.match(/\b([A-Z]{4}\d{4})\b/i)
    let subject = courseCodeMatch ? courseCodeMatch[1].toUpperCase() : ''
    if (!subject) {
      const subjMatch = userPrompt.match(/(?:for|exam\s*for|test\s*for)\s+([A-Za-z0-9\s]{2,25})/i)
      if (subjMatch) subject = subjMatch[1].trim()
    }
    if (!subject) {
      const addedMatch = content.match(/(?:added|scheduled)\s+(?:your\s+)?([A-Za-z0-9\s]+?)\s+(?:exam|test|on|at)/i)
      if (addedMatch) subject = addedMatch[1].trim()
    }

    if (subject && examDate && startTime) {
      actions.push({
        type: 'add_exam',
        data: {
          subject,
          exam_date: examDate,
          start_time: startTime,
          end_time: startTime,
          venue: 'TBA',
          exam_type: /quiz|小测/i.test(combo) ? 'Quiz' : /practical/i.test(combo) ? 'Practical Test' : 'Exam'
        }
      })
      return actions
    }
  }

  const isAssignReq = /(add|record|new).*(assignment|homework|coursework|project|lab\s*report|作业)/i.test(userPrompt)
  const isAssignConfirmed = /(added|recorded|deadline|due|已添加|已记录)/i.test(content)
  if (isAssignReq && isAssignConfirmed) {
    const deadline = extractDateFromText(combo)
    const titleMatch = userPrompt.match(/(?:assignment|homework|coursework|project)\s*(?:named|called|title)?\s*([A-Za-z0-9\s]{2,30})/i)
    let title = titleMatch ? titleMatch[1].trim() : ''
    if (!title) {
      const addedMatch = content.match(/(?:added|recorded)\s+([A-Za-z0-9\s]+?)\s+(?:due|to|with)/i)
      if (addedMatch) title = addedMatch[1].trim()
    }
    if (deadline && title) {
      actions.push({
        type: 'add_assignment',
        data: { title, deadline, priority: 'Medium', status: 'Pending' }
      })
      return actions
    }
  }

  const isDietReq = /(log|record|ate|eat|had|track).*(food|meal|apple|rice|chicken|bread|snack|calories|diet|吃|热量|饮食)/i.test(userPrompt)
  const isDietConfirmed = /(logged|recorded|added to your diet|kcal|calories|已记录|已添加)/i.test(content)
  if (isDietReq && isDietConfirmed) {
    const calMatch = combo.match(/(\d{2,4})\s*(?:kcal|calories|cal|大卡|卡路里)/i)
    const calories = calMatch ? parseInt(calMatch[1], 10) : 0
    let foodName = ''
    const foodMatch = userPrompt.match(/(?:ate|log|had|eat)\s+([a-zA-Z\s]{2,20})(?:\s+\d|\s+for|\s+with|$)/i)
    if (foodMatch) foodName = foodMatch[1].trim()
    if (!foodName) {
      const addedMatch = content.match(/(?:logged|added)\s+(?:a\s+|an\s+|\d+\s+)?([A-Za-z\s]+?)\s+(?:with|to|for|\()/i)
      if (addedMatch) foodName = addedMatch[1].trim()
    }

    if (foodName && calories > 0) {
      actions.push({
        type: 'log_diet',
        data: {
          name: foodName,
          calories,
          protein: 0,
          carbs: 0,
          fats: 0,
          meal_type: 'Snack',
          date: getTodayDateStr(),
          meal_time: getCurrentTimeStr()
        }
      })
      return actions
    }
  }

  return actions
}

export function parseAccountActions(content = '', userPrompt = '', contextMeta = {}) {
  if (!content || typeof content !== 'string') return []
  const actions = []
  const readOnly = isReadOnlyIntent(userPrompt)

  const cleanContent = content
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')

  const tagRegex = /<(?:axon_)?action>([\s\S]*?)(?:<\/(?:axon_)?action>|$)/gi
  let match

  while ((match = tagRegex.exec(cleanContent)) !== null) {
    let rawJson = match[1]?.trim() || ''
    rawJson = rawJson.replace(/^```(?:json)?\s*/i, '').replace(/```$/s, '').trim()
    rawJson = rawJson.replace(/\/\/[^\n]*\n/g, '')
    rawJson = rawJson.replace(/,\s*([\]}])/g, '$1')

    try {
      const parsed = JSON.parse(rawJson)
      if (Array.isArray(parsed)) {
        actions.push(...parsed)
      } else if (parsed && parsed.type) {
        actions.push(parsed)
      }
    } catch (err) {
      console.warn('Failed to parse <axon_action> block:', rawJson, err)
    }
  }

  if (actions.length === 0) {
    const jsonBlockRegex = /```(?:json)?\s*({[\s\S]*?"type"\s*:[\s\S]*?})\s*```/gi
    let jsonMatch
    while ((jsonMatch = jsonBlockRegex.exec(cleanContent)) !== null) {
      let rawJson = jsonMatch[1].trim()
      rawJson = rawJson.replace(/,\s*([\]}])/g, '$1')
      try {
        const parsed = JSON.parse(rawJson)
        if (parsed && parsed.type && parsed.data) {
          actions.push(parsed)
        }
      } catch (e) {}
    }
  }

  if (actions.length === 0 && !readOnly) {
    const tableActions = parseTableFallback(cleanContent, userPrompt, contextMeta)
    if (tableActions.length > 0) {
      actions.push(...tableActions)
    }
  }

  if (actions.length === 0 && !readOnly && (userPrompt || cleanContent)) {
    const intentActions = parseConversationalIntent(cleanContent, userPrompt)
    if (intentActions.length > 0) {
      actions.push(...intentActions)
    }
  }

  if (readOnly) {
    return []
  }

  return actions
}

export function stripActionTags(content = '') {
  if (!content || typeof content !== 'string') return ''
  return content
    .replace(/<(?:axon_)?action>[\s\S]*?(?:<\/(?:axon_)?action>|$)/gi, '')
    .trim()
}

const STREAM_ACTION_PREFIXES = ['<axon_action>', '<action>']

export function stripStreamingActionTags(content = '') {
  if (!content || typeof content !== 'string') return ''
  // Remove complete or unclosed <axon_action> / <action> blocks first
  let out = content.replace(/<(?:axon_)?action>[\s\S]*?(?:<\/(?:axon_)?action>|$)/gi, '')
  // Trim any trailing partial opening tag prefix like `<`, `<a`, `<ax`, `<axon_ac`
  const lastLt = out.lastIndexOf('<')
  if (lastLt !== -1) {
    const tail = out.slice(lastLt).toLowerCase()
    if (STREAM_ACTION_PREFIXES.some(prefix => prefix.startsWith(tail))) {
      out = out.slice(0, lastLt)
    }
  }
  return out.trimEnd()
}
