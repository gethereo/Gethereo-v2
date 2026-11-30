-- Gethereo v2, block-8 schema (generated from supabase/migrations, do not edit by hand).
-- Paste the whole file into Supabase > SQL Editor and press Run. Run it once.

-- ===== supabase/migrations/0009_project_env_vars.sql =====
-- Public build-time variables (names start with VITE_) that a person sets for a project. They end up in the browser
-- bundle of the exported project, so they are public by nature; the server refuses values that look like secrets.
-- Only the server writes the column. Users can read their own row (RLS).

alter table public.projects
  add column env_vars jsonb not null default '{}'::jsonb
    check (jsonb_typeof(env_vars) = 'object' and pg_column_size(env_vars) < 12000);

grant update (env_vars) on public.projects to service_role;
