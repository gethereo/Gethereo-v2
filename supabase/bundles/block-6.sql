-- Gethereo v2, block-6 schema (generated from supabase/migrations, do not edit by hand).
-- Paste the whole file into Supabase > SQL Editor and press Run. Run it once.

-- ===== supabase/migrations/0007_chat_messages.sql =====
-- Chat mode: a conversation per project. Users can read their own messages; only the server writes them
-- (through the service_role database role), so nobody can forge an assistant answer or an action card.

create table public.messages (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references public.projects (id) on delete cascade,
  user_id        uuid not null references auth.users (id) on delete cascade,
  role           text not null check (role in ('user', 'assistant')),
  content        text not null check (char_length(content) between 1 and 4000),
  -- an assistant message may carry a proposed action, for example {"type":"build","brief":"...","kind":"edit","state":"pending"}
  action         jsonb check (action is null or pg_column_size(action) < 4000),
  tokens_in      int not null default 0 check (tokens_in >= 0),
  tokens_out     int not null default 0 check (tokens_out >= 0),
  model_cost_usd numeric(12, 6) not null default 0 check (model_cost_usd >= 0),
  created_at     timestamptz not null default now()
);
create index messages_project_idx on public.messages (project_id, created_at);
alter table public.messages enable row level security;
alter table public.messages force row level security;
create policy messages_select_own on public.messages
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.messages from anon, authenticated, service_role;
grant select on public.messages to authenticated;
grant select, insert on public.messages to service_role;
grant update (action) on public.messages to service_role;
