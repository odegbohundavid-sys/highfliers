-- HIGHFLIERS Academic Mentorship Program
-- Step 9: Resource Library (Private Storage, Moderation, & Metadata)

alter table public.resources
  alter column url drop not null;

alter table public.resources
  add column if not exists course_or_topic text,
  add column if not exists resource_type text not null default 'link'
    check (resource_type in ('pdf', 'docx', 'pptx', 'audio', 'link')),
  add column if not exists file_path text,
  add column if not exists file_name text,
  add column if not exists file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  add column if not exists mime_type text,
  add column if not exists uploader_name text,
  add column if not exists status text not null default 'approved'
    check (status in ('pending', 'approved', 'rejected')),
  add column if not exists rights_confirmed boolean not null default false,
  add column if not exists reviewed_by uuid references public.users (id) on delete set null,
  add column if not exists reviewed_at timestamptz;

drop policy if exists "resources_select_published" on public.resources;

create policy "resources_select_approved_or_own"
  on public.resources
  for select
  to authenticated
  using (
    public.is_active_user()
    and (
      (status = 'approved' and is_published = true)
      or created_by = auth.uid()
    )
  );

create policy "resources_insert_own_pending"
  on public.resources
  for insert
  to authenticated
  with check (
    public.is_active_user()
    and created_by = auth.uid()
    and status = 'pending'
    and is_published = false
    and rights_confirmed = true
  );

create policy "resources_delete_own_pending"
  on public.resources
  for delete
  to authenticated
  using (
    public.is_active_user()
    and created_by = auth.uid()
    and status = 'pending'
  );

-- Private Supabase Storage bucket for Resource Library (25 MB limit)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resources',
  'resources',
  false,
  26214400,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'audio/mpeg',
    'audio/mp3',
    'audio/mp4',
    'audio/x-m4a',
    'audio/wav',
    'audio/ogg',
    'audio/webm',
    'audio/aac',
    'audio/flac'
  ]
)
on conflict (id) do nothing;

create policy "resources_bucket_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'resources'
    and (
      public.is_admin()
      or (
        public.is_active_user()
        and (
          (storage.foldername(name))[1] = auth.uid()::text
          or exists (
            select 1
            from public.resources r
            where r.file_path = storage.objects.name
              and r.status = 'approved'
              and r.is_published = true
          )
        )
      )
    )
  );

create policy "resources_bucket_insert_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'resources'
    and public.is_active_user()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "resources_bucket_delete_own_or_admin"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'resources'
    and (
      public.is_admin()
      or (
        public.is_active_user()
        and (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );
