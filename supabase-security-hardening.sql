-- ==============================================================================
-- Axon Security Hardening Migration (Idempotent - Safe to Re-run)
-- Run this ONCE in the Supabase SQL Editor.
-- Does NOT alter any existing manager or student accounts.
-- ==============================================================================

-- 1. Ensure is_manager() & check_is_manager() helpers exist with pinned search_path
--    and block cross-user UUID enumeration by ignoring caller-supplied user_id for non-service roles
create or replace function public.is_manager(user_id uuid default auth.uid())
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.profiles
    where id = case
        when coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
          or auth.uid() is null
        then user_id
        else auth.uid()
      end
      and role = 'manager'
      and coalesce(is_active, true) = true
  );
$$;

create or replace function public.check_is_manager(user_id uuid default auth.uid())
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.is_manager(user_id);
$$;

-- Scope manager policies to authenticated only so anon never invokes is_manager()
do $$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') ilike '%is_manager%' or coalesce(with_check, '') ilike '%is_manager%')
  loop
    execute format('alter policy %I on %I.%I to authenticated', pol.policyname, pol.schemaname, pol.tablename);
  end loop;
end $$;

revoke execute on function public.is_manager(uuid) from public, anon;
grant execute on function public.is_manager(uuid) to authenticated, service_role;

revoke execute on function public.check_is_manager(uuid) from public, anon;
grant execute on function public.check_is_manager(uuid) to authenticated, service_role;

-- 2. Lock down profiles RLS so students cannot self-assign role='manager' or flip is_active
alter table public.profiles enable row level security;

drop policy if exists "Users can manage own profile" on public.profiles;
drop policy if exists "Users can read own profile" on public.profiles;
drop policy if exists "Users can insert own student profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;

create policy "Users can read own profile" on public.profiles
  for select to authenticated
  using (auth.uid() = id);

create policy "Users can insert own student profile" on public.profiles
  for insert to authenticated
  with check (
    auth.uid() = id
    and coalesce(role, 'student') = 'student'
    and coalesce(is_active, true) = true
  );

create policy "Users can update own profile" on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Trigger to enforce column-level immutability on role & is_active for non-admin updates
create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  -- Allow server-side service_role and direct SQL Editor / postgres operations
  if jwt_role = 'service_role' or auth.uid() is null then
    return new;
  end if;

  -- Prevent any client-side role modification (must be done via service_role / SQL Editor)
  if new.role is distinct from old.role then
    raise exception 'Permission denied: cannot modify profile role';
  end if;

  -- Prevent spoofing profiles.email to an unverified address (must match auth.users.email)
  if new.email is distinct from old.email then
    if lower(coalesce(new.email, '')) is distinct from lower(coalesce((select u.email from auth.users u where u.id = old.id), '')) then
      raise exception 'Permission denied: profile email must match verified account email';
    end if;
  end if;

  -- Only managers may change is_active on student accounts (not on themselves)
  if new.is_active is distinct from old.is_active then
    if not public.is_manager() or old.role = 'manager' or old.id = auth.uid() then
      raise exception 'Permission denied: cannot modify account active status';
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function public.prevent_profile_privilege_escalation() from public, anon, authenticated;

drop trigger if exists trg_prevent_profile_privilege_escalation on public.profiles;
create trigger trg_prevent_profile_privilege_escalation
  before update on public.profiles
  for each row
  execute function public.prevent_profile_privilege_escalation();

-- 3. Harden cleanup_old_telemetry() SECURITY DEFINER function
create or replace function public.cleanup_old_telemetry(days_to_keep int default 60)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count int;
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  if jwt_role <> 'service_role' and auth.uid() is not null and not public.is_manager() then
    raise exception 'Forbidden: manager privilege required';
  end if;

  delete from public.system_telemetry
  where created_at < now() - (greatest(days_to_keep, 1) || ' days')::interval;
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke execute on function public.cleanup_old_telemetry(int) from public, anon;
grant execute on function public.cleanup_old_telemetry(int) to authenticated, service_role;

-- 4. Pin search_path on blog counter RPCs (if blog_posts exists)
do $$
begin
  if to_regclass('public.blog_posts') is not null then
    execute $fn$
      create or replace function public.increment_blog_like(post_id uuid)
      returns void
      language plpgsql
      security definer
      set search_path = public
      as $body$
      begin
        update public.blog_posts
        set likes_count = likes_count + 1
        where id = post_id;
      end;
      $body$;
    $fn$;

    execute $fn$
      create or replace function public.increment_blog_view(post_id uuid)
      returns void
      language plpgsql
      security definer
      set search_path = public
      as $body$
      begin
        update public.blog_posts
        set views_count = views_count + 1
        where id = post_id;
      end;
      $body$;
    $fn$;
  end if;
end $$;

-- 5. Pin search_path & lock down delete_user() and handle_new_user()
create or replace function public.delete_user()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_user() from public, anon;
grant execute on function public.delete_user() to authenticated, service_role;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    'student'
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Sync profiles.email automatically once Supabase confirms an email change on auth.users
create or replace function public.sync_profile_email_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles
    set email = new.email
    where id = new.id;
  end if;
  return new;
end;
$$;

revoke execute on function public.sync_profile_email_from_auth() from public, anon, authenticated;

drop trigger if exists trg_sync_profile_email_from_auth on auth.users;
create trigger trg_sync_profile_email_from_auth
  after update of email on auth.users
  for each row
  execute function public.sync_profile_email_from_auth();

-- 6. Enforce RLS on push_subscriptions (read/delete only for authenticated; writes via /api/subscribe service_role)
do $$
begin
  if to_regclass('public.push_subscriptions') is not null then
    execute 'alter table public.push_subscriptions enable row level security';
    execute 'drop policy if exists "Anyone can view push subscriptions" on public.push_subscriptions';
    execute 'drop policy if exists "Enable read access for all users" on public.push_subscriptions';
    execute 'drop policy if exists "Users can manage own push subscriptions" on public.push_subscriptions';
    execute 'drop policy if exists "Users can view own push subscriptions" on public.push_subscriptions';
    execute 'drop policy if exists "Users can delete own push subscriptions" on public.push_subscriptions';
    execute $pol$
      create policy "Users can view own push subscriptions" on public.push_subscriptions
        for select to authenticated
        using (auth.uid() = user_id)
    $pol$;
    execute $pol$
      create policy "Users can delete own push subscriptions" on public.push_subscriptions
        for delete to authenticated
        using (auth.uid() = user_id)
    $pol$;
  end if;
end $$;

-- 7. Atomic cross-instance API rate limiter (service_role only; backs /api/groq, /api/subscribe, /api/send-test-push, and manage-student)
create table if not exists public.api_rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  hit_count integer not null default 1,
  primary key (bucket, window_start)
);

alter table public.api_rate_limits enable row level security;
revoke all on table public.api_rate_limits from public, anon, authenticated;

create or replace function public.check_api_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window_start timestamptz;
  v_count integer;
begin
  if p_bucket is null or length(p_bucket) = 0 or p_limit <= 0 or p_window_seconds <= 0 then
    return false;
  end if;

  v_window_start := to_timestamp(
    floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds
  );

  insert into public.api_rate_limits (bucket, window_start, hit_count)
  values (p_bucket, v_window_start, 1)
  on conflict (bucket, window_start)
  do update set hit_count = public.api_rate_limits.hit_count + 1
  returning hit_count into v_count;

  -- Opportunistically prune stale windows older than 48 hours
  if v_count = 1 then
    delete from public.api_rate_limits
    where window_start < now() - interval '48 hours';
  end if;

  return v_count <= p_limit;
end;
$$;

revoke execute on function public.check_api_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_api_rate_limit(text, integer, integer) to service_role;

-- 8. Harden feedback & feedback-images storage (block unauthenticated file hosting and cross-user user_id spoofing)
do $$
begin
  if to_regclass('public.feedback') is not null then
    execute 'alter table public.feedback enable row level security';
    execute 'drop policy if exists "Anyone can insert feedback." on public.feedback';
    execute $pol$
      create policy "Anyone can insert feedback." on public.feedback
        for insert to anon, authenticated
        with check (
          coalesce(status, 'pending') = 'pending'
          and (
            (auth.uid() is null and user_id is null)
            or (auth.uid() is not null and (user_id is null or user_id = auth.uid()))
          )
        )
    $pol$;

    execute 'drop policy if exists "Managers can view all feedback." on public.feedback';
    execute $pol$
      create policy "Managers can view all feedback." on public.feedback
        for select to authenticated
        using (public.is_manager())
    $pol$;

    execute 'drop policy if exists "Managers can update feedback." on public.feedback';
    execute $pol$
      create policy "Managers can update feedback." on public.feedback
        for update to authenticated
        using (public.is_manager())
        with check (public.is_manager())
    $pol$;

    execute 'drop policy if exists "Managers can delete feedback." on public.feedback';
    execute $pol$
      create policy "Managers can delete feedback." on public.feedback
        for delete to authenticated
        using (public.is_manager())
    $pol$;
  end if;
end $$;

create or replace function public.validate_feedback_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  if jwt_role = 'service_role' then
    return new;
  end if;

  new.status := 'pending';
  if auth.uid() is null then
    new.user_id := null;
  elsif new.user_id is not null and new.user_id <> auth.uid() then
    raise exception 'Permission denied: invalid feedback user_id';
  end if;

  if length(coalesce(to_jsonb(new)->>'message', '')) > 4000 then
    raise exception 'Feedback message exceeds maximum length';
  end if;
  if length(coalesce(to_jsonb(new)->>'name', '')) > 120 then
    raise exception 'Feedback name exceeds maximum length';
  end if;
  if length(coalesce(to_jsonb(new)->>'email', '')) > 254 then
    raise exception 'Feedback email exceeds maximum length';
  end if;
  if length(coalesce(to_jsonb(new)->>'image_url', '')) > 600000 then
    raise exception 'Feedback attachment exceeds maximum size';
  end if;

  return new;
end;
$$;

revoke execute on function public.validate_feedback_insert() from public, anon, authenticated;

do $$
begin
  if to_regclass('public.feedback') is not null then
    execute 'drop trigger if exists trg_validate_feedback_insert on public.feedback';
    execute $trg$
      create trigger trg_validate_feedback_insert
        before insert on public.feedback
        for each row
        execute function public.validate_feedback_insert()
    $trg$;
  end if;
end $$;

-- Lock feedback-images bucket uploads to authenticated users scoped to their own userId prefix
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "Anyone can upload feedback images" on storage.objects';
    execute 'drop policy if exists "Authenticated users can upload own feedback images" on storage.objects';
    execute $pol$
      create policy "Authenticated users can upload own feedback images"
        on storage.objects for insert to authenticated
        with check (
          bucket_id = 'feedback-images'
          and (storage.foldername(name))[1] = auth.uid()::text
        )
    $pol$;
  end if;
end $$;

-- 9. Harden system_telemetry against role/user_id spoofing and oversized JSONB payloads
create or replace function public.validate_telemetry_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  if jwt_role = 'service_role' then
    return new;
  end if;

  if auth.uid() is null then
    new.user_id := null;
    new.role := 'guest';
  else
    if new.user_id is not null and new.user_id <> auth.uid() then
      raise exception 'Permission denied: invalid telemetry user_id';
    end if;
    if coalesce(new.role, 'student') = 'manager' and not public.is_manager() then
      new.role := 'student';
    end if;
  end if;

  if length(coalesce(new.path, '')) > 500 or length(coalesce(new.event_type, '')) > 64 then
    raise exception 'Telemetry fields exceed maximum length';
  end if;
  if pg_column_size(coalesce(new.metadata, '{}'::jsonb)) > 4096 then
    raise exception 'Telemetry metadata exceeds maximum size';
  end if;

  return new;
end;
$$;

revoke execute on function public.validate_telemetry_insert() from public, anon, authenticated;

do $$
begin
  if to_regclass('public.system_telemetry') is not null then
    execute 'alter table public.system_telemetry enable row level security';
    execute 'drop policy if exists "Anyone can record telemetry events" on public.system_telemetry';
    execute 'drop policy if exists "Guests can record guest telemetry" on public.system_telemetry';
    execute 'drop policy if exists "Authenticated users can record own telemetry" on public.system_telemetry';
    execute $pol$
      create policy "Guests can record guest telemetry" on public.system_telemetry
        for insert to anon
        with check (user_id is null and coalesce(role, 'guest') = 'guest')
    $pol$;
    execute $pol$
      create policy "Authenticated users can record own telemetry" on public.system_telemetry
        for insert to authenticated
        with check (
          (user_id is null or user_id = auth.uid())
          and (coalesce(role, 'student') <> 'manager' or public.is_manager())
        )
    $pol$;
    execute 'drop trigger if exists trg_validate_telemetry_insert on public.system_telemetry';
    execute $trg$
      create trigger trg_validate_telemetry_insert
        before insert on public.system_telemetry
        for each row
        execute function public.validate_telemetry_insert()
    $trg$;
  end if;
end $$;

-- 10. Unify all inline manager RLS policies to use public.is_manager() (enforces is_active = true)
do $$
begin
  if to_regclass('public.announcements') is not null then
    execute 'drop policy if exists "Students can read announcements" on public.announcements';
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'announcements' and column_name = 'target_type'
    ) and exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'announcements' and column_name = 'target_ids'
    ) and exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'announcements' and column_name = 'target_group'
    ) then
      execute $pol$
        create policy "Students can read announcements" on public.announcements
          for select to authenticated
          using (
            target_type is null
            or target_type = 'all'
            or (target_type = 'individual' and auth.uid()::text = any(target_ids))
            or (
              target_type = 'group'
              and exists (
                select 1 from public.profiles
                where id = auth.uid()
                  and (course = target_group or university = target_group)
              )
            )
            or public.is_manager()
          )
      $pol$;
    else
      execute $pol$
        create policy "Students can read announcements" on public.announcements
          for select to authenticated
          using (auth.uid() is not null)
      $pol$;
    end if;
  end if;

  if to_regclass('public.announcement_reads') is not null then
    execute 'drop policy if exists "Managers can view all announcement reads" on public.announcement_reads';
    execute $pol$
      create policy "Managers can view all announcement reads" on public.announcement_reads
        for select to authenticated
        using (public.is_manager())
    $pol$;
  end if;

  if to_regclass('public.blog_posts') is not null then
    execute 'drop policy if exists "Managers can insert blog posts." on public.blog_posts';
    execute 'drop policy if exists "Managers can update blog posts." on public.blog_posts';
    execute 'drop policy if exists "Managers can delete blog posts." on public.blog_posts';
    execute 'create policy "Managers can insert blog posts." on public.blog_posts for insert to authenticated with check (public.is_manager())';
    execute 'create policy "Managers can update blog posts." on public.blog_posts for update to authenticated using (public.is_manager()) with check (public.is_manager())';
    execute 'create policy "Managers can delete blog posts." on public.blog_posts for delete to authenticated using (public.is_manager())';
  end if;

  if to_regclass('public.blog_comments') is not null then
    execute 'drop policy if exists "Managers can delete comments." on public.blog_comments';
    execute 'create policy "Managers can delete comments." on public.blog_comments for delete to authenticated using (public.is_manager())';
  end if;

  if to_regclass('public.nutrition_goals') is not null then
    execute 'drop policy if exists "Managers can view all nutrition goals" on public.nutrition_goals';
    execute 'create policy "Managers can view all nutrition goals" on public.nutrition_goals for select to authenticated using (public.is_manager())';
  end if;

  if to_regclass('public.nutrition_logs') is not null then
    execute 'drop policy if exists "Managers can view all nutrition logs" on public.nutrition_logs';
    execute 'create policy "Managers can view all nutrition logs" on public.nutrition_logs for select to authenticated using (public.is_manager())';
  end if;

  if to_regclass('public.exercise_logs') is not null then
    execute 'drop policy if exists "Managers can view all exercise logs." on public.exercise_logs';
    execute 'drop policy if exists "Managers can insert all exercise logs." on public.exercise_logs';
    execute 'drop policy if exists "Managers can update all exercise logs." on public.exercise_logs';
    execute 'drop policy if exists "Managers can delete all exercise logs." on public.exercise_logs';
    execute 'create policy "Managers can view all exercise logs." on public.exercise_logs for select to authenticated using (public.is_manager())';
    execute 'create policy "Managers can insert all exercise logs." on public.exercise_logs for insert to authenticated with check (public.is_manager())';
    execute 'create policy "Managers can update all exercise logs." on public.exercise_logs for update to authenticated using (public.is_manager()) with check (public.is_manager())';
    execute 'create policy "Managers can delete all exercise logs." on public.exercise_logs for delete to authenticated using (public.is_manager())';
  end if;
end $$;
