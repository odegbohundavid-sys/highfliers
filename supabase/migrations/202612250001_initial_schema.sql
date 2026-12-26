-- HIGHFLIERS Academic Mentorship Program
-- Step 3: Initial Database Schema, Approved-Email Allowlist, Auth Triggers & RLS

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Utility Functions
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. Approved Emails (Allowlist)
-- ---------------------------------------------------------------------------

create table public.approved_emails (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  role text not null default 'participant' check (role in ('participant', 'admin')),
  full_name text,
  cohort integer not null default 1 check (cohort > 0),
  is_active boolean not null default true,
  added_by uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint approved_emails_email_lower_chk check (email = lower(trim(email))),
  constraint approved_emails_email_key unique (email)
);

create trigger set_approved_emails_updated_at
  before update on public.approved_emails
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Users (Role & Active Status linked to auth.users)
-- ---------------------------------------------------------------------------

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  role text not null default 'participant' check (role in ('participant', 'admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint users_email_lower_chk check (email = lower(trim(email)))
);

create trigger set_users_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users (id) on delete cascade,
  full_name text not null default '',
  faculty text,
  department text,
  level integer check (level in (100, 200, 300, 400, 500, 600)),
  phone_number text,
  whatsapp_number text,
  cohort integer not null default 1 check (cohort > 0),
  status text not null default 'green' check (status in ('green', 'amber', 'red')),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Goals
-- ---------------------------------------------------------------------------

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  title text not null,
  description text,
  target_metric text,
  week_number integer check (week_number between 1 and 12),
  status text not null default 'active' check (status in ('active', 'completed', 'paused')),
  target_date date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_goals_user_id on public.goals (user_id);

create trigger set_goals_updated_at
  before update on public.goals
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Study Plans
-- ---------------------------------------------------------------------------

create table public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  week_number integer check (week_number between 1 and 12),
  title text not null,
  planned_hours numeric(5, 2) not null default 0 check (planned_hours >= 0),
  schedule jsonb not null default '{}'::jsonb,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_study_plans_user_id on public.study_plans (user_id);

create trigger set_study_plans_updated_at
  before update on public.study_plans
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. Study Logs
-- ---------------------------------------------------------------------------

create table public.study_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  study_plan_id uuid references public.study_plans (id) on delete set null,
  log_date date not null default (timezone('Africa/Lagos', now()))::date,
  duration_minutes integer not null check (duration_minutes > 0),
  course_or_topic text not null,
  notes text,
  completed boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_study_logs_user_date on public.study_logs (user_id, log_date desc);

create trigger set_study_logs_updated_at
  before update on public.study_logs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. Rest Days
-- ---------------------------------------------------------------------------

create table public.rest_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  rest_date date not null,
  reason text,
  created_at timestamptz not null default timezone('utc', now()),
  constraint rest_days_user_date_unique unique (user_id, rest_date)
);

create index idx_rest_days_user_date on public.rest_days (user_id, rest_date desc);

-- ---------------------------------------------------------------------------
-- 8. Misses
-- ---------------------------------------------------------------------------

create table public.misses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  missed_date date not null,
  miss_type text not null default 'study' check (miss_type in ('study', 'session', 'check_in')),
  reason text,
  resolved boolean not null default false,
  resolved_at timestamptz,
  recorded_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_misses_user_date on public.misses (user_id, missed_date desc);

-- ---------------------------------------------------------------------------
-- 9. Notifications
-- ---------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  title text not null,
  body text not null,
  type text not null default 'info' check (type in ('info', 'reminder', 'alert', 'success')),
  is_read boolean not null default false,
  read_at timestamptz,
  link text,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_notifications_user_read on public.notifications (user_id, is_read, created_at desc);

-- ---------------------------------------------------------------------------
-- 10. Reviews (Weekly Mentor Reviews)
-- ---------------------------------------------------------------------------

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  reviewer_id uuid references public.users (id) on delete set null,
  week_number integer not null check (week_number between 1 and 12),
  rating integer check (rating between 1 and 5),
  summary text,
  mentor_feedback text,
  status text not null default 'green' check (status in ('green', 'amber', 'red')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint reviews_user_week_unique unique (user_id, week_number)
);

create index idx_reviews_user_week on public.reviews (user_id, week_number);

create trigger set_reviews_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 11. Sessions (Live Virtual Mentorship Sessions)
-- ---------------------------------------------------------------------------

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  week_number integer check (week_number between 1 and 12),
  scheduled_at timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes > 0),
  meeting_link text,
  host_name text,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_sessions_scheduled_at on public.sessions (scheduled_at asc);

create trigger set_sessions_updated_at
  before update on public.sessions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 12. Attendance
-- ---------------------------------------------------------------------------

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  status text not null default 'present' check (status in ('present', 'absent', 'excused', 'late')),
  check_in_at timestamptz,
  notes text,
  marked_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint attendance_session_user_unique unique (session_id, user_id)
);

create index idx_attendance_user_id on public.attendance (user_id);
create index idx_attendance_session_id on public.attendance (session_id);

-- ---------------------------------------------------------------------------
-- 13. Announcements
-- ---------------------------------------------------------------------------

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  is_pinned boolean not null default false,
  published_at timestamptz not null default timezone('utc', now()),
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_announcements_published on public.announcements (is_pinned desc, published_at desc);

create trigger set_announcements_updated_at
  before update on public.announcements
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 14. Resources
-- ---------------------------------------------------------------------------

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  category text not null default 'general',
  url text not null,
  week_number integer check (week_number between 1 and 12),
  is_published boolean not null default true,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_resources_published_week on public.resources (is_published, week_number);

create trigger set_resources_updated_at
  before update on public.resources
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Allowlist Check & Auth User Provisioning
-- ---------------------------------------------------------------------------

create or replace function public.check_approved_email(p_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.approved_emails
    where email = lower(trim(p_email))
      and is_active = true
  );
$$;

revoke all on function public.check_approved_email(text) from public;
grant execute on function public.check_approved_email(text) to anon, authenticated;

create or replace function public.enforce_approved_email_on_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  v_email := lower(trim(coalesce(new.email, '')));

  if v_email = '' or not exists (
    select 1
    from public.approved_emails
    where email = v_email
      and is_active = true
  ) then
    raise exception 'Access denied: % is not on the approved HIGHFLIERS email list.', coalesce(new.email, '(empty)');
  end if;

  return new;
end;
$$;

create trigger on_auth_user_before_insert
  before insert on auth.users
  for each row execute function public.enforce_approved_email_on_auth_user();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_approved public.approved_emails%rowtype;
begin
  v_email := lower(trim(new.email));

  select *
  into v_approved
  from public.approved_emails
  where email = v_email
    and is_active = true
  limit 1;

  if not found then
    raise exception 'Access denied: % is not on the approved HIGHFLIERS email list.', new.email;
  end if;

  insert into public.users (id, email, role, is_active)
  values (new.id, v_email, v_approved.role, true)
  on conflict (id) do update
    set email = excluded.email,
        role = excluded.role;

  insert into public.profiles (user_id, full_name, cohort)
  values (
    new.id,
    coalesce(nullif(trim(v_approved.full_name), ''), ''),
    v_approved.cohort
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- Row-Level Security Helper Functions
-- ---------------------------------------------------------------------------

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.users
    where id = auth.uid()
      and is_active = true
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.users
    where id = auth.uid()
      and role = 'admin'
      and is_active = true
  );
$$;

revoke all on function public.is_active_user() from public;
grant execute on function public.is_active_user() to authenticated;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Enable Row-Level Security on All Tables
-- ---------------------------------------------------------------------------

alter table public.approved_emails enable row level security;
alter table public.users enable row level security;
alter table public.profiles enable row level security;
alter table public.goals enable row level security;
alter table public.study_plans enable row level security;
alter table public.study_logs enable row level security;
alter table public.rest_days enable row level security;
alter table public.misses enable row level security;
alter table public.notifications enable row level security;
alter table public.reviews enable row level security;
alter table public.sessions enable row level security;
alter table public.attendance enable row level security;
alter table public.announcements enable row level security;
alter table public.resources enable row level security;

-- ---------------------------------------------------------------------------
-- RLS Policies
-- ---------------------------------------------------------------------------

-- approved_emails: admins only (participants check via check_approved_email RPC)
create policy "approved_emails_admin_all"
  on public.approved_emails
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- users: users read own row; admins manage all
create policy "users_select_own"
  on public.users
  for select
  to authenticated
  using (auth.uid() = id);

create policy "users_admin_all"
  on public.users
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- profiles: active users read/update own profile; admins manage all
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());

create policy "profiles_admin_all"
  on public.profiles
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- goals: active users manage own goals; admins manage all
create policy "goals_select_own"
  on public.goals
  for select
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "goals_insert_own"
  on public.goals
  for insert
  to authenticated
  with check (auth.uid() = user_id and public.is_active_user());

create policy "goals_update_own"
  on public.goals
  for update
  to authenticated
  using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());

create policy "goals_delete_own"
  on public.goals
  for delete
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "goals_admin_all"
  on public.goals
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- study_plans: active users manage own study plans; admins manage all
create policy "study_plans_select_own"
  on public.study_plans
  for select
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "study_plans_insert_own"
  on public.study_plans
  for insert
  to authenticated
  with check (auth.uid() = user_id and public.is_active_user());

create policy "study_plans_update_own"
  on public.study_plans
  for update
  to authenticated
  using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());

create policy "study_plans_delete_own"
  on public.study_plans
  for delete
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "study_plans_admin_all"
  on public.study_plans
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- study_logs: active users manage own study logs; admins manage all
create policy "study_logs_select_own"
  on public.study_logs
  for select
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "study_logs_insert_own"
  on public.study_logs
  for insert
  to authenticated
  with check (auth.uid() = user_id and public.is_active_user());

create policy "study_logs_update_own"
  on public.study_logs
  for update
  to authenticated
  using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());

create policy "study_logs_delete_own"
  on public.study_logs
  for delete
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "study_logs_admin_all"
  on public.study_logs
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- rest_days: active users manage own rest days; admins manage all
create policy "rest_days_select_own"
  on public.rest_days
  for select
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "rest_days_insert_own"
  on public.rest_days
  for insert
  to authenticated
  with check (auth.uid() = user_id and public.is_active_user());

create policy "rest_days_update_own"
  on public.rest_days
  for update
  to authenticated
  using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());

create policy "rest_days_delete_own"
  on public.rest_days
  for delete
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "rest_days_admin_all"
  on public.rest_days
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- misses: active users read own misses; admins manage all
create policy "misses_select_own"
  on public.misses
  for select
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "misses_admin_all"
  on public.misses
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- notifications: active users read & mark own notifications read; admins manage all
create policy "notifications_select_own"
  on public.notifications
  for select
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "notifications_update_own"
  on public.notifications
  for update
  to authenticated
  using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());

create policy "notifications_admin_all"
  on public.notifications
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- reviews: active users read own reviews; admins manage all
create policy "reviews_select_own"
  on public.reviews
  for select
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "reviews_admin_all"
  on public.reviews
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- sessions: active users read all sessions; admins manage all
create policy "sessions_select_active"
  on public.sessions
  for select
  to authenticated
  using (public.is_active_user());

create policy "sessions_admin_all"
  on public.sessions
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- attendance: active users read own attendance; admins manage all
create policy "attendance_select_own"
  on public.attendance
  for select
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

create policy "attendance_admin_all"
  on public.attendance
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- announcements: active users read announcements; admins manage all
create policy "announcements_select_active"
  on public.announcements
  for select
  to authenticated
  using (public.is_active_user());

create policy "announcements_admin_all"
  on public.announcements
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- resources: active users read published resources; admins manage all
create policy "resources_select_published"
  on public.resources
  for select
  to authenticated
  using (is_published = true and public.is_active_user());

create policy "resources_admin_all"
  on public.resources
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
