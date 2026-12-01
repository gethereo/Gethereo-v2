-- Gethereo v2, block-10 schema (generated from supabase/migrations, do not edit by hand).
-- Paste the whole file into Supabase > SQL Editor and press Run. Run it once.

-- ===== supabase/migrations/0011_restore_version.sql =====
-- Block 10, migration 11: instant rollback. Restoring an older version copies its files and its captured preview
-- into a NEW version (so history is never rewritten) and makes it the current one. No model call, no credits.
-- Written by the server only (service_role), after it has checked who the caller is.

create function public.server_restore_version(p_version uuid, p_user uuid)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v public.versions%rowtype;
  vid uuid;
  num int;
begin
  select * into v from public.versions where id = p_version and user_id = p_user;
  if not found then raise exception 'version_not_found'; end if;
  if v.files is null then raise exception 'no_files'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v.project_id::text, 3));
  select coalesce(max(number), 0) + 1 into num from public.versions where project_id = v.project_id;
  vid := gen_random_uuid();
  insert into public.versions (id, project_id, user_id, number, build_id, summary, files, files_manifest, preview_html)
  values (vid, v.project_id, v.user_id, num, null, left('Restored from v' || v.number, 500), v.files, v.files_manifest, v.preview_html);
  update public.projects set current_version_id = vid where id = v.project_id;
  return num;
end $$;
revoke all on function public.server_restore_version(uuid, uuid) from public, anon, authenticated;
grant execute on function public.server_restore_version(uuid, uuid) to service_role;
