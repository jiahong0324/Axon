-- ==============================================================================
-- Axon Feedback Image Support Migration
-- Run this script in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/wyvwflunwzdbluqrwyuz/sql
-- ==============================================================================

-- 1. Ensure feedback table has image_url, name, and email columns
alter table public.feedback add column if not exists image_url text;
alter table public.feedback add column if not exists name text;
alter table public.feedback add column if not exists email text;
alter table public.feedback alter column user_id drop not null;

-- 2. Enable Row Level Security (RLS)
alter table public.feedback enable row level security;

-- 3. Reset existing policies to avoid duplicate errors
drop policy if exists "Users can insert their own feedback." on public.feedback;
drop policy if exists "Anyone can insert feedback." on public.feedback;
drop policy if exists "Users can view their own feedback." on public.feedback;
drop policy if exists "Managers can view all feedback." on public.feedback;
drop policy if exists "Managers can update feedback." on public.feedback;
drop policy if exists "Managers can delete feedback." on public.feedback;

-- 4. Create RLS policies
-- Allow users to submit feedback without spoofing another user's user_id or status
create policy "Anyone can insert feedback."
  on public.feedback for insert to anon, authenticated
  with check (
    coalesce(status, 'pending') = 'pending'
    and (
      (auth.uid() is null and user_id is null)
      or (auth.uid() is not null and (user_id is null or user_id = auth.uid()))
    )
  );

-- Allow students to view only their own feedback
create policy "Users can view their own feedback."
  on public.feedback for select to authenticated
  using (auth.uid() = user_id);

-- Allow active managers to manage student feedback
create policy "Managers can view all feedback."
  on public.feedback for select to authenticated
  using (public.is_manager());

create policy "Managers can update feedback."
  on public.feedback for update to authenticated
  using (public.is_manager())
  with check (public.is_manager());

create policy "Managers can delete feedback."
  on public.feedback for delete to authenticated
  using (public.is_manager());

-- 5. Set up Supabase Storage Bucket for feedback attachments (Optional if using Supabase Storage)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'feedback-images',
  'feedback-images',
  true,
  10485760, -- 10MB
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update set 
  public = true,
  file_size_limit = 10485760,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

-- Storage bucket RLS policies
drop policy if exists "Public Access for Feedback Images" on storage.objects;
create policy "Public Access for Feedback Images"
  on storage.objects for select
  using (bucket_id = 'feedback-images');

drop policy if exists "Anyone can upload feedback images" on storage.objects;
drop policy if exists "Authenticated users can upload own feedback images" on storage.objects;
create policy "Authenticated users can upload own feedback images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'feedback-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
