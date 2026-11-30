-- Gethereo v2, block-5 schema (generated from supabase/migrations, do not edit by hand).
-- Paste the whole file into Supabase > SQL Editor and press Run. Run it once.

-- ===== supabase/migrations/0006_preview.sql =====
-- Block 4B, migration 6: the preview. After a successful build the server captures the real production build
-- as ONE html file and stores it with the version, so the app can show it in a sandboxed frame without keeping
-- any sandbox running. Users can read their own versions (including this column); only the server writes it.

alter table public.build_artifacts
  add column preview_html text check (preview_html is null or length(preview_html) < 1600000);
alter table public.versions
  add column preview_html text check (preview_html is null or length(preview_html) < 1600000);

grant update (preview_html) on public.build_artifacts to service_role;

create or replace function public.server_create_version(p_build uuid, p_summary text)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  b public.builds%rowtype;
  art jsonb;
  prev text;
  vid uuid;
  num int;
begin
  select * into b from public.builds where id = p_build for update;
  if not found then raise exception 'build_not_found'; end if;
  select number into num from public.versions where build_id = p_build;
  if found then return num; end if;
  select files, preview_html into art, prev from public.build_artifacts where build_id = p_build;
  if art is null or jsonb_typeof(art) <> 'array' then raise exception 'no_files'; end if;
  perform pg_advisory_xact_lock(hashtextextended(b.project_id::text, 3));
  select coalesce(max(number), 0) + 1 into num from public.versions where project_id = b.project_id;
  vid := gen_random_uuid();
  insert into public.versions (id, project_id, user_id, number, build_id, summary, files, files_manifest, preview_html)
  values (vid, b.project_id, b.user_id, num, p_build, left(p_summary, 500), art,
          (select jsonb_agg(jsonb_build_object('path', f ->> 'path', 'size', length(f ->> 'content')) order by f ->> 'path')
             from jsonb_array_elements(art) f),
          prev);
  update public.projects set current_version_id = vid where id = b.project_id;
  update public.builds set result_version_id = vid where id = p_build;
  return num;
end $$;
