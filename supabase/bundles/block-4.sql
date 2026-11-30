-- Gethereo v2, block-4 schema (generated from supabase/migrations, do not edit by hand).
-- Paste the whole file into Supabase > SQL Editor and press Run. Run it once.

-- ===== supabase/migrations/0005_ai_builds_versions.sql =====
-- Block 4/5, migration 5: storage for generated projects, versions with files, build mode and usage columns.
-- Same rules as before: users can only READ their own versions; everything else is written by the server
-- through the service_role database role with explicit, minimal grants.

alter table public.builds
  add column mode text not null default 'starter' check (mode in ('starter', 'ai'));

alter table public.versions
  add column files jsonb;   -- array of {path, content}; size is capped by the server before saving

-- ---------------------------------------------------------------------------
-- build_artifacts: the plan and the files of a build that is still running (server only).
-- ---------------------------------------------------------------------------
create table public.build_artifacts (
  build_id   uuid primary key references public.builds (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  spec       jsonb,
  files      jsonb check (files is null or pg_column_size(files) < 4000000),
  updated_at timestamptz not null default now()
);
alter table public.build_artifacts enable row level security;
alter table public.build_artifacts force row level security;
revoke all on public.build_artifacts from anon, authenticated, service_role;
grant select, insert on public.build_artifacts to service_role;
grant update (spec, files, updated_at) on public.build_artifacts to service_role;

-- ---------------------------------------------------------------------------
-- service_role: usage columns and reading versions (to start an edit from the current version)
-- ---------------------------------------------------------------------------
grant update (tokens_in, tokens_out, model_cost_usd) on public.builds to service_role;
revoke all on public.versions from service_role;
grant select on public.versions to service_role;

-- ---------------------------------------------------------------------------
-- Start a build (replaces the 0004 version): now with a mode and a prompt.
-- An edit needs an existing version to start from.
-- ---------------------------------------------------------------------------
drop function public.server_start_build(uuid, uuid, text, text, int);

create function public.server_start_build(p_user uuid, p_project uuid, p_kind text, p_mode text, p_prompt text, p_credits int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  bid uuid := gen_random_uuid();
  running int;
  cur uuid;
begin
  if p_kind not in ('create', 'edit') then raise exception 'invalid_kind'; end if;
  if p_mode not in ('starter', 'ai') then raise exception 'invalid_mode'; end if;
  if p_credits is null or p_credits < 1 then raise exception 'invalid_amount'; end if;
  select current_version_id into cur from public.projects
   where id = p_project and user_id = p_user and status = 'active';
  if not found then raise exception 'project_not_found'; end if;
  if p_kind = 'edit' and cur is null then raise exception 'no_version'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 1));
  select count(*) into running from public.builds
   where user_id = p_user and status in ('queued','planning','generating','building','checking','fixing');
  if running >= 2 then raise exception 'too_many_running'; end if;

  insert into public.builds (id, project_id, user_id, kind, mode, prompt, estimated_credits)
  values (bid, p_project, p_user, p_kind, p_mode, left(coalesce(p_prompt, ''), 4000), p_credits);
  perform private.credit_reserve(bid, p_credits, 'reserve:' || bid::text);
  return bid;
end $$;
revoke all on function public.server_start_build(uuid, uuid, text, text, text, int) from public, anon, authenticated;
grant execute on function public.server_start_build(uuid, uuid, text, text, text, int) to service_role;

-- ---------------------------------------------------------------------------
-- Save the finished project as the next version of its project. Safe to repeat (one version per build).
-- ---------------------------------------------------------------------------
create function public.server_create_version(p_build uuid, p_summary text)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  b public.builds%rowtype;
  art jsonb;
  vid uuid;
  num int;
begin
  select * into b from public.builds where id = p_build for update;
  if not found then raise exception 'build_not_found'; end if;
  select number into num from public.versions where build_id = p_build;
  if found then return num; end if;
  select files into art from public.build_artifacts where build_id = p_build;
  if art is null or jsonb_typeof(art) <> 'array' then raise exception 'no_files'; end if;
  perform pg_advisory_xact_lock(hashtextextended(b.project_id::text, 3));
  select coalesce(max(number), 0) + 1 into num from public.versions where project_id = b.project_id;
  vid := gen_random_uuid();
  insert into public.versions (id, project_id, user_id, number, build_id, summary, files, files_manifest)
  values (vid, b.project_id, b.user_id, num, p_build, left(p_summary, 500), art,
          (select jsonb_agg(jsonb_build_object('path', f ->> 'path', 'size', length(f ->> 'content')) order by f ->> 'path')
             from jsonb_array_elements(art) f));
  update public.projects set current_version_id = vid where id = b.project_id;
  update public.builds set result_version_id = vid where id = p_build;
  return num;
end $$;
revoke all on function public.server_create_version(uuid, text) from public, anon, authenticated;
grant execute on function public.server_create_version(uuid, text) to service_role;
