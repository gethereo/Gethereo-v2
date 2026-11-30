-- Gethereo v2, block-9 schema (generated from supabase/migrations, do not edit by hand).
-- Paste the whole file into Supabase > SQL Editor and press Run. Run it once.

-- ===== supabase/migrations/0010_sites.sql =====
-- Publishing: one public site per project, at a short address chosen by the owner (slug).
-- The site points at ONE saved version. Only the server writes this table (after checking the owner and the slug);
-- people can read their own row. The public page itself is served by the server from the stored preview page.

create table public.sites (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null unique references public.projects (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  slug         text not null
    check (slug ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' and slug !~ '--')
    check (slug <> all (array['www', 'api', 'app', 'admin', 'beta', 'mail', 'static', 'assets', 'cdn', 'docs', 'help', 'blog', 'status', 'login', 'signup', 'support', 'gethereo', 'preview', 'projects', 'pricing', 'credits'])),
  version_id   uuid not null references public.versions (id) on delete cascade,
  published_at timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index sites_slug_key on public.sites (slug);
create trigger sites_touch before update on public.sites for each row execute function public.touch_updated_at();

alter table public.sites enable row level security;
alter table public.sites force row level security;
create policy sites_select_own on public.sites for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.sites from anon, authenticated, service_role;
grant select on public.sites to authenticated;
grant select, insert, delete on public.sites to service_role;
grant update (slug, version_id, updated_at) on public.sites to service_role;
