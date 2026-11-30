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
