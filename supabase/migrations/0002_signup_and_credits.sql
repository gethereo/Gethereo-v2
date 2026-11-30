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
