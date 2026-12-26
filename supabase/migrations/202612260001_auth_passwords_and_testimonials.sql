-- HIGHFLIERS Academic Mentorship Program
-- Auth Password Enforcement & Public Testimonials

-- ---------------------------------------------------------------------------
-- 1. Forced Password Change Flag on public.users
-- ---------------------------------------------------------------------------

alter table public.users
  add column if not exists must_change_password boolean not null default false;

-- Explicit grants: participants can only SELECT their own row; they cannot UPDATE
-- must_change_password or role or is_active.
revoke insert, update, delete on public.users from anon;
revoke insert, update, delete on public.users from authenticated;
grant select on public.users to authenticated;
grant all on public.users to service_role;

-- ---------------------------------------------------------------------------
-- 2. Testimonials Table & Row-Level Security
-- ---------------------------------------------------------------------------

create table if not exists public.testimonials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  department_or_level text not null,
  quote text not null,
  photo_path text,
  consent_confirmed boolean not null default false,
  is_published boolean not null default false,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_testimonials_published
  on public.testimonials (is_published, consent_confirmed, created_at desc);

drop trigger if exists set_testimonials_updated_at on public.testimonials;
create trigger set_testimonials_updated_at
  before update on public.testimonials
  for each row execute function public.set_updated_at();

alter table public.testimonials enable row level security;

revoke all on public.testimonials from public;
grant select on public.testimonials to anon, authenticated;
grant insert, update, delete on public.testimonials to authenticated;
grant all on public.testimonials to service_role;

drop policy if exists "testimonials_public_select" on public.testimonials;
create policy "testimonials_public_select"
  on public.testimonials
  for select
  to anon, authenticated
  using (is_published = true and consent_confirmed = true);

drop policy if exists "testimonials_admin_all" on public.testimonials;
create policy "testimonials_admin_all"
  on public.testimonials
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- 3. Optional Testimonial Photos Storage Bucket
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'testimonials',
  'testimonials',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "testimonials_bucket_public_select" on storage.objects;
create policy "testimonials_bucket_public_select"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'testimonials');

drop policy if exists "testimonials_bucket_admin_insert" on storage.objects;
create policy "testimonials_bucket_admin_insert"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'testimonials' and public.is_admin());

drop policy if exists "testimonials_bucket_admin_update" on storage.objects;
create policy "testimonials_bucket_admin_update"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'testimonials' and public.is_admin());

drop policy if exists "testimonials_bucket_admin_delete" on storage.objects;
create policy "testimonials_bucket_admin_delete"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'testimonials' and public.is_admin());
