-- HIGHFLIERS Academic Mentorship Program
-- Step 6: Sunday Review columns & participant RLS policies

alter table public.reviews
  add column if not exists hours_achieved numeric(5, 2) not null default 0 check (hours_achieved >= 0),
  add column if not exists work_completed text,
  add column if not exists next_week_tasks jsonb not null default '[]'::jsonb,
  add column if not exists submitted_at timestamptz;

create policy "reviews_insert_own"
  on public.reviews
  for insert
  to authenticated
  with check (auth.uid() = user_id and public.is_active_user());

create policy "reviews_update_own"
  on public.reviews
  for update
  to authenticated
  using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());
