-- HIGHFLIERS Academic Mentorship Program
-- Cohort Registration Settings, Applications Table, RLS & Explicit Grants

-- ---------------------------------------------------------------------------
-- 1. Extend program_settings with Registration Controls
-- ---------------------------------------------------------------------------

alter table public.program_settings
  add column if not exists registration_cohort integer not null default 2 check (registration_cohort > 0),
  add column if not exists registration_is_open boolean not null default false,
  add column if not exists registration_opens_at timestamptz,
  add column if not exists registration_closes_at timestamptz;

-- Public-safe RPC returning only registration window status (no private settings)
create or replace function public.get_registration_status()
returns table (
  cohort integer,
  is_open boolean,
  opens_at timestamptz,
  closes_at timestamptz,
  currently_open boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    ps.registration_cohort as cohort,
    ps.registration_is_open as is_open,
    ps.registration_opens_at as opens_at,
    ps.registration_closes_at as closes_at,
    (
      ps.registration_is_open = true
      and (ps.registration_opens_at is null or timezone('utc', now()) >= ps.registration_opens_at)
      and (ps.registration_closes_at is null or timezone('utc', now()) <= ps.registration_closes_at)
    ) as currently_open
  from public.program_settings ps
  where ps.id = 1;
$$;

revoke all on function public.get_registration_status() from public;
grant execute on function public.get_registration_status() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Applications Table
-- ---------------------------------------------------------------------------

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  cohort integer not null check (cohort > 0),
  full_name text not null,
  email text not null,
  phone_whatsapp text not null,
  school text not null,
  matric_number text not null,
  faculty text not null,
  department text not null,
  level integer not null check (level in (100, 200, 300, 400, 500, 600)),
  cgpa numeric(3, 2) check (cgpa is null or (cgpa >= 0 and cgpa <= 5)),
  courses_needing_help text not null,
  program_expectations text not null,
  main_challenge text not null,
  commits_12h_80pct boolean not null,
  data_consent boolean not null default false check (data_consent = true),
  status text not null default 'pending' check (status in ('pending', 'shortlisted', 'accepted', 'rejected')),
  reviewed_by uuid references public.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint applications_email_lower_chk check (email = lower(trim(email))),
  constraint applications_cohort_email_unique unique (cohort, email)
);

create index if not exists idx_applications_cohort_status
  on public.applications (cohort, status, created_at desc);

create index if not exists idx_applications_school
  on public.applications (school);

drop trigger if exists set_applications_updated_at on public.applications;
create trigger set_applications_updated_at
  before update on public.applications
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Row-Level Security & Explicit Grants
-- ---------------------------------------------------------------------------

alter table public.applications enable row level security;

revoke all on public.applications from public, anon, authenticated;
grant select, update, delete on public.applications to authenticated;
grant all on public.applications to service_role;

drop policy if exists "applications_admin_all" on public.applications;
create policy "applications_admin_all"
  on public.applications
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
