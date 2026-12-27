-- Optional Non-Breaking Database Enhancements for Axon
-- Safe to run in Supabase SQL Editor at any time; the frontend works fully even without running this file.

-- 1. Optional session_id column on student_ai_chats for future cross-device multi-session sync
ALTER TABLE IF EXISTS public.student_ai_chats
  ADD COLUMN IF NOT EXISTS session_id TEXT DEFAULT 'default',
  ADD COLUMN IF NOT EXISTS session_title TEXT DEFAULT 'General Chat',
  ADD COLUMN IF NOT EXISTS subject TEXT;

CREATE INDEX IF NOT EXISTS idx_student_ai_chats_user_session
  ON public.student_ai_chats (user_id, is_manager, session_id, created_at);

-- 2. Optional timezone & grading_system columns on profiles for multi-university & global push cron
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS timezone TEXT DEFAULT 'Asia/Kuala_Lumpur',
  ADD COLUMN IF NOT EXISTS grading_system TEXT DEFAULT 'tarumt';

-- 3. Helpful composite indexes to speed up SQL-filtered push cron queries at scale
CREATE INDEX IF NOT EXISTS idx_classes_user_day ON public.classes (user_id, day);
CREATE INDEX IF NOT EXISTS idx_exams_user_date ON public.exams (user_id, exam_date);
CREATE INDEX IF NOT EXISTS idx_assignments_user_status_deadline ON public.assignments (user_id, status, deadline);
CREATE INDEX IF NOT EXISTS idx_reminders_user_active ON public.reminders (user_id, is_active);
