-- Gethereo v2, block-3 schema (generated from supabase/migrations, do not edit by hand).
-- Paste the whole file into Supabase > SQL Editor and press Run. Run it once.

-- ===== supabase/migrations/0003_rate_limit.sql =====
-- Block 3, migration 3: per-user fixed-window rate limit.
-- The caller can only ever count hits for THEIR OWN id (taken from auth.uid()), so a user cannot
-- reset or touch anyone else's counters, and the rate_limits table itself stays closed to the API.
-- The limits (numbers) are chosen by the server code from src/server/config/limits.ts.

create function public.rate_limit_hit(p_bucket text, p_limit int, p_window_seconds int)
returns table (allowed boolean, hits int, retry_after_seconds int)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  win timestamptz;
  k   text;
  n   int;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_bucket is null or p_bucket !~ '^[a-z][a-z_]{0,31}$' then raise exception 'invalid_bucket'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 10000 then raise exception 'invalid_limit'; end if;
  if p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then raise exception 'invalid_window'; end if;

  k   := uid::text || ':' || p_bucket;
  win := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.rate_limits as r (key, window_start, count) values (k, win, 1)
  on conflict (key, window_start) do update set count = r.count + 1
  returning r.count into n;

  -- housekeeping: drop this user's old windows (keeps the table small without a separate job)
  delete from public.rate_limits where key = k and window_start < now() - interval '2 days';

  return query select
    n <= p_limit,
    n,
    case when n <= p_limit then 0
         else greatest(1, ceil(extract(epoch from (win + make_interval(secs => p_window_seconds) - now())))::int) end;
end $$;

revoke all on function public.rate_limit_hit(text, int, int) from public, anon;
grant execute on function public.rate_limit_hit(text, int, int) to authenticated;
