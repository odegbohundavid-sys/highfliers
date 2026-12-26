-- HIGHFLIERS Academic Mentorship Program
-- Results and CGPA, Repeated/Failed Course Policy, Private Storage & Comments

-- ---------------------------------------------------------------------------
-- 1. Repeated Course Policy on program_settings
-- ---------------------------------------------------------------------------

alter table public.program_settings
  add column if not exists repeated_course_policy text not null default 'latest_replaces'
    check (repeated_course_policy in ('latest_replaces', 'all_attempts_count'));

-- ---------------------------------------------------------------------------
-- 2. Programme Units, Target CGPA, School & Results Consent on profiles
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists school text,
  add column if not exists programme_total_units numeric(6, 2)
    check (programme_total_units is null or programme_total_units > 0),
  add column if not exists target_cgpa numeric(3, 2)
    check (target_cgpa is null or (target_cgpa >= 0 and target_cgpa <= 5)),
  add column if not exists results_consent_confirmed boolean not null default false;

-- ---------------------------------------------------------------------------
-- 3. Semester Results Table
-- ---------------------------------------------------------------------------

create table if not exists public.semester_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  semester_label text not null,
  level integer not null check (level in (100, 200, 300, 400, 500, 600)),
  courses jsonb not null default '[]'::jsonb,
  result_file_path text,
  result_file_name text,
  result_file_size_bytes bigint check (result_file_size_bytes is null or result_file_size_bytes >= 0),
  matches_upload_confirmed boolean not null default false,
  consent_confirmed boolean not null default false,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'verified', 'needs_correction')),
  verified_by uuid references public.users (id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_semester_results_user_created
  on public.semester_results (user_id, created_at asc);

create index if not exists idx_semester_results_status
  on public.semester_results (verification_status);

drop trigger if exists set_semester_results_updated_at on public.semester_results;
create trigger set_semester_results_updated_at
  before update on public.semester_results
  for each row execute function public.set_updated_at();

alter table public.semester_results enable row level security;

revoke all on public.semester_results from public, anon;
grant select, insert, update, delete on public.semester_results to authenticated;
grant all on public.semester_results to service_role;

drop policy if exists "semester_results_select_own" on public.semester_results;
create policy "semester_results_select_own"
  on public.semester_results
  for select
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

drop policy if exists "semester_results_insert_own" on public.semester_results;
create policy "semester_results_insert_own"
  on public.semester_results
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_active_user()
    and verification_status = 'pending'
  );

drop policy if exists "semester_results_update_own" on public.semester_results;
create policy "semester_results_update_own"
  on public.semester_results
  for update
  to authenticated
  using (auth.uid() = user_id and public.is_active_user())
  with check (
    auth.uid() = user_id
    and public.is_active_user()
    and verification_status = 'pending'
  );

drop policy if exists "semester_results_delete_own" on public.semester_results;
create policy "semester_results_delete_own"
  on public.semester_results
  for delete
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

drop policy if exists "semester_results_admin_all" on public.semester_results;
create policy "semester_results_admin_all"
  on public.semester_results
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- 4. Result Comments Table (Admin adds/edits/deletes; Participant reads own)
-- ---------------------------------------------------------------------------

create table if not exists public.result_comments (
  id uuid primary key default gen_random_uuid(),
  semester_result_id uuid not null references public.semester_results (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  author_id uuid references public.users (id) on delete set null,
  comment text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_result_comments_result_id
  on public.result_comments (semester_result_id, created_at asc);

create index if not exists idx_result_comments_user_id
  on public.result_comments (user_id);

drop trigger if exists set_result_comments_updated_at on public.result_comments;
create trigger set_result_comments_updated_at
  before update on public.result_comments
  for each row execute function public.set_updated_at();

alter table public.result_comments enable row level security;

revoke all on public.result_comments from public, anon;
grant select, insert, update, delete on public.result_comments to authenticated;
grant all on public.result_comments to service_role;

drop policy if exists "result_comments_select_own" on public.result_comments;
create policy "result_comments_select_own"
  on public.result_comments
  for select
  to authenticated
  using (auth.uid() = user_id and public.is_active_user());

drop policy if exists "result_comments_admin_all" on public.result_comments;
create policy "result_comments_admin_all"
  on public.result_comments
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- 5. Private Storage Bucket for Semester Results (PDF or Image, max 10 MB)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'semester-results',
  'semester-results',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "semester_results_bucket_select" on storage.objects;
create policy "semester_results_bucket_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'semester-results'
    and (
      public.is_admin()
      or ((storage.foldername(name))[1] = auth.uid()::text and public.is_active_user())
    )
  );

drop policy if exists "semester_results_bucket_insert" on storage.objects;
create policy "semester_results_bucket_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'semester-results'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_active_user()
  );

drop policy if exists "semester_results_bucket_update" on storage.objects;
create policy "semester_results_bucket_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'semester-results'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_active_user()
  );

drop policy if exists "semester_results_bucket_delete" on storage.objects;
create policy "semester_results_bucket_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'semester-results'
    and (
      public.is_admin()
      or ((storage.foldername(name))[1] = auth.uid()::text and public.is_active_user())
    )
  );
