-- ==============================================================================
-- Axon Security Hardening Migration (Idempotent - Safe to Re-run)
-- Run this ONCE in the Supabase SQL Editor.
-- Does NOT alter any existing manager or student accounts.
-- ==============================================================================

-- 1. Ensure is_manager() helper exists with pinned search_path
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
    where id = user_id
      and role = 'manager'
      and coalesce(is_active, true) = true
  );
$$;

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

  -- Only managers may change is_active on student accounts (not on themselves)
  if new.is_active is distinct from old.is_active then
    if not public.is_manager() or old.role = 'manager' or old.id = auth.uid() then
      raise exception 'Permission denied: cannot modify account active status';
    end if;
  end if;

  return new;
end;
$$;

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

-- 5. Enforce RLS on push_subscriptions (if table exists) so anon cannot dump subscriptions
do $$
begin
  if to_regclass('public.push_subscriptions') is not null then
    execute 'alter table public.push_subscriptions enable row level security';
    execute 'drop policy if exists "Anyone can view push subscriptions" on public.push_subscriptions';
    execute 'drop policy if exists "Enable read access for all users" on public.push_subscriptions';
    execute 'drop policy if exists "Users can manage own push subscriptions" on public.push_subscriptions';
    execute $pol$
      create policy "Users can manage own push subscriptions" on public.push_subscriptions
        for all to authenticated
        using (auth.uid() = user_id)
        with check (auth.uid() = user_id)
    $pol$;
  end if;
end $$;
