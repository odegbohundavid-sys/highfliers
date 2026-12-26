-- Sample seed for HIGHFLIERS approved emails.
-- Replace with real admin and participant emails before running in Supabase.

insert into public.approved_emails (email, role, full_name, cohort, is_active)
values
  ('host@highfliers.example', 'admin', 'Amoo Covenant Omobolanle', 1, true),
  ('participant1@university.edu', 'participant', 'Participant', 1, true)
on conflict (email) do update
  set role = excluded.role,
      full_name = excluded.full_name,
      cohort = excluded.cohort,
      is_active = excluded.is_active;
