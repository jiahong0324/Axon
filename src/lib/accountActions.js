import { supabase } from './supabase.js'
import { logActivity } from './logActivity.js'
import { clearCache } from './cache.js'
import { updatePreference } from './preferences.js'
import { METADATA_INLINE_LIMIT_BYTES, estimateMetadataBytes } from './sessionRepair.js'
import { fetchExerciseData, logExerciseCheckIn, getTodayStr } from './exerciseUtils.js'
import {
  fetchNutritionData,
  saveFoodLogItem,
  deleteFoodLogItem,
  saveNutritionGoals,
  getMealTypeFromTime,
  getTodayDateStr,
  getCurrentTimeStr
} from './nutritionUtils.js'
import {
  COMMON_SE_COURSES,
  TIME_RANGE_SPLIT_RE,
  normalizeDay,
  normalizeTime,
  normalizeClassType,
  parseNutrient,
  normalizePrefKey,
  normalizePrefValue,
  extractDateFromText
} from './actions/normalizers.js'
import {
  hasMutationIntent,
  isReadOnlyIntent,
  isDestructiveAction,
  parseTableFallback,
  parseConversationalIntent,
  parseAccountActions,
  stripActionTags,
  stripStreamingActionTags
} from './actions/parser.js'

export { ACTION_SCHEMA_PROMPT } from './actionSchemaPrompt.js'
export {
  COMMON_SE_COURSES,
  TIME_RANGE_SPLIT_RE,
  normalizeDay,
  normalizeTime,
  normalizeClassType,
  parseNutrient,
  normalizePrefKey,
  normalizePrefValue,
  extractDateFromText,
  hasMutationIntent,
  isReadOnlyIntent,
  isDestructiveAction,
  parseTableFallback,
  parseConversationalIntent,
  parseAccountActions,
  stripActionTags,
  stripStreamingActionTags
}

/**
 * Executes a single parsed account action in Supabase using the authenticated user's session.
 */
export async function executeAccountAction(action, user, contextMeta = {}) {
  if (!action || !action.type || !action.data) {
    return { success: false, error: 'Invalid action payload' }
  }

  let currentUser = user
  if (!currentUser) {
    const { data: { user: authUser } } = await supabase.auth.getUser()
    currentUser = authUser
  }
  if (!currentUser) {
    return { success: false, error: 'User is not authenticated' }
  }

  const { type, data } = action

  try {
    switch (type) {
      // 1. ADD EXAM
      case 'add_exam': {
        const subject = (data.subject || '').trim()
        const examDate = (data.exam_date || '').trim()
        if (!subject) {
          return { success: false, error: 'Cannot add exam: Course or subject name is missing.' }
        }
        if (!examDate) {
          return { success: false, error: 'Cannot add exam: Exam date is missing. Please ask the user for the exam date.' }
        }

        const startTime = normalizeTime(data.start_time)
        if (!startTime) {
          return { success: false, error: 'Cannot add exam: Exam start time is missing. Please ask the user what time the exam starts.' }
        }

        let endTime = normalizeTime(data.end_time)
        if (!endTime) {
          const [h, m] = startTime.split(':').map(Number)
          const endH = Math.min(23, h + 2)
          endTime = `${String(endH).padStart(2, '0')}:${String(m).padStart(2, '0')}`
        }

        const payload = {
          user_id: currentUser.id,
          subject,
          exam_date: examDate,
          start_time: startTime,
          end_time: endTime,
          exam_type: data.exam_type ? data.exam_type.trim() : 'Exam',
          venue: (data.venue || '').trim() || 'TBA',
          notes: data.notes ? data.notes.trim() : ''
        }

        const { data: existingExams } = await supabase
          .from('exams')
          .select('id')
          .eq('user_id', currentUser.id)
          .ilike('subject', subject)
          .eq('exam_date', examDate)
          .eq('start_time', startTime)
          .limit(1)

        if (existingExams && existingExams.length > 0) {
          return {
            success: true,
            duplicate: true,
            type,
            data: payload,
            message: `Exam "${payload.subject}" on ${payload.exam_date} is already recorded.`
          }
        }

        const { data: inserted, error } = await supabase
          .from('exams')
          .insert(payload)
          .select()
          .maybeSingle()

        if (error) throw error

        await logActivity('Added exam', 'exam', payload.subject, currentUser.id, {
          exam_date: payload.exam_date,
          start_time: payload.start_time,
          end_time: payload.end_time,
          venue: payload.venue,
          exam_type: payload.exam_type
        })
        window.dispatchEvent(new CustomEvent('axon_exams_updated', { detail: inserted || payload }))

        return {
          success: true,
          type,
          insertedId: inserted?.id || null,
          data: payload,
          message: `Added exam "${payload.subject}" on ${payload.exam_date}`
        }
      }

      // 2. UPDATE EXAM
      case 'update_exam': {
        const updates = {}
        if (data.subject) updates.subject = data.subject.trim()
        if (data.exam_date) updates.exam_date = data.exam_date.trim()
        if (data.start_time) updates.start_time = data.start_time.trim()
        if (data.end_time) updates.end_time = data.end_time.trim()
        if (data.exam_type) updates.exam_type = data.exam_type.trim()
        if (data.venue) updates.venue = data.venue.trim()
        if (data.notes !== undefined) updates.notes = data.notes.trim()

        let query = supabase.from('exams').update(updates).eq('user_id', currentUser.id)
        if (data.id) {
          query = query.eq('id', data.id)
        } else if (data.subject && data.subject.trim()) {
          query = query.ilike('subject', `%${data.subject.trim()}%`)
          if (data.exam_date) query = query.eq('exam_date', data.exam_date.trim())
        } else {
          return { success: false, error: 'Cannot update exam: Missing exam ID or subject.' }
        }

        const { error } = await query
        if (error) throw error

        await logActivity('Updated exam', 'exam', data.subject || 'Exam', currentUser.id, {
          exam_date: data.exam_date,
          start_time: data.start_time,
          end_time: data.end_time,
          venue: data.venue,
          exam_type: data.exam_type
        })
        window.dispatchEvent(new CustomEvent('axon_exams_updated'))

        return { success: true, type, message: `Updated exam "${data.subject || ''}"` }
      }

      // 3. DELETE EXAM
      case 'delete_exam': {
        let query = supabase.from('exams').delete().eq('user_id', currentUser.id)
        if (data.id) {
          query = query.eq('id', data.id)
        } else if (data.subject && data.subject.trim()) {
          query = query.ilike('subject', `%${data.subject.trim()}%`)
          if (data.exam_date) query = query.eq('exam_date', data.exam_date.trim())
        } else {
          return { success: false, error: 'Cannot delete exam: Missing exam ID or subject.' }
        }

        const { error } = await query
        if (error) throw error

        await logActivity('Deleted exam', 'exam', data.subject || 'Exam', currentUser.id, {
          exam_date: data.exam_date
        })
        window.dispatchEvent(new CustomEvent('axon_exams_updated'))

        return { success: true, type, message: `Deleted exam "${data.subject || ''}"` }
      }

      // 4. ADD ASSIGNMENT
      case 'add_assignment': {
        const title = (data.title || data.subject || '').trim()
        const deadline = (data.deadline || '').trim()
        if (!title) {
          return { success: false, error: 'Cannot add assignment: Assignment title is missing.' }
        }
        if (!deadline) {
          return { success: false, error: 'Cannot add assignment: Deadline due date is missing. Please ask the user when it is due.' }
        }

        const payload = {
          user_id: currentUser.id,
          title,
          subject: (data.subject || '').trim(),
          deadline,
          priority: data.priority || 'Medium',
          status: data.status || 'Pending',
          notes: (data.notes || '').trim()
        }

        const { data: existingAssignments } = await supabase
          .from('assignments')
          .select('id')
          .eq('user_id', currentUser.id)
          .ilike('title', title)
          .eq('deadline', deadline)
          .limit(1)

        if (existingAssignments && existingAssignments.length > 0) {
          return {
            success: true,
            duplicate: true,
            type,
            data: payload,
            message: `Assignment "${payload.title}" is already recorded.`
          }
        }

        const { data: inserted, error } = await supabase
          .from('assignments')
          .insert(payload)
          .select()
          .maybeSingle()

        if (error) throw error

        await logActivity('Added assignment', 'assignment', payload.title, currentUser.id, {
          subject: payload.subject,
          deadline: payload.deadline,
          priority: payload.priority
        })
        window.dispatchEvent(new CustomEvent('axon_assignments_updated', { detail: inserted || payload }))

        return {
          success: true,
          type,
          insertedId: inserted?.id || null,
          data: payload,
          message: `Added assignment "${payload.title}"`
        }
      }

      // 5. UPDATE ASSIGNMENT
      case 'update_assignment': {
        const updates = {}
        if (data.title) updates.title = data.title.trim()
        if (data.subject) updates.subject = data.subject.trim()
        if (data.deadline) updates.deadline = data.deadline.trim()
        if (data.priority) updates.priority = data.priority
        if (data.status) updates.status = data.status
        if (data.notes !== undefined) updates.notes = data.notes.trim()

        let query = supabase.from('assignments').update(updates).eq('user_id', currentUser.id)
        if (data.id) {
          query = query.eq('id', data.id)
        } else if (data.title && data.title.trim()) {
          query = query.ilike('title', `%${data.title.trim()}%`)
        } else {
          return { success: false, error: 'Cannot update assignment: Missing assignment ID or title.' }
        }

        const { error } = await query
        if (error) throw error

        await logActivity('Updated assignment', 'assignment', data.title || 'Assignment', currentUser.id, {
          subject: data.subject,
          deadline: data.deadline,
          priority: data.priority,
          status: data.status
        })
        window.dispatchEvent(new CustomEvent('axon_assignments_updated'))

        return { success: true, type, message: `Updated assignment "${data.title || ''}"` }
      }

      // 6. DELETE ASSIGNMENT
      case 'delete_assignment': {
        let query = supabase.from('assignments').delete().eq('user_id', currentUser.id)
        if (data.id) {
          query = query.eq('id', data.id)
        } else if (data.title && data.title.trim()) {
          query = query.ilike('title', `%${data.title.trim()}%`)
        } else {
          return { success: false, error: 'Cannot delete assignment: Missing assignment ID or title.' }
        }

        const { error } = await query
        if (error) throw error

        await logActivity('Deleted assignment', 'assignment', data.title || 'Assignment', currentUser.id, {
          subject: data.subject
        })
        window.dispatchEvent(new CustomEvent('axon_assignments_updated'))

        return { success: true, type, message: `Deleted assignment "${data.title || ''}"` }
      }

      // 7. ADD CLASS / REPLACEMENT CLASS
      case 'add_class': {
        const subject = (data.subject || '').trim()
        const day = normalizeDay(data.day)
        const startTime = normalizeTime(data.start_time)

        if (!subject) {
          return { success: false, error: 'Cannot add class: Course or subject name is missing.' }
        }
        if (!day) {
          return { success: false, error: 'Cannot add class: Day of the week is missing. Please ask the user which day.' }
        }
        if (!startTime) {
          return { success: false, error: 'Cannot add class: Class start time is missing. Please ask the user what time.' }
        }

        let endTime = normalizeTime(data.end_time)
        if (!endTime && data.start_time && TIME_RANGE_SPLIT_RE.test(String(data.start_time))) {
          const rangeParts = String(data.start_time).split(TIME_RANGE_SPLIT_RE)
          if (rangeParts[1]) endTime = normalizeTime(rangeParts[1])
        }
        if (!endTime) {
          const [h, m] = startTime.split(':').map(Number)
          const endH = Math.min(23, h + 1)
          endTime = `${String(endH).padStart(2, '0')}:${String(m).padStart(2, '0')}`
        }

        const classroom = (data.classroom || '').trim() || 'TBA'
        const lecturer = (data.lecturer || '').trim() || 'TBA'
        const classType = normalizeClassType(data.class_type)
        const color = data.color || (classType === 'L' ? 'blue' : classType === 'T' ? 'green' : classType === 'P' ? 'purple' : 'pink')
        const isReplacement = Boolean(data.is_replacement || data.date)
        const date = data.date || ''

        const savedActive = (typeof window !== 'undefined' && localStorage.getItem(`axon_active_timetable_${currentUser.id}`)) || 'account'
        let insertedId = null

        if (savedActive !== 'account') {
          // Add to active linked profile
          try {
            const raw = localStorage.getItem(`axon_linked_timetables_${currentUser.id}`) || '[]'
            const profiles = JSON.parse(raw)
            const activeProfile = profiles.find(p => p.id === savedActive)
            if (activeProfile) {
              const dupInProfile = (activeProfile.classes || []).some(c =>
                (c.subject || '').trim().toLowerCase() === subject.toLowerCase() &&
                c.day === day &&
                normalizeTime(c.start_time) === startTime &&
                normalizeClassType(c.class_type) === classType
              )
              if (dupInProfile) {
                return {
                  success: true,
                  duplicate: true,
                  type,
                  data: { subject, day, start_time: startTime, end_time: endTime, classroom, lecturer, class_type: classType },
                  message: `Class "${subject}" on ${day} (${startTime}) is already in your timetable.`
                }
              }
              const newClass = {
                id: `local-${Date.now()}`,
                subject,
                day,
                start_time: startTime,
                end_time: endTime,
                classroom,
                lecturer,
                class_type: classType,
                color,
                profile_id: savedActive
              }
              insertedId = newClass.id
              activeProfile.classes = [...(activeProfile.classes || []), newClass]
              localStorage.setItem(`axon_linked_timetables_${currentUser.id}`, JSON.stringify(profiles))
              try {
                await supabase.from('activity_log').insert({
                  user_id: currentUser.id,
                  action: 'SYNC_LINKED_TIMETABLES',
                  entity_type: 'axon_linked_timetables',
                  entity_name: JSON.stringify(profiles)
                })
              } catch (_) {}
              const inlineLinked = estimateMetadataBytes(profiles) <= METADATA_INLINE_LIMIT_BYTES ? profiles : null
              await supabase.auth.updateUser({ data: { linked_timetables: inlineLinked } }).catch(() => {})
            }
          } catch (e) {
            console.error('Error adding to linked timetable profile:', e)
          }
        } else if (isReplacement) {
          // Add to replacement_classes in user_metadata
          const { data: authData } = await supabase.auth.getUser()
          const activeUser = authData?.user || currentUser
          const replacements = activeUser.user_metadata?.replacement_classes || []
          const newRep = {
            id: `rep-${Date.now()}`,
            subject,
            day,
            start_time: startTime,
            end_time: endTime,
            classroom,
            lecturer,
            class_type: classType,
            color,
            is_replacement: true,
            date: date || getTodayStr(),
            profile_id: 'account'
          }
          insertedId = newRep.id
          await supabase.auth.updateUser({
            data: { replacement_classes: [...replacements, newRep] }
          })
        } else {
          // Insert into SQL classes table (ONLY valid columns: subject, day, start_time, end_time, classroom, lecturer, class_type, color, user_id)
          const { data: existingClasses } = await supabase
            .from('classes')
            .select('id, start_time, class_type')
            .eq('user_id', currentUser.id)
            .ilike('subject', subject)
            .eq('day', day)

          const dupClass = (existingClasses || []).find(c =>
            normalizeTime(c.start_time) === startTime &&
            normalizeClassType(c.class_type) === classType
          )
          if (dupClass) {
            return {
              success: true,
              duplicate: true,
              type,
              data: { subject, day, start_time: startTime, end_time: endTime, classroom, lecturer, class_type: classType },
              message: `Class "${subject}" on ${day} (${startTime}) is already in your timetable.`
            }
          }

          const dbRow = {
            user_id: currentUser.id,
            subject,
            day,
            start_time: startTime,
            end_time: endTime,
            classroom,
            lecturer,
            class_type: classType,
            color
          }

          const { data: insertedClass, error } = await supabase.from('classes').insert(dbRow).select('id').maybeSingle()
          if (error) {
            console.error('Supabase classes insert error:', error)
            throw error
          }
          insertedId = insertedClass?.id || null
        }

        clearCache(`axon_classes_${currentUser.id}`)
        await logActivity('Added class', 'class', subject, currentUser.id, {
          day,
          start_time: startTime,
          end_time: endTime,
          classroom,
          lecturer,
          class_type: classType
        })
        window.dispatchEvent(new CustomEvent('axon_classes_updated'))

        return {
          success: true,
          type,
          insertedId,
          data: { subject, day, start_time: startTime, end_time: endTime, classroom, lecturer, class_type: classType },
          message: `Added class "${subject}" on ${day} (${startTime} - ${endTime})`
        }
      }

      // 8. UPDATE CLASS
      case 'update_class': {
        const updates = {}
        if (data.subject) updates.subject = data.subject.trim()
        if (data.day) updates.day = normalizeDay(data.day)
        if (data.start_time) updates.start_time = normalizeTime(data.start_time)
        if (data.end_time) updates.end_time = normalizeTime(data.end_time)
        if (data.classroom) updates.classroom = data.classroom.trim()
        if (data.lecturer) updates.lecturer = data.lecturer.trim()
        if (data.class_type) updates.class_type = normalizeClassType(data.class_type)
        if (data.color) updates.color = data.color

        if (!data.id && !(data.subject && data.subject.trim())) {
          return { success: false, error: 'Cannot update class: Missing class ID or subject.' }
        }

        const savedActive = (typeof window !== 'undefined' && localStorage.getItem(`axon_active_timetable_${currentUser.id}`)) || 'account'
        if (savedActive !== 'account') {
          const raw = localStorage.getItem(`axon_linked_timetables_${currentUser.id}`) || '[]'
          const profiles = JSON.parse(raw)
          const activeProfile = profiles.find(p => p.id === savedActive)
          if (activeProfile) {
            const targetSubj = (data.subject || '').trim().toLowerCase()
            const targetDay = data.day ? normalizeDay(data.day) : null
            activeProfile.classes = (activeProfile.classes || []).map(c => {
              const idMatch = data.id && c.id === data.id
              const subjMatch = !data.id && targetSubj && (c.subject || '').toLowerCase().includes(targetSubj) && (!targetDay || c.day === targetDay)
              return (idMatch || subjMatch) ? { ...c, ...updates } : c
            })
            localStorage.setItem(`axon_linked_timetables_${currentUser.id}`, JSON.stringify(profiles))
            const inlineLinked = estimateMetadataBytes(profiles) <= METADATA_INLINE_LIMIT_BYTES ? profiles : null
            await supabase.auth.updateUser({ data: { linked_timetables: inlineLinked } }).catch(() => {})
          }
        } else {
          let query = supabase.from('classes').update(updates).eq('user_id', currentUser.id)
          if (data.id) {
            query = query.eq('id', data.id)
          } else {
            query = query.ilike('subject', `%${data.subject.trim()}%`)
            if (data.day) query = query.eq('day', normalizeDay(data.day))
          }

          const { error } = await query
          if (error) throw error
        }

        clearCache(`axon_classes_${currentUser.id}`)
        await logActivity('Updated class', 'class', data.subject || 'Class', currentUser.id, {
          day: data.day ? normalizeDay(data.day) : undefined,
          start_time: data.start_time ? normalizeTime(data.start_time) : undefined,
          end_time: data.end_time ? normalizeTime(data.end_time) : undefined,
          classroom: data.classroom,
          lecturer: data.lecturer,
          class_type: data.class_type ? normalizeClassType(data.class_type) : undefined
        })
        window.dispatchEvent(new CustomEvent('axon_classes_updated'))

        return { success: true, type, message: `Updated class "${data.subject || ''}"` }
      }

      // 9. DELETE CLASS
      case 'delete_class': {
        const cleanDay = data.day ? normalizeDay(data.day) : null
        if (!data.id && !(data.subject && data.subject.trim())) {
          return { success: false, error: 'Cannot delete class: Missing class ID or subject.' }
        }

        const savedActive = (typeof window !== 'undefined' && localStorage.getItem(`axon_active_timetable_${currentUser.id}`)) || 'account'
        if (savedActive !== 'account') {
          const raw = localStorage.getItem(`axon_linked_timetables_${currentUser.id}`) || '[]'
          const profiles = JSON.parse(raw)
          const activeProfile = profiles.find(p => p.id === savedActive)
          if (activeProfile) {
            const targetSubj = (data.subject || '').trim().toLowerCase()
            activeProfile.classes = (activeProfile.classes || []).filter(c => {
              if (data.id && c.id === data.id) return false
              if (!data.id && targetSubj && (c.subject || '').toLowerCase().includes(targetSubj)) {
                if (cleanDay && c.day !== cleanDay) return true
                return false
              }
              return true
            })
            localStorage.setItem(`axon_linked_timetables_${currentUser.id}`, JSON.stringify(profiles))
            const inlineLinked = estimateMetadataBytes(profiles) <= METADATA_INLINE_LIMIT_BYTES ? profiles : null
            await supabase.auth.updateUser({ data: { linked_timetables: inlineLinked } }).catch(() => {})
          }
        } else {
          let query = supabase.from('classes').delete().eq('user_id', currentUser.id)
          if (data.id) {
            query = query.eq('id', data.id)
          } else {
            query = query.ilike('subject', `%${data.subject.trim()}%`)
            if (cleanDay) query = query.eq('day', cleanDay)
          }

          const { error } = await query
          if (error) throw error
        }

        // Also remove from replacement_classes if any (fetch fresh metadata so newly added replacements undo cleanly)
        const { data: freshAuth } = await supabase.auth.getUser().catch(() => ({ data: {} }))
        const metaUser = freshAuth?.user || currentUser
        if (metaUser.user_metadata?.replacement_classes) {
          const reps = metaUser.user_metadata.replacement_classes.filter(r => {
            if (data.id && r.id === data.id) return false
            if (!data.id && data.subject && r.subject?.toLowerCase().includes(data.subject.toLowerCase())) {
              if (cleanDay && r.day !== cleanDay) return true
              return false
            }
            return true
          })
          if (reps.length !== metaUser.user_metadata.replacement_classes.length) {
            await supabase.auth.updateUser({ data: { replacement_classes: reps } }).catch(() => {})
          }
        }

        clearCache(`axon_classes_${currentUser.id}`)
        await logActivity('Deleted class', 'class', data.subject || 'Class', currentUser.id, {
          day: cleanDay
        })
        window.dispatchEvent(new CustomEvent('axon_classes_updated'))

        return { success: true, type, message: `Deleted class "${data.subject || ''}"` }
      }

      // 10. ADD REMINDER
      case 'add_reminder': {
        const title = (data.title || '').trim()
        const reminderTime = normalizeTime(data.reminder_time)
        if (!title) {
          return { success: false, error: 'Cannot add reminder: Reminder task or title is missing.' }
        }
        if (!reminderTime) {
          return { success: false, error: 'Cannot add reminder: Reminder time is missing. Please ask the user what time.' }
        }

        const payload = {
          user_id: currentUser.id,
          title,
          reminder_time: reminderTime,
          repeat_type: data.repeat_type || 'once',
          is_active: data.is_active !== false
        }

        const { data: existingReminders } = await supabase
          .from('reminders')
          .select('id')
          .eq('user_id', currentUser.id)
          .ilike('title', title)
          .eq('reminder_time', reminderTime)
          .limit(1)

        if (existingReminders && existingReminders.length > 0) {
          return {
            success: true,
            duplicate: true,
            type,
            data: payload,
            message: `Reminder "${payload.title}" at ${payload.reminder_time} already exists.`
          }
        }

        const { data: inserted, error } = await supabase
          .from('reminders')
          .insert(payload)
          .select()
          .maybeSingle()

        if (error) throw error

        await logActivity('Added reminder', 'reminder', payload.title, currentUser.id, {
          reminder_time: payload.reminder_time
        })
        window.dispatchEvent(new CustomEvent('axon_reminder_updated', { detail: inserted || payload }))

        return {
          success: true,
          type,
          insertedId: inserted?.id || null,
          data: payload,
          message: `Created reminder "${payload.title}"`
        }
      }

      // 11. UPDATE REMINDER
      case 'update_reminder': {
        const updates = {}
        if (data.title) updates.title = data.title.trim()
        if (data.reminder_time) updates.reminder_time = data.reminder_time
        if (data.repeat_type) updates.repeat_type = data.repeat_type
        if (data.is_active !== undefined) updates.is_active = Boolean(data.is_active)

        let query = supabase.from('reminders').update(updates).eq('user_id', currentUser.id)
        if (data.id) {
          query = query.eq('id', data.id)
        } else if (data.title && data.title.trim()) {
          query = query.ilike('title', `%${data.title.trim()}%`)
        } else {
          return { success: false, error: 'Cannot update reminder: Missing reminder ID or title.' }
        }

        const { error } = await query
        if (error) throw error

        await logActivity('Updated reminder', 'reminder', data.title || 'Reminder', currentUser.id, {
          reminder_time: data.reminder_time
        })
        window.dispatchEvent(new CustomEvent('axon_reminder_updated'))

        return { success: true, type, message: `Updated reminder "${data.title || ''}"` }
      }

      // 12. DELETE REMINDER
      case 'delete_reminder': {
        let query = supabase.from('reminders').delete().eq('user_id', currentUser.id)
        if (data.id) {
          query = query.eq('id', data.id)
        } else if (data.title && data.title.trim()) {
          query = query.ilike('title', `%${data.title.trim()}%`)
        } else {
          return { success: false, error: 'Cannot delete reminder: Missing reminder ID or title.' }
        }

        const { error } = await query
        if (error) throw error

        await logActivity('Deleted reminder', 'reminder', data.title || 'Reminder', currentUser.id)
        window.dispatchEvent(new CustomEvent('axon_reminder_updated'))

        return { success: true, type, message: `Deleted reminder "${data.title || ''}"` }
      }

      // 13. LOG EXERCISE
      case 'log_exercise': {
        const activityType = (data.activity_type || 'Gym').trim() || 'Gym'
        const isStaleExampleDate = data.log_date === '2026-10-15'
        const logDate = (!data.log_date || data.log_date === 'today' || isStaleExampleDate) ? getTodayStr() : data.log_date

        const exerciseData = await fetchExerciseData(currentUser.id)
        const checkInResult = await logExerciseCheckIn({
          userId: currentUser.id,
          logDate,
          activityType,
          currentWeeklyGoal: exerciseData.weeklyGoal,
          currentXpTotal: exerciseData.xpTotal,
          currentFreezes: exerciseData.freezesAvailable,
          currentFrozenDates: exerciseData.frozenDates,
          logs: exerciseData.logs
        })

        // Broadcast exercise update event to all active windows/tabs
        window.dispatchEvent(new CustomEvent('axon_exercise_updated'))
        await logActivity('Exercise check-in', 'exercise', activityType, currentUser.id, {
          activity_type: activityType,
          log_date: logDate,
          duration: data.duration,
          distance: data.distance,
          calories: data.calories
        })

        if (checkInResult?.error === 'Already checked in today') {
          return {
            success: true,
            type,
            data: { activityType, logDate },
            message: `You are already checked in for today (${activityType})! Streak is active 🔥`
          }
        }

        return {
          success: true,
          type,
          data: { activityType, logDate },
          message: `Logged ${activityType} workout (+20 XP)!`
        }
      }

      // 14. UPDATE EXERCISE GOAL
      case 'update_exercise_goal': {
        const goal = Math.min(7, Math.max(1, parseInt(data.weekly_goal, 10) || 4))
        const { error } = await supabase
          .from('profiles')
          .update({ weekly_exercise_goal: goal })
          .eq('id', currentUser.id)

        if (error) throw error

        await logActivity('Updated exercise goal', 'exercise', `${goal} days/week`, currentUser.id)
        window.dispatchEvent(new CustomEvent('axon_exercise_updated'))

        return { success: true, type, message: `Weekly exercise goal set to ${goal} days.` }
      }

      // 15. UPDATE PROFILE
      case 'update_profile': {
        const updates = {}
        if (data.full_name) updates.full_name = data.full_name.trim()
        if (data.university) updates.university = data.university.trim()
        if (data.course) updates.course = data.course.trim()
        if (data.student_id) updates.student_id = data.student_id.trim()
        if (data.avatar_color) updates.avatar_color = data.avatar_color

        if (Object.keys(updates).length > 0) {
          const { error: profileErr } = await supabase
            .from('profiles')
            .update(updates)
            .eq('id', currentUser.id)

          if (profileErr) throw profileErr

          await supabase.auth.updateUser({ data: updates }).catch(() => {})
          await logActivity('Updated profile', 'profile', 'Account settings', currentUser.id)
          window.dispatchEvent(new CustomEvent('axon_profile_updated'))
        }

        return { success: true, type, message: 'Updated account profile details.' }
      }

      // 16. UPDATE PREFERENCE / SETTINGS
      case 'update_preference':
      case 'update_preferences':
      case 'update_setting':
      case 'update_settings':
      case 'change_setting':
      case 'change_settings': {
        const entriesToUpdate = []
        if (data.key && data.value !== undefined) {
          const k = normalizePrefKey(data.key)
          const v = normalizePrefValue(k, data.value)
          entriesToUpdate.push([k, v])
        } else {
          const reserved = ['type', 'id', 'user_id']
          for (const [k, v] of Object.entries(data)) {
            if (reserved.includes(k) || v === undefined || v === null) continue
            const normKey = normalizePrefKey(k)
            const normVal = normalizePrefValue(normKey, v)
            entriesToUpdate.push([normKey, normVal])
          }
        }

        const updatedMessages = []
        for (const [k, v] of entriesToUpdate) {
          if (k === 'theme' && v !== 'dark') {
            return { success: false, type, error: 'Light and System themes are coming soon — Dark mode is currently locked.' }
          }
          await updatePreference(currentUser, k, String(v))
          await logActivity('Updated preference', 'settings', `${k}: ${v}`, currentUser.id)
          updatedMessages.push(`${k} -> ${v}`)
        }

        return {
          success: true,
          type,
          data: Object.fromEntries(entriesToUpdate),
          message: updatedMessages.length > 0 ? `Updated settings: ${updatedMessages.join(', ')}` : 'Settings updated.'
        }
      }

      // 17. ADD EXAM RESULT / COURSE GRADE
      case 'add_exam_result': {
        const rawCode = (data.course_code || '').trim().toUpperCase()
        const rawName = (data.course_name || '').trim()
        const courseCode = rawCode || (Object.keys(COMMON_SE_COURSES).find(k => COMMON_SE_COURSES[k].toLowerCase() === rawName.toLowerCase()) || '')
        const courseName = rawName || COMMON_SE_COURSES[rawCode] || rawCode || ''

        if (!courseCode && !courseName) {
          return { success: false, error: 'Cannot record exam result: Course code or name is missing.' }
        }

        const rawGrade = (data.grade || '').trim().toUpperCase()
        if (!rawGrade) {
          return { success: false, error: 'Cannot record exam result: Grade is missing (e.g. A, B+, C). Please ask the user what grade they received.' }
        }

        const rawCredit = data.credit_hours !== undefined && data.credit_hours !== null && String(data.credit_hours).trim() !== '' ? Number(data.credit_hours) : null
        if (rawCredit === null || isNaN(rawCredit) || rawCredit <= 0) {
          return { success: false, error: 'Cannot record exam result: Credit hours is missing. Please ask the user how many credit hours this course is (e.g. 3 or 4 credits).' }
        }
        const creditHours = rawCredit

        const targetSemName = (data.semester_name || '').trim()
        if (!targetSemName) {
          return { success: false, error: 'Cannot record exam result: Semester is missing. Please ask the user which semester this course was taken in (e.g. Year 1 Semester 1).' }
        }

        const grade = rawGrade

        // 1. Load existing semesters from localStorage / user_metadata / SQL
        let semesters = []
        try {
          const cached = typeof window !== 'undefined' ? localStorage.getItem('axon_exam_results_semesters') : null
          if (cached) semesters = JSON.parse(cached)
        } catch (e) {}

        if (!Array.isArray(semesters) || semesters.length === 0) {
          if (Array.isArray(currentUser.user_metadata?.axon_exam_results_semesters)) {
            semesters = [...currentUser.user_metadata.axon_exam_results_semesters]
          }
        }

        if (!Array.isArray(semesters) || semesters.length === 0) {
          const { data: semsData } = await supabase.from('student_semesters').select('*').eq('user_id', currentUser.id).order('created_at')
          const { data: coursesData } = await supabase.from('student_semester_courses').select('*').eq('user_id', currentUser.id)
          if (semsData && semsData.length > 0) {
            semesters = semsData.map(s => ({
              ...s,
              is_submitted: true,
              courses: (coursesData || []).filter(c => c.semester_id === s.id)
            }))
          }
        }

        if (!Array.isArray(semesters) || semesters.length === 0) {
          semesters = [{
            id: `sem-${Date.now()}`,
            name: targetSemName || 'Year 1 Semester 1',
            is_submitted: true,
            courses: []
          }]
        }

        // 2. Locate or create target semester
        let sem = null
        if (targetSemName) {
          sem = semesters.find(s => s.name?.toLowerCase().includes(targetSemName.toLowerCase()))
          if (!sem) {
            sem = {
              id: `sem-${Date.now()}`,
              name: targetSemName,
              is_submitted: true,
              courses: []
            }
            semesters.push(sem)
          }
        } else {
          // Default to latest semester
          sem = semesters[semesters.length - 1] || semesters[0]
        }

        if (!Array.isArray(sem.courses)) sem.courses = []

        // 3. Find or add course
        let existingCourse = sem.courses.find(c =>
          (courseCode && c.course_code?.toUpperCase() === courseCode) ||
          (courseName && c.course_name?.toLowerCase() === courseName.toLowerCase())
        )

        if (existingCourse) {
          existingCourse.course_code = courseCode || existingCourse.course_code
          existingCourse.course_name = courseName || existingCourse.course_name
          existingCourse.credit_hours = creditHours
          existingCourse.grade = grade
        } else {
          // Check for empty placeholder row
          const emptySlot = sem.courses.find(c => (!c.grade || c.grade === '') && (!c.course_name || c.course_name === '') && (!c.course_code || c.course_code === ''))
          if (emptySlot) {
            emptySlot.course_code = courseCode
            emptySlot.course_name = courseName
            emptySlot.credit_hours = creditHours
            emptySlot.grade = grade
          } else {
            sem.courses.push({
              id: `course-${Date.now()}`,
              semester_id: sem.id,
              course_code: courseCode,
              course_name: courseName,
              credit_hours: creditHours,
              grade
            })
          }
        }

        sem.is_submitted = true

        // 4. Save to localStorage and cloud backup (keeping user_metadata slim)
        if (typeof window !== 'undefined') {
          localStorage.setItem('axon_exam_results_semesters', JSON.stringify(semesters))
          localStorage.setItem(`axon_exam_results_semesters_${currentUser.id}`, JSON.stringify(semesters))
        }
        try {
          await supabase.from('activity_log').insert({
            user_id: currentUser.id,
            action: 'SYNC_EXAM_RESULTS_SEMESTERS',
            entity_type: 'axon_exam_results_semesters',
            entity_name: JSON.stringify(semesters)
          })
        } catch (_) {}
        const inlineSems = estimateMetadataBytes(semesters) <= METADATA_INLINE_LIMIT_BYTES ? semesters : null
        await supabase.auth.updateUser({
          data: { axon_exam_results_semesters: inlineSems }
        }).catch(() => {})

        // 5. Also upsert to SQL tables student_semesters and student_semester_courses
        try {
          let sqlSemId = null
          const { data: dbSem } = await supabase.from('student_semesters').select('id').eq('user_id', currentUser.id).eq('name', sem.name).maybeSingle()
          if (dbSem?.id) {
            sqlSemId = dbSem.id
          } else {
            const { data: newDbSem } = await supabase.from('student_semesters').insert({ user_id: currentUser.id, name: sem.name }).select('id').maybeSingle()
            sqlSemId = newDbSem?.id
          }

          if (sqlSemId) {
            let courseQuery = supabase.from('student_semester_courses').select('id').eq('semester_id', sqlSemId).eq('user_id', currentUser.id)
            if (courseCode) {
              courseQuery = courseQuery.eq('course_code', courseCode)
            } else {
              courseQuery = courseQuery.eq('course_name', courseName)
            }
            const { data: dbCourse } = await courseQuery.maybeSingle()

            if (dbCourse?.id) {
              await supabase.from('student_semester_courses').update({
                course_code: courseCode,
                course_name: courseName,
                credit_hours: creditHours,
                grade
              }).eq('id', dbCourse.id)
            } else {
              await supabase.from('student_semester_courses').insert({
                semester_id: sqlSemId,
                user_id: currentUser.id,
                course_code: courseCode,
                course_name: courseName,
                credit_hours: creditHours,
                grade
              })
            }
          }
        } catch (dbErr) {
          console.warn('SQL exam results sync warning:', dbErr)
        }

        await logActivity('Recorded course grade', 'exam_result', `${courseCode || courseName} (${grade})`, currentUser.id)
        window.dispatchEvent(new CustomEvent('axon_exam_results_updated'))

        return {
          success: true,
          type,
          data: { semester_name: sem.name, course_code: courseCode, course_name: courseName, credit_hours: creditHours, grade },
          message: `Recorded grade ${grade} for ${courseCode || courseName} in ${sem.name}`
        }
      }

      // 18. DELETE EXAM RESULT
      case 'delete_exam_result': {
        const courseCode = (data.course_code || '').trim().toUpperCase()
        const courseName = (data.course_name || '').trim().toLowerCase()

        let semesters = []
        try {
          const cached = typeof window !== 'undefined' ? localStorage.getItem('axon_exam_results_semesters') : null
          if (cached) semesters = JSON.parse(cached)
        } catch (e) {}

        if (!Array.isArray(semesters) || semesters.length === 0) {
          if (Array.isArray(currentUser.user_metadata?.axon_exam_results_semesters)) {
            semesters = [...currentUser.user_metadata.axon_exam_results_semesters]
          }
        }

        if (Array.isArray(semesters)) {
          semesters.forEach(s => {
            if (Array.isArray(s.courses)) {
              s.courses = s.courses.filter(c => {
                if (courseCode && c.course_code?.toUpperCase() === courseCode) return false
                if (courseName && c.course_name?.toLowerCase() === courseName) return false
                return true
              })
            }
          })
          if (typeof window !== 'undefined') {
            localStorage.setItem('axon_exam_results_semesters', JSON.stringify(semesters))
            localStorage.setItem(`axon_exam_results_semesters_${currentUser.id}`, JSON.stringify(semesters))
          }
          try {
            await supabase.from('activity_log').insert({
              user_id: currentUser.id,
              action: 'SYNC_EXAM_RESULTS_SEMESTERS',
              entity_type: 'axon_exam_results_semesters',
              entity_name: JSON.stringify(semesters)
            })
          } catch (_) {}
          const inlineSems = estimateMetadataBytes(semesters) <= METADATA_INLINE_LIMIT_BYTES ? semesters : null
          await supabase.auth.updateUser({ data: { axon_exam_results_semesters: inlineSems } }).catch(() => {})
        }

        try {
          let query = supabase.from('student_semester_courses').delete().eq('user_id', currentUser.id)
          if (courseCode) {
            query = query.ilike('course_code', `%${courseCode}%`)
          } else if (courseName) {
            query = query.ilike('course_name', `%${courseName}%`)
          }
          await query
        } catch (err) {}

        await logActivity('Deleted course grade', 'exam_result', courseCode || courseName, currentUser.id)
        window.dispatchEvent(new CustomEvent('axon_exam_results_updated'))

        return { success: true, type, message: `Deleted course ${courseCode || courseName}` }
      }

      // 19. ADD ANNOUNCEMENT (Manager)
      case 'add_announcement': {
        const payload = {
          manager_id: currentUser.id,
          title: (data.title || 'Announcement').trim(),
          message: (data.message || '').trim(),
          type: data.type || 'info',
          expires_at: data.expires_at || null
        }

        const { error } = await supabase.from('announcements').insert(payload)
        if (error) throw error

        await logActivity('Created announcement', 'announcement', payload.title, currentUser.id)
        window.dispatchEvent(new CustomEvent('axon_announcements_updated'))

        return { success: true, type, message: `Created announcement "${payload.title}"` }
      }

      // 20. DELETE ANNOUNCEMENT (Manager)
      case 'delete_announcement': {
        let query = supabase.from('announcements').delete()
        if (data.id) {
          query = query.eq('id', data.id)
        } else if (data.title && data.title.trim()) {
          query = query.ilike('title', `%${data.title.trim()}%`)
        } else {
          return { success: false, error: 'Cannot delete announcement: Missing announcement ID or title.' }
        }

        const { error } = await query
        if (error) throw error

        await logActivity('Deleted announcement', 'announcement', data.title || 'Announcement', currentUser.id)
        window.dispatchEvent(new CustomEvent('axon_announcements_updated'))

        return { success: true, type, message: `Deleted announcement "${data.title || ''}"` }
      }

      // 21. LOG DIET / FOOD
      case 'log_diet':
      case 'add_food':
      case 'log_food':
      case 'add_diet': {
        const foodName = (data.name || data.food_name || '').trim()
        if (!foodName) {
          return { success: false, error: 'Cannot log food: Food or meal name is missing.' }
        }

        const calories = Math.max(0, Math.round(parseNutrient(data.calories)))
        const protein = Math.max(0, Math.round(parseNutrient(data.protein) * 10) / 10)
        const carbs = Math.max(0, Math.round(parseNutrient(data.carbs) * 10) / 10)
        const fats = Math.max(0, Math.round(parseNutrient(data.fats) * 10) / 10)

        let date = (data.date || data.log_date || '').trim()
        if (!date || date.toLowerCase() === 'today' || date === '今天' || date === '2026-10-15') {
          date = getTodayDateStr()
        }

        let mealTime = (data.meal_time || '').trim()
        if (!mealTime || mealTime.toLowerCase() === 'now' || mealTime === '现在') {
          mealTime = getCurrentTimeStr()
        } else {
          mealTime = normalizeTime(mealTime, getCurrentTimeStr())
        }

        let mealType = data.meal_type || ''
        if (mealType) {
          const m = String(mealType).toLowerCase()
          if (m.includes('break') || m.includes('早') || m.includes('sarapan')) mealType = 'Breakfast'
          else if (m.includes('lunch') || m.includes('午') || m.includes('tengah')) mealType = 'Lunch'
          else if (m.includes('din') || m.includes('晚') || m.includes('malam')) mealType = 'Dinner'
          else if (m.includes('snack') || m.includes('零') || m.includes('加') || m.includes('snek')) mealType = 'Snack'
          else mealType = 'Snack'
        } else {
          mealType = getMealTypeFromTime(mealTime)
        }

        const notes = (data.notes || data.portion || '').trim()
        const imageUrl = (data.image_url || contextMeta?.image_url || '').trim()

        const nutritionData = await fetchNutritionData(currentUser.id)
        const currentLogs = nutritionData.logs || []

        const foodItem = {
          user_id: currentUser.id,
          date,
          meal_type: mealType,
          meal_time: mealTime,
          name: foodName,
          calories,
          protein,
          carbs,
          fats,
          notes,
          image_url: imageUrl
        }

        const result = await saveFoodLogItem(currentUser.id, foodItem, currentLogs)
        window.dispatchEvent(new CustomEvent('axon_diet_updated'))

        return {
          success: true,
          type: 'log_diet',
          data: result.item,
          message: `Logged "${foodName}" (${calories} kcal, ${protein}g protein) to your diet!`
        }
      }

      // 22. DELETE DIET / FOOD ITEM
      case 'delete_diet':
      case 'delete_food':
      case 'delete_diet_log': {
        const nutritionData = await fetchNutritionData(currentUser.id)
        const currentLogs = nutritionData.logs || []
        let targetId = data.id
        if (!targetId && (data.name || data.food_name)) {
          const searchName = (data.name || data.food_name).toLowerCase().trim()
          const match = currentLogs.find(l => (l.name || '').toLowerCase().includes(searchName))
          if (match) targetId = match.id
        }
        if (!targetId) {
          return { success: false, error: 'Cannot find meal item to delete.' }
        }

        await deleteFoodLogItem(currentUser.id, targetId, currentLogs)
        window.dispatchEvent(new CustomEvent('axon_diet_updated'))
        return { success: true, type: 'delete_diet', message: `Deleted meal from your diet log.` }
      }

      // 23. UPDATE DIET GOALS
      case 'update_diet_goals':
      case 'update_nutrition_goals': {
        const saved = await saveNutritionGoals(currentUser.id, {
          calories: data.calories,
          protein: data.protein,
          carbs: data.carbs,
          fats: data.fats
        })
        window.dispatchEvent(new CustomEvent('axon_diet_updated'))
        return { success: true, type: 'update_diet_goals', message: `Updated daily nutrition goals to ${saved.calories} kcal!` }
      }

      default:
        console.warn('Unknown account action type:', type)
        return { success: false, error: `Unknown action type: ${type}` }
    }
  } catch (err) {
    console.error(`Error executing action "${type}":`, err)
    return { success: false, type, error: err.message || 'Execution error' }
  }
}

/**
 * Reverts a previously executed additive action (for one-click Undo in AI Helper).
 */
export async function undoAccountAction(result, user) {
  if (!result || !result.success || result.duplicate) {
    return { success: false, error: 'Nothing to undo.' }
  }
  const { type, data = {}, insertedId } = result
  switch (type) {
    case 'add_class':
      return executeAccountAction({ type: 'delete_class', data: { id: insertedId, subject: data.subject, day: data.day } }, user)
    case 'add_exam':
      return executeAccountAction({ type: 'delete_exam', data: { id: insertedId, subject: data.subject, exam_date: data.exam_date } }, user)
    case 'add_assignment':
      return executeAccountAction({ type: 'delete_assignment', data: { id: insertedId, title: data.title } }, user)
    case 'add_reminder':
      return executeAccountAction({ type: 'delete_reminder', data: { id: insertedId, title: data.title } }, user)
    case 'log_diet':
      return executeAccountAction({ type: 'delete_diet', data: { id: data.id, name: data.name, date: data.date } }, user)
    default:
      return { success: false, error: `Undo is not supported for "${type}".` }
  }
}

/**
 * Parses and executes all account actions found in the content.
 * When contextMeta.skipDestructive is true, destructive actions (delete_*) are returned
 * as pending confirmation items instead of being executed immediately.
 */
export async function parseAndExecuteActions(content = '', user, contextMeta = {}) {
  const userPrompt = contextMeta.userPrompt || ''
  const actions = parseAccountActions(content, userPrompt, contextMeta)
  if (!actions || actions.length === 0) return []

  const results = []
  for (const act of actions) {
    if (contextMeta.skipDestructive && isDestructiveAction(act)) {
      results.push({
        success: true,
        pendingConfirmation: true,
        type: act.type,
        action: act,
        data: act.data,
        message: `Confirm ${act.type.replace('_', ' ')}: ${act.data?.subject || act.data?.title || act.data?.name || act.data?.course_code || 'item'}`
      })
      continue
    }
    const res = await executeAccountAction(act, user, contextMeta)
    results.push(res)
  }
  return results
}
