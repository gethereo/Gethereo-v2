-- Gethereo v2, block-3b schema (generated from supabase/migrations, do not edit by hand).
-- Paste the whole file into Supabase > SQL Editor and press Run. Run it once.

-- ===== supabase/migrations/0004_build_runner.sql =====
-- Block 3, migration 4: what the server needs to run builds safely.
-- The server uses the Supabase secret key, which acts as the "service_role" database role.
-- That role gets ONLY the privileges below (table by table, function by function).
-- Users never get write access to builds, events or credits; they can only ask to stop their own build.

-- ---------------------------------------------------------------------------
-- builds: job-runner columns
-- ---------------------------------------------------------------------------
alter table public.builds
  add column step_index       int not null default 0 check (step_index between 0 and 20),
  add column lease_until      timestamptz,
  add column stop_requested   boolean not null default false,
  add column last_progress_at timestamptz not null default now();

create index builds_active_idx on public.builds (last_progress_at)
  where status in ('queued','planning','generating','building','checking','fixing');

-- ---------------------------------------------------------------------------
-- service_role: minimal table privileges (RLS is bypassed by this role, so grants are the fence)
-- ---------------------------------------------------------------------------
grant usage on schema public to service_role;
revoke all on public.builds from service_role;
grant select on public.builds to service_role;
grant update (status, step_index, sandbox_id, fix_round, error_code, sandbox_seconds, last_progress_at, lease_until)
  on public.builds to service_role;
revoke all on public.build_events from service_role;
grant select on public.build_events to service_role;
revoke all on public.projects from service_role;
grant select on public.projects to service_role;

-- ---------------------------------------------------------------------------
-- Admin list (who may use the owner-only sandbox check page). Users can only see their own row.
-- Rows are added by hand in the SQL editor, never through the API.
-- ---------------------------------------------------------------------------
create table public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;
alter table public.admin_users force row level security;
create policy admin_users_select_own on public.admin_users
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;

-- ---------------------------------------------------------------------------
-- Start a build: checks the project, limits parallel builds, creates the build and reserves credits
-- in ONE transaction. If anything fails (for example not enough credits), nothing is created.
-- ---------------------------------------------------------------------------
create function public.server_start_build(p_user uuid, p_project uuid, p_kind text, p_prompt text, p_credits int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  bid uuid := gen_random_uuid();
  running int;
begin
  if p_kind not in ('create', 'edit') then raise exception 'invalid_kind'; end if;
  if p_credits is null or p_credits < 1 then raise exception 'invalid_amount'; end if;
  if not exists (select 1 from public.projects where id = p_project and user_id = p_user and status = 'active') then
    raise exception 'project_not_found';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 1));
  select count(*) into running from public.builds
   where user_id = p_user and status in ('queued','planning','generating','building','checking','fixing');
  if running >= 2 then raise exception 'too_many_running'; end if;

  insert into public.builds (id, project_id, user_id, kind, prompt, estimated_credits)
  values (bid, p_project, p_user, p_kind, left(coalesce(p_prompt, ''), 4000), p_credits);
  perform private.credit_reserve(bid, p_credits, 'reserve:' || bid::text);
  return bid;
end $$;

-- ---------------------------------------------------------------------------
-- Claim a build for one worker for a short lease. Returns nothing if it is finished,
-- missing, or another worker holds a valid lease. An expired lease can be taken over.
-- ---------------------------------------------------------------------------
create function public.server_claim_build(p_build uuid, p_lease_seconds int)
returns setof public.builds
language sql security definer set search_path = '' as $$
  update public.builds
     set lease_until = now() + make_interval(secs => least(greatest(p_lease_seconds, 5), 600)),
         last_progress_at = now()
   where id = p_build
     and status in ('queued','planning','generating','building','checking','fixing')
     and (lease_until is null or lease_until < now())
  returning *;
$$;

-- ---------------------------------------------------------------------------
-- Append an event with the next sequence number; stops silently after the per-build cap.
-- ---------------------------------------------------------------------------
create function public.server_append_event(p_build uuid, p_type text, p_payload jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
  total int;
begin
  if p_type not in ('status','log','check','fix','cost') then raise exception 'invalid_type'; end if;
  select user_id into uid from public.builds where id = p_build;
  if uid is null then raise exception 'build_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_build::text, 2));
  select count(*) into total from public.build_events where build_id = p_build;
  if total >= 400 then return; end if;
  insert into public.build_events (build_id, user_id, seq, type, payload)
  values (p_build, uid, (select coalesce(max(seq) + 1, 0) from public.build_events where build_id = p_build), p_type,
          case when pg_column_size(p_payload) > 12000 then jsonb_build_object('truncated', true) else coalesce(p_payload, '{}'::jsonb) end);
end $$;

-- ---------------------------------------------------------------------------
-- Settle: charge or refund through the credit functions, then close the build. Safe to repeat.
-- ---------------------------------------------------------------------------
create function public.server_settle_build(
  p_build uuid, p_actual int, p_succeeded boolean, p_final_status text,
  p_error_code text, p_sandbox_seconds int, p_breakdown jsonb)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  refunded int;
begin
  if p_final_status not in ('succeeded','failed','stopped','timed_out') then raise exception 'invalid_status'; end if;
  if (p_final_status = 'succeeded') <> coalesce(p_succeeded, false) then raise exception 'status_mismatch'; end if;
  refunded := private.credit_settle(p_build, p_actual, p_succeeded, p_breakdown, 'settle:' || p_build::text);
  update public.builds
     set status = p_final_status, error_code = left(p_error_code, 100),
         sandbox_seconds = greatest(coalesce(p_sandbox_seconds, 0), 0),
         lease_until = null, last_progress_at = now()
   where id = p_build;
  return refunded;
end $$;

-- ---------------------------------------------------------------------------
-- Builds with no progress for a while (for the watchdog).
-- ---------------------------------------------------------------------------
create function public.server_find_stale_builds(p_idle_seconds int, p_limit int)
returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.builds
   where status in ('queued','planning','generating','building','checking','fixing')
     and last_progress_at < now() - make_interval(secs => greatest(p_idle_seconds, 1))
     and (lease_until is null or lease_until < now())
   order by last_progress_at
   limit least(greatest(p_limit, 1), 20);
$$;

-- ---------------------------------------------------------------------------
-- A signed-in user may ask to stop THEIR OWN running build. Nothing else.
-- ---------------------------------------------------------------------------
create function public.request_build_stop(p_build uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  update public.builds set stop_requested = true
   where id = p_build and user_id = auth.uid()
     and status in ('queued','planning','generating','building','checking','fixing');
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke all on function public.server_start_build(uuid, uuid, text, text, int) from public, anon, authenticated;
revoke all on function public.server_claim_build(uuid, int) from public, anon, authenticated;
revoke all on function public.server_append_event(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.server_settle_build(uuid, int, boolean, text, text, int, jsonb) from public, anon, authenticated;
revoke all on function public.server_find_stale_builds(int, int) from public, anon, authenticated;
revoke all on function public.request_build_stop(uuid) from public, anon;
grant execute on function public.server_start_build(uuid, uuid, text, text, int) to service_role;
grant execute on function public.server_claim_build(uuid, int) to service_role;
grant execute on function public.server_append_event(uuid, text, jsonb) to service_role;
grant execute on function public.server_settle_build(uuid, int, boolean, text, text, int, jsonb) to service_role;
grant execute on function public.server_find_stale_builds(int, int) to service_role;
grant execute on function public.request_build_stop(uuid) to authenticated;
