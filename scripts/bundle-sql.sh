#!/usr/bin/env bash
# Builds the single file the owner pastes into the Supabase SQL editor.
# Usage: bash scripts/bundle-sql.sh        (writes supabase/bundles/block-2.sql)
#        bash scripts/bundle-sql.sh --check (fails if the bundle is out of date)
set -eu
cd "$(git rev-parse --show-toplevel)"
out=supabase/bundles/block-2.sql
tmp=$(mktemp)
{
  echo "-- Gethereo v2, Block 2 schema (generated from supabase/migrations, do not edit by hand)."
  echo "-- Paste the whole file into Supabase > SQL Editor and press Run. Run it once."
  for f in supabase/migrations/000[12]_*.sql; do
    echo; echo "-- ===== $f ====="; cat "$f"
  done
} > "$tmp"
if [ "${1:-}" = "--check" ]; then
  diff -q "$tmp" "$out" >/dev/null || { echo "bundle out of date: run bash scripts/bundle-sql.sh"; rm "$tmp"; exit 1; }
  rm "$tmp"; echo "bundle ok"
else
  mv "$tmp" "$out"; echo "wrote $out"
fi
