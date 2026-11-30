-- Assertions. Any failure raises an exception and stops the run.
\set ON_ERROR_STOP on
\set QUIET on

create function pg_temp.fails(sql text) returns boolean language plpgsql as $$
begin execute sql; return false; exception when others then return true; end $$;
create function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, false);
  execute 'set role authenticated';
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', false);
  execute 'set role anon';
end $$;
create function pg_temp.assert(ok boolean, msg text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', msg; end if; end $$;

-- two users (sign-up trigger creates profile + starter credits)
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.test'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@example.test');

-- 1. sign-up trigger
select pg_temp.assert((select count(*) from public.profiles) = 2, 'profiles created on sign-up');
select pg_temp.assert((select sum(credits) from public.credit_ledger) = 20, 'starter credits 10 each');
insert into auth.users (id, email) values ('cccccccc-0000-0000-0000-000000000003', 'c@example.test');
delete from auth.users where id = 'cccccccc-0000-0000-0000-000000000003';

-- 2. user A creates a project, user B cannot see or change it
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
insert into public.projects (name, idea) values ('A project', 'idea of A');
select pg_temp.assert((select count(*) from public.projects) = 1, 'A sees own project');
select pg_temp.assert((select user_id from public.projects limit 1) = 'aaaaaaaa-0000-0000-0000-000000000001', 'user_id defaults to caller');
select pg_temp.assert((select public.credit_balance()) = 10, 'A balance 10');
select pg_temp.assert((select count(*) from public.profiles) = 1, 'A sees only own profile');
select pg_temp.assert((select count(*) from public.credit_ledger) = 1, 'A sees only own ledger');
reset role;

select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.assert((select count(*) from public.projects) = 0, 'B cannot see A project');
select pg_temp.assert((select count(*) from public.credit_ledger) = 1 and public.credit_balance() = 10, 'B sees own ledger only');
select pg_temp.assert(pg_temp.fails($q$ insert into public.projects (user_id, name, idea) values ('aaaaaaaa-0000-0000-0000-000000000001','x','y') $q$), 'B cannot insert for A (no user_id grant)');
do $$ declare n int; begin
  update public.projects set name = 'hacked'; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: B updated A project'; end if;
end $$;
select pg_temp.assert(pg_temp.fails($q$ delete from public.projects $q$), 'no delete grant on projects');
select pg_temp.assert(pg_temp.fails($q$ update public.projects set current_version_id = null $q$), 'current_version_id not writable');
select pg_temp.assert(pg_temp.fails($q$ insert into public.credit_ledger (user_id, entry_type, credits, reason, idempotency_key) values (auth.uid(),'grant',999,'cheat','k1') $q$), 'user cannot write ledger');
select pg_temp.assert(pg_temp.fails($q$ update public.credit_ledger set credits = 999 $q$), 'user cannot update ledger');
select pg_temp.assert(pg_temp.fails($q$ insert into public.builds (project_id,user_id,kind,prompt) values (gen_random_uuid(),auth.uid(),'create','x') $q$), 'user cannot create builds');
select pg_temp.assert(pg_temp.fails($q$ insert into public.versions (project_id,user_id,number) values (gen_random_uuid(),auth.uid(),1) $q$), 'user cannot create versions');
select pg_temp.assert(pg_temp.fails($q$ insert into public.build_events (build_id,user_id,seq,type) values (gen_random_uuid(),auth.uid(),0,'log') $q$), 'user cannot write events');
select pg_temp.assert(pg_temp.fails($q$ select * from public.rate_limits $q$), 'rate_limits closed to users');
select pg_temp.assert(pg_temp.fails($q$ update public.profiles set github_login = 'x' $q$), 'profile github_login not writable');
update public.profiles set display_name = 'Bee', locale = 'tr';
select pg_temp.assert((select display_name from public.profiles) = 'Bee', 'B can edit own display_name');
select pg_temp.assert(pg_temp.fails($q$ select private.credit_reserve(gen_random_uuid(), 1, 'x') $q$), 'users cannot call private credit functions');
reset role;

-- 3. anonymous visitors
select pg_temp.as_anon();
select pg_temp.assert(pg_temp.fails($q$ select * from public.projects $q$), 'anon has no projects access');
select pg_temp.assert(pg_temp.fails($q$ select * from public.profiles $q$), 'anon has no profiles access');
select pg_temp.assert(pg_temp.fails($q$ select * from public.credit_ledger $q$), 'anon has no ledger access');
select pg_temp.assert(pg_temp.fails($q$ select public.credit_balance() $q$), 'anon cannot call credit_balance');
select pg_temp.assert((select count(*) from public.app_heartbeat) = 1, 'anon can read the heartbeat row');
select pg_temp.assert(pg_temp.fails($q$ update public.app_heartbeat set note = 'x' $q$), 'anon cannot write heartbeat');
select pg_temp.assert(pg_temp.fails($q$ insert into public.app_heartbeat (id) values (2) $q$), 'anon cannot insert heartbeat');
reset role;

-- 4. archive instead of delete
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
update public.projects set status = 'archived';
select pg_temp.assert((select status from public.projects) = 'archived', 'A can archive own project');
select pg_temp.assert(pg_temp.fails($q$ update public.projects set status = 'bogus' $q$), 'status check works');
reset role;

-- 5. credit functions (called as the privileged owner, the way server code will)
insert into public.builds (id, project_id, user_id, kind, prompt)
select 'dddddddd-0000-0000-0000-00000000000d', id, user_id, 'create', 'build it' from public.projects limit 1;

select pg_temp.assert(pg_temp.fails($q$ select private.credit_reserve('dddddddd-0000-0000-0000-00000000000d', 11, 'r-big') $q$), 'cannot reserve more than balance');
select pg_temp.assert((select private.credit_reserve('dddddddd-0000-0000-0000-00000000000d', 4, 'r1')) = 6, 'reserve 4 leaves 6');
select pg_temp.assert((select private.credit_reserve('dddddddd-0000-0000-0000-00000000000d', 4, 'r1')) = 6, 'same key twice reserves once');
select pg_temp.assert((select count(*) from public.credit_ledger where build_id = 'dddddddd-0000-0000-0000-00000000000d') = 1, 'one reserve entry');
select pg_temp.assert(pg_temp.fails($q$ select private.credit_reserve('dddddddd-0000-0000-0000-00000000000d', 1, 'r2') $q$), 'second reserve on same build refused');

-- success, actual cost above reservation is capped at reservation; actual 3 -> refund 1
select pg_temp.assert((select private.credit_settle('dddddddd-0000-0000-0000-00000000000d', 3, true, '{"tokens_in":10}', 's1')) = 1, 'settle success refunds the difference');
select pg_temp.assert((select private.credit_settle('dddddddd-0000-0000-0000-00000000000d', 3, true, '{}', 's1')) = 1, 'settle is idempotent');
select pg_temp.assert((select sum(credits) from public.credit_ledger where user_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 7, 'balance after charge 3 is 7');
select pg_temp.assert((select charged_credits from public.builds where id = 'dddddddd-0000-0000-0000-00000000000d') = 3, 'build charged 3');
select pg_temp.assert((select count(*) from public.credit_ledger where build_id = 'dddddddd-0000-0000-0000-00000000000d' and entry_type = 'refund') = 1, 'refund written once');

-- failure: full refund
insert into public.builds (id, project_id, user_id, kind, prompt)
select 'eeeeeeee-0000-0000-0000-00000000000e', id, user_id, 'edit', 'fix it' from public.projects limit 1;
select private.credit_reserve('eeeeeeee-0000-0000-0000-00000000000e', 2, 'r3');
select pg_temp.assert((select sum(credits) from public.credit_ledger where user_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 5, 'reserved 2 leaves 5');
select private.credit_settle('eeeeeeee-0000-0000-0000-00000000000e', 2, false, '{}', 's2');
select pg_temp.assert((select sum(credits) from public.credit_ledger where user_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 7, 'failed build refunded in full');
select pg_temp.assert((select charged_credits from public.builds where id = 'eeeeeeee-0000-0000-0000-00000000000e') = 0, 'failed build charged 0');

-- append-only, even for the owner
select pg_temp.assert(pg_temp.fails($q$ update public.credit_ledger set credits = credits $q$), 'ledger update blocked for owner');
select pg_temp.assert(pg_temp.fails($q$ delete from public.credit_ledger $q$), 'ledger delete blocked for owner');
select pg_temp.assert(pg_temp.fails($q$ truncate public.credit_ledger $q$), 'ledger truncate blocked for owner');
-- duplicate keys and wrong signs are rejected
select pg_temp.assert(pg_temp.fails($q$ insert into public.credit_ledger (user_id,entry_type,credits,reason,idempotency_key) values ('aaaaaaaa-0000-0000-0000-000000000001','grant',-5,'bad','z1') $q$), 'grant must be positive');
select pg_temp.assert(pg_temp.fails($q$ insert into public.credit_ledger (user_id,entry_type,credits,reason,idempotency_key) values ('aaaaaaaa-0000-0000-0000-000000000001','grant',5,'dup','starter:aaaaaaaa-0000-0000-0000-000000000001') $q$), 'duplicate idempotency key rejected');

-- 6. every table has RLS enabled and forced
select pg_temp.assert((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity)) = 0,
   'RLS enabled and forced on every public table');

-- 7. account deletion still works and removes that user's ledger rows, but only theirs
insert into auth.users (id, email) values ('99999999-0000-0000-0000-000000000009', 'z@example.test');
select pg_temp.assert((select count(*) from public.credit_ledger where user_id = '99999999-0000-0000-0000-000000000009') = 1, 'Z has a starter grant');
delete from auth.users where id = '99999999-0000-0000-0000-000000000009';
select pg_temp.assert((select count(*) from public.credit_ledger where user_id = '99999999-0000-0000-0000-000000000009') = 0, 'Z ledger removed with the account');
select pg_temp.assert((select count(*) from public.credit_ledger where user_id = 'aaaaaaaa-0000-0000-0000-000000000001') > 0, 'other ledgers untouched');
-- removing a build keeps its ledger rows (build_id becomes null)
delete from public.builds where id = 'eeeeeeee-0000-0000-0000-00000000000e';
select pg_temp.assert((select count(*) from public.credit_ledger where reason in ('build_reserve','build_refunded','build_not_charged') and build_id is null) >= 3, 'ledger survives build removal');

-- 8. rate limit function: counts per user, blocks over the limit, isolated between users, closed to anon
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.assert((select allowed from public.rate_limit_hit('build_start', 2, 3600)), 'hit 1 allowed');
select pg_temp.assert((select allowed from public.rate_limit_hit('build_start', 2, 3600)), 'hit 2 allowed');
select pg_temp.assert(not (select allowed from public.rate_limit_hit('build_start', 2, 3600)), 'hit 3 blocked');
select pg_temp.assert((select retry_after_seconds from public.rate_limit_hit('build_start', 2, 3600)) between 1 and 3600, 'retry_after is sensible');
select pg_temp.assert((select allowed from public.rate_limit_hit('other_bucket', 2, 3600)), 'other bucket is separate');
reset role;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.assert((select allowed from public.rate_limit_hit('build_start', 2, 3600)), 'user B has own counter');
select pg_temp.assert(pg_temp.fails($q$ select * from public.rate_limits $q$), 'rate_limits table still closed');
select pg_temp.assert(pg_temp.fails($q$ select * from public.rate_limit_hit('Bad Bucket!', 2, 3600) $q$), 'bad bucket name rejected');
select pg_temp.assert(pg_temp.fails($q$ select * from public.rate_limit_hit('x', 0, 3600) $q$), 'zero limit rejected');
select pg_temp.assert(pg_temp.fails($q$ select * from public.rate_limit_hit('x', 1, 0) $q$), 'zero window rejected');
select pg_temp.assert(pg_temp.fails($q$ select * from public.rate_limit_hit('x', 1, 999999) $q$), 'huge window rejected');
reset role;
select pg_temp.as_anon();
select pg_temp.assert(pg_temp.fails($q$ select * from public.rate_limit_hit('build_start', 2, 3600) $q$), 'anon cannot use the rate limiter');
reset role;
-- keys never collide across users even with the same bucket name
select pg_temp.assert((select count(distinct key) from public.rate_limits where key like '%:build_start') = 2, 'one counter per user and bucket');

-- 9. build runner: server-only functions, leases, events, settle, stop, stale finder, admin list
create function pg_temp.as_server() returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '', false); execute 'set role service_role'; end $$;

update public.builds set status = 'succeeded' where status = 'queued';  -- tidy builds left over from earlier sections
-- fresh project and enough credits for user A (balance now 7 from earlier tests)
insert into public.projects (id, user_id, name, idea) values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Runner project', 'idea');

select pg_temp.as_server();
create temp table t_ids (n int, id uuid);
grant all on t_ids to public;
insert into t_ids select 1, public.server_start_build('aaaaaaaa-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'create', 'starter', 'go', 2);
select pg_temp.assert((select count(*) from public.builds where id = (select id from t_ids where n = 1) and status = 'queued' and reserved_credits = 2) = 1, 'start_build creates a queued build with reserved credits');
select pg_temp.assert(pg_temp.fails($q$ select public.server_start_build('bbbbbbbb-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000001', 'create', 'starter', 'x', 2) $q$), 'cannot build in someone elses project');
select pg_temp.assert(pg_temp.fails($q$ select public.server_start_build('aaaaaaaa-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'create', 'starter', 'x', 999) $q$), 'insufficient credits rejects and creates nothing');
select pg_temp.assert((select count(*) from public.builds where project_id = '11111111-0000-0000-0000-000000000001') = 1, 'failed start left no build behind');
insert into t_ids select 2, public.server_start_build('aaaaaaaa-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'create', 'starter', 'go2', 1);
select pg_temp.assert(pg_temp.fails($q$ select public.server_start_build('aaaaaaaa-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'create', 'starter', 'go3', 1) $q$), 'at most 2 running builds per user');

-- claim: first wins, second sees nothing, expired lease can be taken over
select pg_temp.assert((select count(*) from public.server_claim_build((select id from t_ids where n = 1), 60)) = 1, 'first claim succeeds');
select pg_temp.assert((select count(*) from public.server_claim_build((select id from t_ids where n = 1), 60)) = 0, 'second claim is refused while the lease is valid');
reset role;
update public.builds set lease_until = now() - interval '1 second' where id = (select id from t_ids where n = 1);
select pg_temp.as_server();
select pg_temp.assert((select count(*) from public.server_claim_build((select id from t_ids where n = 1), 60)) = 1, 'expired lease can be taken over');

-- events: increasing seq, cap, scrubbed size
select public.server_append_event((select id from t_ids where n = 1), 'status', '{"status":"building"}');
select public.server_append_event((select id from t_ids where n = 1), 'check', '{"id":"install"}');
select pg_temp.assert((select array_agg(seq order by seq) from public.build_events where build_id = (select id from t_ids where n = 1)) = array[0,1], 'event seq counts up from 0');
select pg_temp.assert(pg_temp.fails($q$ select public.server_append_event((select id from t_ids where n = 1), 'nonsense', '{}') $q$), 'unknown event type rejected');
do $$ begin for i in 1..450 loop perform public.server_append_event((select id from t_ids where n = 1), 'log', '{"i":1}'); end loop; end $$;
select pg_temp.assert((select count(*) from public.build_events where build_id = (select id from t_ids where n = 1)) = 400, 'events stop at 400 per build');

-- progress updates are limited to the granted columns
update public.builds set status = 'checking', step_index = 2, sandbox_id = 'sbx-1' where id = (select id from t_ids where n = 1);
select pg_temp.assert(pg_temp.fails($q$ update public.builds set charged_credits = 99 $q$), 'server cannot edit money columns directly');
select pg_temp.assert(pg_temp.fails($q$ update public.builds set user_id = user_id $q$), 'server cannot reassign builds');
select pg_temp.assert(pg_temp.fails($q$ select * from public.credit_ledger $q$), 'server has no direct ledger access');
select pg_temp.assert(pg_temp.fails($q$ insert into public.builds (project_id,user_id,kind,prompt) values (gen_random_uuid(),gen_random_uuid(),'create','x') $q$), 'server cannot insert builds directly');

-- settle: success keeps the cost, repeat does nothing
select pg_temp.assert((select public.server_settle_build((select id from t_ids where n = 1), 2, true, 'succeeded', null, 40, '{"x":1}')) = 0, 'success settle refunds nothing when actual = reserved');
select pg_temp.assert((select public.server_settle_build((select id from t_ids where n = 1), 2, true, 'succeeded', null, 40, '{"x":1}')) = 0, 'settle is repeatable');
select pg_temp.assert(pg_temp.fails($q$ select public.server_settle_build((select id from t_ids where n = 2), 1, true, 'failed', 'x', 1, '{}') $q$), 'status and success flag must agree');
select pg_temp.assert((select public.server_settle_build((select id from t_ids where n = 2), 0, false, 'stopped', null, 5, '{}')) = 1, 'stopped build is refunded in full');
select pg_temp.assert((select status from public.builds where id = (select id from t_ids where n = 2)) = 'stopped', 'build row shows the final status');
select pg_temp.assert((select count(*) from public.server_claim_build((select id from t_ids where n = 2), 60)) = 0, 'finished builds cannot be claimed');
reset role;
select pg_temp.assert((select sum(credits) from public.credit_ledger where user_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 5, 'ledger: 7 - 2 charged = 5 (the 1-credit build was refunded)');

-- stale finder
insert into public.builds (id, project_id, user_id, kind, prompt, status, last_progress_at)
values ('22222222-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'create', 'old', 'building', now() - interval '1 hour');
select pg_temp.as_server();
select pg_temp.assert((select count(*) from public.server_find_stale_builds(600, 10)) = 1, 'stale finder returns the idle build');
select pg_temp.assert((select count(*) from public.server_find_stale_builds(7200, 10)) = 0, 'and not recent ones');
reset role;

-- users cannot call server functions, but can stop only their own build
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.assert(pg_temp.fails($q$ select public.server_start_build(auth.uid(), '11111111-0000-0000-0000-000000000001', 'create', 'starter', 'x', 1) $q$), 'users cannot start builds through the server function');
select pg_temp.assert(pg_temp.fails($q$ select public.server_settle_build(gen_random_uuid(), 0, false, 'failed', null, 0, '{}') $q$), 'users cannot settle builds');
select pg_temp.assert(pg_temp.fails($q$ select public.server_claim_build(gen_random_uuid(), 60) $q$), 'users cannot claim builds');
select pg_temp.assert((select public.request_build_stop('22222222-0000-0000-0000-000000000002')), 'user can stop own running build');
select pg_temp.assert((select stop_requested from public.builds where id = '22222222-0000-0000-0000-000000000002'), 'stop flag is set');
select pg_temp.assert(not (select public.request_build_stop((select id from t_ids where n = 1))), 'finished build cannot be stopped');
reset role;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.assert(not (select public.request_build_stop('22222222-0000-0000-0000-000000000002')), 'user B cannot stop user A build');
select pg_temp.assert(pg_temp.fails($q$ update public.builds set stop_requested = true $q$), 'no direct update on builds for users');
reset role;
select pg_temp.as_anon();
select pg_temp.assert(pg_temp.fails($q$ select public.request_build_stop(gen_random_uuid()) $q$), 'anon cannot stop builds');
select pg_temp.assert(pg_temp.fails($q$ select public.server_find_stale_builds(1, 1) $q$), 'anon cannot list builds');
reset role;

-- admin list: own row only, no writes through the API
insert into public.admin_users (user_id) values ('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.assert((select count(*) from public.admin_users) = 1, 'admin sees own admin row');
select pg_temp.assert(pg_temp.fails($q$ insert into public.admin_users (user_id) values (auth.uid()) $q$), 'users cannot make themselves admin');
reset role;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.assert((select count(*) from public.admin_users) = 0, 'non-admin sees no admin rows');
reset role;

-- 10. AI builds, artifacts, versions
create temp table t_ai (n int, id uuid);
grant all on t_ai to public;
insert into public.projects (id, user_id, name, idea) values ('33333333-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002', 'B project', 'idea of B');
select pg_temp.as_server();
select pg_temp.assert(pg_temp.fails($q$ select public.server_start_build('bbbbbbbb-0000-0000-0000-000000000002', '33333333-0000-0000-0000-000000000003', 'edit', 'ai', 'change it', 1) $q$), 'an edit needs an existing version');
select pg_temp.assert(pg_temp.fails($q$ select public.server_start_build('bbbbbbbb-0000-0000-0000-000000000002', '33333333-0000-0000-0000-000000000003', 'create', 'bogus', 'x', 1) $q$), 'unknown mode rejected');
insert into t_ai select 1, public.server_start_build('bbbbbbbb-0000-0000-0000-000000000002', '33333333-0000-0000-0000-000000000003', 'create', 'ai', 'make a shop', 2);
select pg_temp.assert((select mode from public.builds where id = (select id from t_ai where n = 1)) = 'ai', 'build remembers its mode');
-- artifacts are server-only
insert into public.build_artifacts (build_id, user_id, spec, files) values ((select id from t_ai where n = 1), 'bbbbbbbb-0000-0000-0000-000000000002', '{"name":"shop"}', '[{"path":"src/App.tsx","content":"hello"},{"path":"index.html","content":"<div id=\"root\"></div>"}]');
update public.build_artifacts set files = '[{"path":"src/App.tsx","content":"hello 2"}]' where build_id = (select id from t_ai where n = 1);
select pg_temp.assert(pg_temp.fails($q$ update public.build_artifacts set user_id = user_id $q$), 'server cannot change artifact owner');
update public.builds set tokens_in = 100, tokens_out = 50, model_cost_usd = 0.0123, fix_round = 1 where id = (select id from t_ai where n = 1);
select pg_temp.assert((select tokens_in from public.builds where id = (select id from t_ai where n = 1)) = 100, 'server records token usage');
-- versions
select pg_temp.assert((select public.server_create_version((select id from t_ai where n = 1), 'first')) = 1, 'first version is number 1');
select pg_temp.assert((select public.server_create_version((select id from t_ai where n = 1), 'again')) = 1, 'creating a version twice returns the same one');
select pg_temp.assert((select count(*) from public.versions where project_id = '33333333-0000-0000-0000-000000000003') = 1, 'only one version row per build');
select pg_temp.assert((select current_version_id from public.projects where id = '33333333-0000-0000-0000-000000000003') = (select id from public.versions where build_id = (select id from t_ai where n = 1)), 'project points at its newest version');
select pg_temp.assert((select files_manifest -> 0 ->> 'path' from public.versions where build_id = (select id from t_ai where n = 1)) = 'src/App.tsx', 'manifest lists the files');
select pg_temp.assert(pg_temp.fails($q$ select public.server_create_version(gen_random_uuid(), 'x') $q$), 'unknown build rejected');
reset role;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.assert((select count(*) from public.versions) = 1, 'owner can read own version with files');
select pg_temp.assert((select files -> 0 ->> 'content' from public.versions limit 1) = 'hello 2', 'version carries the files');
select pg_temp.assert(pg_temp.fails($q$ select * from public.build_artifacts $q$), 'artifacts are closed to users');
select pg_temp.assert(pg_temp.fails($q$ select public.server_create_version(gen_random_uuid(), 'x') $q$), 'users cannot create versions');
select pg_temp.assert(pg_temp.fails($q$ update public.versions set summary = 'hacked' $q$), 'versions cannot be edited by users');
reset role;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.assert((select count(*) from public.versions) = 0, 'user A cannot see user B versions');
reset role;
-- an edit is now allowed for B because a version exists (credits: B has 10, build above reserved 2)
select pg_temp.as_server();
select pg_temp.assert((select public.server_settle_build((select id from t_ai where n = 1), 2, true, 'succeeded', null, 30, '{}')) = 0, 'AI build settles like any build');
select pg_temp.assert(public.server_start_build('bbbbbbbb-0000-0000-0000-000000000002', '33333333-0000-0000-0000-000000000003', 'edit', 'ai', 'make it blue', 1) is not null, 'edit starts once a version exists');
reset role;

-- 11. preview html travels with the version, readable by its owner only
create temp table t_pv (n int, id uuid);
grant all on t_pv to public;
select pg_temp.as_server();
insert into t_pv select 1, public.server_start_build('bbbbbbbb-0000-0000-0000-000000000002', '33333333-0000-0000-0000-000000000003', 'edit', 'ai', 'preview please', 1);
insert into public.build_artifacts (build_id, user_id, files) values ((select id from t_pv where n = 1), 'bbbbbbbb-0000-0000-0000-000000000002', '[{"path":"src/App.tsx","content":"x"}]');
update public.build_artifacts set preview_html = '<html><div id="root"></div></html>' where build_id = (select id from t_pv where n = 1);
select pg_temp.assert(pg_temp.fails($q$ update public.build_artifacts set preview_html = repeat('x', 1700000) $q$), 'preview size is capped in the database');
select pg_temp.assert((select public.server_create_version((select id from t_pv where n = 1), 'with preview')) = 2, 'second version created');
reset role;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.assert((select preview_html from public.versions where number = 2) like '%id="root"%', 'owner reads the preview of their version');
select pg_temp.assert(pg_temp.fails($q$ update public.versions set preview_html = 'hacked' $q$), 'users cannot write previews');
reset role;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.assert((select count(*) from public.versions where preview_html is not null) = 0, 'other users cannot read previews');
reset role;

-- 12. chat messages: readable by their owner only, written by the server only
select pg_temp.as_server();
insert into public.messages (project_id, user_id, role, content) values ('33333333-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002', 'user', 'what does this app do?');
insert into public.messages (project_id, user_id, role, content, action, tokens_in, tokens_out, model_cost_usd)
  values ('33333333-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002', 'assistant', 'It books visits.', '{"type":"build","brief":"make it blue","kind":"edit","state":"pending"}', 120, 40, 0.0003);
select pg_temp.assert(pg_temp.fails($q$ insert into public.messages (project_id, user_id, role, content) values ('33333333-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002', 'bogus', 'x') $q$), 'role must be user or assistant');
select pg_temp.assert(pg_temp.fails($q$ insert into public.messages (project_id, user_id, role, content) values ('33333333-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002', 'user', '') $q$), 'empty messages rejected');
select pg_temp.assert(pg_temp.fails($q$ insert into public.messages (project_id, user_id, role, content) values ('33333333-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002', 'user', repeat('x', 4001)) $q$), 'oversized messages rejected');
update public.messages set action = jsonb_set(action, '{state}', '"started"') where role = 'assistant';
select pg_temp.assert((select action ->> 'state' from public.messages where role = 'assistant') = 'started', 'server can update the action state');
select pg_temp.assert(pg_temp.fails($q$ update public.messages set content = 'edited' $q$), 'server cannot rewrite message text');
reset role;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.assert((select count(*) from public.messages) = 2, 'owner reads own conversation');
select pg_temp.assert(pg_temp.fails($q$ insert into public.messages (project_id, user_id, role, content) values ('33333333-0000-0000-0000-000000000003', auth.uid(), 'assistant', 'forged') $q$), 'users cannot write messages (no forged assistant answers)');
select pg_temp.assert(pg_temp.fails($q$ update public.messages set action = null $q$), 'users cannot change actions');
select pg_temp.assert(pg_temp.fails($q$ delete from public.messages $q$), 'users cannot delete messages');
reset role;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.assert((select count(*) from public.messages) = 0, 'other users cannot read the conversation');
reset role;
select pg_temp.as_anon();
select pg_temp.assert(pg_temp.fails($q$ select * from public.messages $q$), 'anonymous visitors cannot read messages');
reset role;

-- 13. connecting the person's own Supabase project: server writes, owner reads, others cannot, secret keys refused
select pg_temp.as_server();
update public.projects set supabase_url = 'https://abcdefghijklmnop.supabase.co', supabase_anon_key = repeat('k', 40) where id = '33333333-0000-0000-0000-000000000003';
select pg_temp.assert(pg_temp.fails($q$ update public.projects set supabase_url = null where id = '33333333-0000-0000-0000-000000000003' $q$), 'address and key are stored together or not at all');
select pg_temp.assert(pg_temp.fails($q$ update public.projects set supabase_url = 'http://abcdefghijklmnop.supabase.co', supabase_anon_key = repeat('k', 40) where id = '33333333-0000-0000-0000-000000000003' $q$), 'only https supabase.co addresses');
select pg_temp.assert(pg_temp.fails($q$ update public.projects set supabase_anon_key = 'sb_secret_' || repeat('k', 30) where id = '33333333-0000-0000-0000-000000000003' $q$), 'a secret key is refused by the database too');
reset role;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.assert((select supabase_url from public.projects where id = '33333333-0000-0000-0000-000000000003') = 'https://abcdefghijklmnop.supabase.co', 'owner reads own connection');
select pg_temp.assert(pg_temp.fails($q$ update public.projects set supabase_url = 'https://zzzzzzzzzzzzzzzz.supabase.co', supabase_anon_key = repeat('k', 40) $q$), 'users cannot write the connection themselves');
reset role;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.assert((select count(*) from public.projects where supabase_url is not null) = 0, 'other users cannot read the connection');
reset role;

-- 14. build-time variables: server writes, owner reads, others cannot, must be an object
select pg_temp.as_server();
update public.projects set env_vars = '{"VITE_APP_NAME":"Shop"}' where id = '33333333-0000-0000-0000-000000000003';
select pg_temp.assert(pg_temp.fails($q$ update public.projects set env_vars = '[1,2]' where id = '33333333-0000-0000-0000-000000000003' $q$), 'env_vars must be a JSON object');
select pg_temp.assert(pg_temp.fails($q$ update public.projects set env_vars = jsonb_build_object('VITE_BIG', repeat('x', 13000)) where id = '33333333-0000-0000-0000-000000000003' $q$), 'env_vars size is capped');
reset role;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.assert((select env_vars ->> 'VITE_APP_NAME' from public.projects where id = '33333333-0000-0000-0000-000000000003') = 'Shop', 'owner reads own variables');
select pg_temp.assert(pg_temp.fails($q$ update public.projects set env_vars = '{}' $q$), 'users cannot write variables themselves');
reset role;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.assert((select count(*) from public.projects where env_vars <> '{}'::jsonb) = 0, 'other users cannot read the variables');
reset role;

-- 15. publishing: server writes, owner reads, slugs are unique and well formed, one site per project
insert into public.projects (id, user_id, name, idea) values ('33333333-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'A site project', 'idea');
select pg_temp.as_server();
insert into public.sites (project_id, user_id, slug, version_id)
  select '33333333-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002', 'arac-kiralama', id from public.versions where project_id = '33333333-0000-0000-0000-000000000003' limit 1;
select pg_temp.assert((select count(*) from public.sites) = 1, 'server can publish');
select pg_temp.assert(pg_temp.fails($q$ insert into public.sites (project_id, user_id, slug, version_id) select '33333333-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002', 'second-site', id from public.versions limit 1 $q$), 'one site per project');
select pg_temp.assert(pg_temp.fails($q$ update public.sites set slug = 'AB' $q$), 'bad slug refused (too short, capitals)');
select pg_temp.assert(pg_temp.fails($q$ update public.sites set slug = 'a--b' $q$), 'double dash refused');
select pg_temp.assert(pg_temp.fails($q$ update public.sites set slug = '-abc' $q$), 'leading dash refused');
select pg_temp.assert(pg_temp.fails($q$ update public.sites set slug = 'admin' $q$), 'reserved name refused');
select pg_temp.assert(pg_temp.fails($q$ update public.sites set slug = 'a/b' $q$), 'slash refused');
select pg_temp.assert(pg_temp.fails($q$ update public.sites set user_id = 'aaaaaaaa-0000-0000-0000-000000000001' $q$), 'owner cannot be changed');
reset role;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.assert((select slug from public.sites) = 'arac-kiralama', 'owner reads own site');
select pg_temp.assert(pg_temp.fails($q$ update public.sites set slug = 'mine-now' $q$), 'users cannot change a site themselves');
select pg_temp.assert(pg_temp.fails($q$ delete from public.sites $q$), 'users cannot delete a site themselves');
select pg_temp.assert(pg_temp.fails($q$ insert into public.sites (project_id, user_id, slug, version_id) select '33333333-0000-0000-0000-000000000003', auth.uid(), 'self-made', id from public.versions limit 1 $q$), 'users cannot publish by writing the table');
reset role;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.assert((select count(*) from public.sites) = 0, 'other users cannot see the site');
reset role;
select pg_temp.as_anon();
select pg_temp.assert(pg_temp.fails($q$ select * from public.sites $q$), 'anonymous visitors cannot read the table (the server serves the public page)');
reset role;
select pg_temp.as_server();
select pg_temp.assert(pg_temp.fails($q$ insert into public.sites (project_id, user_id, slug, version_id) select '33333333-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'arac-kiralama', id from public.versions limit 1 $q$), 'a slug can belong to one site only');
reset role;

\echo 'DB TESTS PASSED'
