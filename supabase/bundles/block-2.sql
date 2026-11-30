-- Gethereo v2, block-2 schema (generated from supabase/migrations, do not edit by hand).
-- Paste the whole file into Supabase > SQL Editor and press Run. Run it once.

-- ===== supabase/migrations/0001_core_tables.sql =====
-- Block 2, migration 1: core tables, RLS and explicit API grants.
-- The Supabase project has "grant API access to new tables automatically" OFF,
-- so every privilege is granted here, table by table, with the minimum needed.
-- Writes that users must not do themselves (builds, versions, ledger) have no grant at all.

-- ---------------------------------------------------------------------------
-- profiles (one row per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 60),
  locale       text not null default 'en' check (locale in ('en', 'tr')),
  github_login text,
  created_at   timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.profiles force row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, locale) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------
create table public.projects (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name               text not null check (char_length(name) between 1 and 80),
  idea               text not null check (char_length(idea) between 1 and 2000),
  current_version_id uuid,
  github_repo        text,
  status             text not null default 'active' check (status in ('active', 'archived')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index projects_user_idx on public.projects (user_id, created_at desc);
alter table public.projects enable row level security;
alter table public.projects force row level security;

create policy projects_select_own on public.projects
  for select to authenticated using (user_id = (select auth.uid()));
create policy projects_insert_own on public.projects
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy projects_update_own on public.projects
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
-- no delete policy and no delete grant: projects are archived, not deleted

revoke all on public.projects from anon, authenticated;
grant select on public.projects to authenticated;
grant insert (name, idea) on public.projects to authenticated;     -- user_id comes from the column default
grant update (name, status) on public.projects to authenticated;   -- version pointer is server-only

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- builds (created and changed by the server side only; users can read their own)
-- ---------------------------------------------------------------------------
create table public.builds (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references public.projects (id) on delete cascade,
  user_id            uuid not null references auth.users (id) on delete cascade,
  kind               text not null check (kind in ('create', 'edit')),
  prompt             text not null check (char_length(prompt) <= 4000),
  status             text not null default 'queued' check (status in
                       ('queued','planning','generating','building','checking','fixing',
                        'succeeded','failed','stopped','timed_out')),
  fix_round          int  not null default 0 check (fix_round between 0 and 3),
  estimated_credits  int  not null default 0 check (estimated_credits >= 0),
  reserved_credits   int  not null default 0 check (reserved_credits >= 0),
  charged_credits    int  not null default 0 check (charged_credits >= 0),
  refunded_credits   int  not null default 0 check (refunded_credits >= 0),
  sandbox_id         text,
  sandbox_seconds    int  not null default 0 check (sandbox_seconds >= 0),
  tokens_in          int  not null default 0 check (tokens_in >= 0),
  tokens_out         int  not null default 0 check (tokens_out >= 0),
  model_cost_usd     numeric(12, 6) not null default 0 check (model_cost_usd >= 0),
  result_version_id  uuid,
  error_code         text,
  settled_at         timestamptz,
  started_at         timestamptz not null default now(),
  finished_at        timestamptz,
  constraint builds_money_ok check (charged_credits + refunded_credits <= reserved_credits)
);
create index builds_user_idx on public.builds (user_id, started_at desc);
create index builds_project_idx on public.builds (project_id, started_at desc);
alter table public.builds enable row level security;
alter table public.builds force row level security;
create policy builds_select_own on public.builds
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.builds from anon, authenticated;
grant select on public.builds to authenticated;

-- ---------------------------------------------------------------------------
-- versions (immutable snapshots, written by the server only)
-- ---------------------------------------------------------------------------
create table public.versions (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references public.projects (id) on delete cascade,
  user_id        uuid not null references auth.users (id) on delete cascade,
  number         int  not null check (number >= 1),
  build_id       uuid references public.builds (id) on delete set null,
  summary        text,
  files_path     text,
  files_manifest jsonb,
  created_at     timestamptz not null default now(),
  unique (project_id, number)
);
create index versions_project_idx on public.versions (project_id, number desc);
alter table public.versions enable row level security;
alter table public.versions force row level security;
create policy versions_select_own on public.versions
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.versions from anon, authenticated;
grant select on public.versions to authenticated;

alter table public.projects add constraint projects_current_version_fk
  foreign key (current_version_id) references public.versions (id) on delete set null;
alter table public.builds add constraint builds_result_version_fk
  foreign key (result_version_id) references public.versions (id) on delete set null;

-- ---------------------------------------------------------------------------
-- build_events (live timeline, written by the server only)
-- ---------------------------------------------------------------------------
create table public.build_events (
  id         bigint generated always as identity primary key,
  build_id   uuid not null references public.builds (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  seq        int  not null check (seq >= 0),
  type       text not null check (type in ('status', 'log', 'check', 'fix', 'cost')),
  payload    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (build_id, seq)
);
alter table public.build_events enable row level security;
alter table public.build_events force row level security;
create policy build_events_select_own on public.build_events
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.build_events from anon, authenticated;
grant select on public.build_events to authenticated;

-- ---------------------------------------------------------------------------
-- credit_ledger (append-only; the balance is always the sum of a user's rows)
-- ---------------------------------------------------------------------------
create table public.credit_ledger (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  build_id        uuid references public.builds (id) on delete set null,
  entry_type      text not null check (entry_type in ('grant', 'reserve', 'charge', 'refund', 'adjust')),
  credits         int  not null,
  reason          text not null check (char_length(reason) <= 200),
  cost_breakdown  jsonb not null default '{}'::jsonb,
  idempotency_key text not null unique,
  created_at      timestamptz not null default now(),
  constraint ledger_sign_ok check (
    (entry_type = 'grant'   and credits > 0) or
    (entry_type = 'reserve' and credits < 0) or
    (entry_type = 'refund'  and credits > 0) or
    (entry_type = 'charge'  and credits = 0) or
    (entry_type = 'adjust'  and credits <> 0)
  )
);
create index ledger_user_idx on public.credit_ledger (user_id, created_at desc);
alter table public.credit_ledger enable row level security;
alter table public.credit_ledger force row level security;
create policy ledger_select_own on public.credit_ledger
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.credit_ledger from anon, authenticated;
grant select on public.credit_ledger to authenticated;

-- Append-only, even for privileged roles. Only two narrow exceptions keep account deletion possible:
--   1. a row may be deleted once its user no longer exists (cascade from deleting the account)
--   2. build_id may be set to null when its build is removed; nothing else may change
create function public.credit_ledger_block_changes() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from auth.users u where u.id = old.user_id) then
    return old;
  end if;
  if tg_op = 'UPDATE'
     and new.build_id is null and old.build_id is not null
     and (new.id, new.user_id, new.entry_type, new.credits, new.reason, new.cost_breakdown, new.idempotency_key, new.created_at)
         is not distinct from
         (old.id, old.user_id, old.entry_type, old.credits, old.reason, old.cost_breakdown, old.idempotency_key, old.created_at) then
    return new;
  end if;
  raise exception 'credit_ledger is append-only';
end $$;
create trigger credit_ledger_no_update before update or delete on public.credit_ledger
  for each row execute function public.credit_ledger_block_changes();
create trigger credit_ledger_no_truncate before truncate on public.credit_ledger
  for each statement execute function public.credit_ledger_block_changes();

-- ---------------------------------------------------------------------------
-- rate_limits (server-only; RLS on, no policies, no grants for API roles)
-- ---------------------------------------------------------------------------
create table public.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  count        int not null default 0 check (count >= 0),
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;
alter table public.rate_limits force row level security;
revoke all on public.rate_limits from anon, authenticated;

-- ---------------------------------------------------------------------------
-- app_heartbeat (keep-alive target: one public row, no user data)
-- ---------------------------------------------------------------------------
create table public.app_heartbeat (
  id   int primary key check (id = 1),
  note text not null default 'ok'
);
insert into public.app_heartbeat (id) values (1);
alter table public.app_heartbeat enable row level security;
alter table public.app_heartbeat force row level security;
create policy heartbeat_read on public.app_heartbeat
  for select to anon, authenticated using (true);
revoke all on public.app_heartbeat from anon, authenticated;
grant select on public.app_heartbeat to anon, authenticated;

-- ===== supabase/migrations/0002_signup_and_credits.sql =====
-- Block 2, migration 2: profile + starter credits on sign-up, and the credit functions.
-- Everything here lives in the "private" schema, which the API does not expose,
-- and no API role can execute it. Only privileged server code can (later blocks).

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Sign-up: create the profile and give the starter credits (10, one time).
-- ---------------------------------------------------------------------------
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  insert into public.credit_ledger (user_id, entry_type, credits, reason, idempotency_key)
  values (new.id, 'grant', 10, 'starter_credits', 'starter:' || new.id::text)
  on conflict (idempotency_key) do nothing;
  return new;
end $$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Balance of the signed-in user (reads only their own rows through RLS).
-- ---------------------------------------------------------------------------
create function public.credit_balance() returns int
language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(credits), 0)::int from public.credit_ledger
$$;
revoke all on function public.credit_balance() from public, anon;
grant execute on function public.credit_balance() to authenticated;

-- ---------------------------------------------------------------------------
-- Reserve: hold credits before a build. Atomic, idempotent, never below zero.
-- ---------------------------------------------------------------------------
create function private.credit_reserve(p_build uuid, p_credits int, p_key text)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  b public.builds%rowtype;
  bal int;
begin
  if p_credits is null or p_credits < 1 then raise exception 'invalid_amount'; end if;
  select * into b from public.builds where id = p_build for update;
  if not found then raise exception 'build_not_found'; end if;

  -- same key again: nothing happens, report the current balance
  if exists (select 1 from public.credit_ledger where idempotency_key = p_key) then
    select coalesce(sum(credits), 0)::int into bal from public.credit_ledger where user_id = b.user_id;
    return bal;
  end if;
  if b.reserved_credits > 0 then raise exception 'already_reserved'; end if;

  perform pg_advisory_xact_lock(hashtextextended(b.user_id::text, 0));
  select coalesce(sum(credits), 0)::int into bal from public.credit_ledger where user_id = b.user_id;
  if bal < p_credits then raise exception 'insufficient_credits'; end if;

  insert into public.credit_ledger (user_id, build_id, entry_type, credits, reason, idempotency_key)
  values (b.user_id, p_build, 'reserve', -p_credits, 'build_reserve', p_key);
  update public.builds set reserved_credits = p_credits, estimated_credits = greatest(estimated_credits, 0)
   where id = p_build;
  return bal - p_credits;
end $$;

-- ---------------------------------------------------------------------------
-- Settle: success = charge the actual cost (never above the reservation),
-- refund the difference. Failure/stop/timeout = charge 0, refund everything.
-- Runs once per build; a second call with the same key does nothing.
-- ---------------------------------------------------------------------------
create function private.credit_settle(
  p_build uuid, p_actual int, p_succeeded boolean, p_breakdown jsonb, p_key text)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  b public.builds%rowtype;
  charge int;
  refund int;
begin
  select * into b from public.builds where id = p_build for update;
  if not found then raise exception 'build_not_found'; end if;
  if b.settled_at is not null then return b.refunded_credits; end if;  -- already settled
  if b.reserved_credits < 1 then raise exception 'nothing_reserved'; end if;

  charge := case when p_succeeded then least(greatest(coalesce(p_actual, 0), 0), b.reserved_credits) else 0 end;
  refund := b.reserved_credits - charge;

  insert into public.credit_ledger (user_id, build_id, entry_type, credits, reason, cost_breakdown, idempotency_key)
  values (b.user_id, p_build, 'charge', 0,
          case when p_succeeded then 'build_charged' else 'build_not_charged' end,
          coalesce(p_breakdown, '{}'::jsonb) || jsonb_build_object('charged', charge, 'reserved', b.reserved_credits),
          p_key || ':charge');
  if refund > 0 then
    insert into public.credit_ledger (user_id, build_id, entry_type, credits, reason, idempotency_key)
    values (b.user_id, p_build, 'refund', refund,
            case when p_succeeded then 'build_difference_refunded' else 'build_refunded' end,
            p_key || ':refund');
  end if;

  update public.builds
     set charged_credits = charge, refunded_credits = refund, settled_at = now(),
         finished_at = coalesce(finished_at, now())
   where id = p_build;
  return refund;
end $$;

revoke all on function private.credit_reserve(uuid, int, text) from public, anon, authenticated;
revoke all on function private.credit_settle(uuid, int, boolean, jsonb, text) from public, anon, authenticated;
