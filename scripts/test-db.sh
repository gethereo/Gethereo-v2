#!/usr/bin/env bash
# Runs the migrations on a throw-away local Postgres and checks RLS + credit rules.
# Needs the PostgreSQL server binaries; skips loudly if they are not installed.
set -eu
cd "$(git rev-parse --show-toplevel)"
BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)
if [ -z "${BIN:-}" ] || [ ! -x "$BIN/initdb" ]; then echo "test-db: SKIPPED (no PostgreSQL server binaries)"; exit 0; fi
bash scripts/bundle-sql.sh --check
D=$(mktemp -d); PORT=54329
trap '"$BIN/pg_ctl" -D "$D/data" -m immediate stop >/dev/null 2>&1 || true; chown -R root "$D" 2>/dev/null; rm -rf "$D"' EXIT
RUN=""; if [ "$(id -u)" = 0 ]; then id pgtest >/dev/null 2>&1 || useradd -m pgtest; chown pgtest "$D"; RUN="runuser -u pgtest --"; fi
$RUN "$BIN/initdb" -D "$D/data" -A trust -U postgres >/dev/null
$RUN "$BIN/pg_ctl" -D "$D/data" -o "-p $PORT -k $D -c listen_addresses=''" -w -l "$D/log" start >/dev/null
P="psql -h $D -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -q"
cat supabase/tests/00_supabase_stub.sql | $RUN $P
cat supabase/bundles/block-2.sql | $RUN $P >/dev/null
cat supabase/bundles/block-3.sql | $RUN $P >/dev/null
cat supabase/bundles/block-3b.sql | $RUN $P >/dev/null
cat supabase/bundles/block-4.sql | $RUN $P >/dev/null
cat supabase/bundles/block-5.sql | $RUN $P >/dev/null
cat supabase/bundles/block-6.sql | $RUN $P >/dev/null
cat supabase/bundles/block-7.sql | $RUN $P >/dev/null
cat supabase/bundles/block-8.sql | $RUN $P >/dev/null
cat supabase/bundles/block-9.sql | $RUN $P >/dev/null
out=$(cat supabase/tests/10_rls_and_credits.sql | $RUN $P 2>&1) || { echo "$out" | grep -E 'ERROR|FAILED|LINE' ; echo "test-db: FAILED"; exit 1; }
echo "$out" | grep -q 'DB TESTS PASSED' && echo "test-db: PASSED" || { echo "test-db: FAILED (no pass marker)"; exit 1; }
