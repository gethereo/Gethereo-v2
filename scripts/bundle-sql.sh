#!/usr/bin/env bash
# Builds the single files the owner pastes into the Supabase SQL editor (one file per block).
# Usage: bash scripts/bundle-sql.sh          (writes all bundles)
#        bash scripts/bundle-sql.sh --check  (fails if any bundle is out of date)
set -eu
cd "$(git rev-parse --show-toplevel)"
mode="${1:-write}"
# bundle name -> migration files (in order)
declare -A BUNDLES=(
  [block-2]="supabase/migrations/0001_core_tables.sql supabase/migrations/0002_signup_and_credits.sql"
  [block-3]="supabase/migrations/0003_rate_limit.sql"
  [block-3b]="supabase/migrations/0004_build_runner.sql"
  [block-4]="supabase/migrations/0005_ai_builds_versions.sql"
  [block-5]="supabase/migrations/0006_preview.sql"
  [block-6]="supabase/migrations/0007_chat_messages.sql"
  [block-7]="supabase/migrations/0008_supabase_connection.sql"
  [block-8]="supabase/migrations/0009_project_env_vars.sql"
  [block-9]="supabase/migrations/0010_sites.sql"
  [block-10]="supabase/migrations/0011_restore_version.sql"
)
status=0
for name in block-2 block-3 block-3b block-4 block-5 block-6 block-7 block-8 block-9 block-10; do
  out="supabase/bundles/$name.sql"
  tmp=$(mktemp)
  {
    echo "-- Gethereo v2, $name schema (generated from supabase/migrations, do not edit by hand)."
    echo "-- Paste the whole file into Supabase > SQL Editor and press Run. Run it once."
    for f in ${BUNDLES[$name]}; do echo; echo "-- ===== $f ====="; cat "$f"; done
  } > "$tmp"
  if [ "$mode" = "--check" ]; then
    diff -q "$tmp" "$out" >/dev/null 2>&1 || { echo "bundle $name out of date: run bash scripts/bundle-sql.sh"; status=1; }
    rm "$tmp"
  else
    mv "$tmp" "$out"; echo "wrote $out"
  fi
done
[ "$mode" = "--check" ] && [ $status -eq 0 ] && echo "bundles ok"
exit $status
