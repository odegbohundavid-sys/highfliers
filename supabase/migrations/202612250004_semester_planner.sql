-- HIGHFLIERS Academic Mentorship Program
-- Semester Course & GPA Planner, Admin-Editable Grade Scale, & Private Course Registration Storage

-- ---------------------------------------------------------------------------
-- 1. Admin-Editable Grade Scale on program_settings
-- ---------------------------------------------------------------------------

alter table public.program_settings
  add column if not exists grade_scale jsonb not null default '[
    {"grade":"A","points":5,"min_score":70,"max_score":100},
    {"grade":"B","points":4,"min_score":60,"max_score":69},
    {"grade":"C","points":3,"min_score":50,"max_score":59},
    {"grade":"D","points":2,"min_score":45,"max_score":49},
    {"grade":"E","points":1,"min_score":40,"max_score":44},
    {"grade":"F","points":0,"min_score":0,"max_score":39}
  ]'::jsonb;

-- ---------------------------------------------------------------------------
-- 2. Semester Planner Columns on goals
-- ---------------------------------------------------------------------------

alter table public.goals
  add column if not exists target_gpa numeric(3, 2) check (target_gpa between 0 and 5),
  add column if not exists current_cgpa numeric(3, 2) check (current_cgpa between 0 and 5),
  add column if not exists completed_units numeric(6, 2) check (completed_units >= 0),
  add column if not exists registration_form_path text;

-- ---------------------------------------------------------------------------
-- 3. Private Storage Bucket for Course Registration Forms (PDF or Image)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'course-registrations',
  'course-registrations',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "course_reg_select_own_or_admin"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'course-registrations'
    and (
      public.is_admin()
      or ((storage.foldername(name))[1] = auth.uid()::text and public.is_active_user())
    )
  );

create policy "course_reg_insert_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'course-registrations'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_active_user()
  );

create policy "course_reg_update_own"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'course-registrations'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_active_user()
  );

create policy "course_reg_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'course-registrations'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_active_user()
  );
