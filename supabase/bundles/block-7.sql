-- Gethereo v2, block-7 schema (generated from supabase/migrations, do not edit by hand).
-- Paste the whole file into Supabase > SQL Editor and press Run. Run it once.

-- ===== supabase/migrations/0008_supabase_connection.sql =====
-- Connect the person's OWN Supabase project to a Gethereo project: its address and its PUBLIC (anon / publishable) key.
-- Only the server writes these two columns, after checking that the key is not a secret key. Users can read their own row (RLS).
-- Secret keys are never stored: the check constraints below are a second line of defence behind the server check.

alter table public.projects
  add column supabase_url      text check (supabase_url is null or supabase_url ~ '^https://[a-z0-9]{10,30}\.supabase\.co$'),
  add column supabase_anon_key text check (supabase_anon_key is null or (char_length(supabase_anon_key) between 30 and 2000 and supabase_anon_key !~ '^sb_secret_')),
  add constraint projects_supabase_pair check ((supabase_url is null) = (supabase_anon_key is null));

grant update (supabase_url, supabase_anon_key) on public.projects to service_role;
