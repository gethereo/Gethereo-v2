#!/usr/bin/env bash
# Takes phone-sized screenshots of the built app against a fake Supabase seeded with a finished build.
# Usage: npm run build && bash scripts/screenshots.sh <output-dir>
set -eu
cd "$(git rev-parse --show-toplevel)"
OUT="${1:?output dir}"; mkdir -p "$OUT"
pkill -f "tests/e2e/fake-supabase" 2>/dev/null || true
pkill -f "vite preview --port 4173" 2>/dev/null || true
# placeholder values only: they switch the interface on, the fake servers never use them
printf 'SUPABASE_URL=http://localhost:54399\nSUPABASE_ANON_KEY=local-test-key\nSUPABASE_SECRET_KEY=local-placeholder\nDAYTONA_API_KEY=local-placeholder\nOPENROUTER_API_KEY=local-placeholder\n' > dist/server/.dev.vars
FAKE_SEED=1 node tests/e2e/fake-supabase.cjs >/dev/null 2>&1 &
npx vite preview --port 4173 >/dev/null 2>&1 &
trap 'pkill -f "tests/e2e/fake-supabase" 2>/dev/null; pkill -f "vite preview --port 4173" 2>/dev/null; rm -f dist/server/.dev.vars' EXIT
for i in $(seq 1 40); do curl -s localhost:4173/api/health | grep -q '"db":"ok"' && break; sleep 0.5; done
NODE_PATH=$(npm root -g) node tests/e2e/shots.cjs "$OUT"
