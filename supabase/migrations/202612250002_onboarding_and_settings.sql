-- HIGHFLIERS Academic Mentorship Program
-- Step 4: Participant Onboarding & Program Settings (WhatsApp Group Link)

-- ---------------------------------------------------------------------------
-- 1. Program Settings (Admin-managed, authenticated-only read)
-- ---------------------------------------------------------------------------

create table if not exists public.program_settings (
  id integer primary key default 1 check (id = 1),
  whatsapp_group_link text,
  updated_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

insert into public.program_settings (id, whatsapp_group_link)
values (1, null)
on conflict (id) do nothing;
drop trigger if exists set_program_settings_updated_at on public.program_settings;
create trigger set_program_settings_updated_at
  before update on public.program_settings
  for each row execute function public.set_updated_at();

alter table public.program_settings enable row level security;

create policy "program_settings_select_active"
  on public.program_settings
  for select
  to authenticated
  using (public.is_active_user());

create policy "program_settings_admin_all"
  on public.program_settings
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- 2. Profiles Onboarding Columns
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists onboarding_step integer not null default 1 check (onboarding_step between 1 and 7),
  add column if not exists seat_accepted_at timestamptz,
  add column if not exists data_consent_at timestamptz,
  add column if not exists notifications_enabled boolean not null default false,
  add column if not exists pwa_installed_acknowledged boolean not null default false,
  add column if not exists whatsapp_joined_at timestamptz;

-- ---------------------------------------------------------------------------
-- 3. Goals Semester Contract Columns
-- ---------------------------------------------------------------------------

alter table public.goals
  add column if not exists target_cgpa numeric(3, 2) check (target_cgpa between 0 and 5),
  add column if not exists courses jsonb not null default '[]'::jsonb,
  add column if not exists contract_signed_name text,
  add column if not exists contract_signed_at timestamptz;
