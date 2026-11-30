#!/usr/bin/env bash
# End-to-end check of the real app (built, served locally) against a fake Supabase, in a phone-sized browser.
# Needs Playwright (preinstalled globally). Usage: npm run build && npm run test:e2e
set -eu
cd "$(git rev-parse --show-toplevel)"
[ -d dist/server ] || { echo "run npm run build first"; exit 1; }
pkill -f "tests/e2e/fake-supabase" 2>/dev/null || true
pkill -f "vite preview --port 4173" 2>/dev/null || true
printf 'SUPABASE_URL=http://localhost:54399\nSUPABASE_ANON_KEY=local-test-key\n' > dist/server/.dev.vars
node tests/e2e/fake-supabase.cjs >/dev/null 2>&1 &
npx vite preview --port 4173 >/dev/null 2>&1 &
trap 'pkill -f "tests/e2e/fake-supabase" 2>/dev/null; pkill -f "vite preview --port 4173" 2>/dev/null; rm -f dist/server/.dev.vars' EXIT
for i in $(seq 1 40); do curl -s localhost:4173/api/health | grep -q '"db":"ok"' && break; sleep 0.5; done
out=$(NODE_PATH=$(npm root -g) node tests/e2e/flow.cjs 2>&1) || true
# second pass: a seeded fake (a finished build with a preview) to check the preview and its isolation
pkill -f "tests/e2e/fake-supabase" 2>/dev/null || true; sleep 0.5
FAKE_SEED=1 node tests/e2e/fake-supabase.cjs >/dev/null 2>&1 &
sleep 1
out="$out
$(NODE_PATH=$(npm root -g) node tests/e2e/preview.cjs 2>&1 || true)"
# third pass: automatic accessibility audit with the interface switched on (placeholders only, never used)
pkill -f "vite preview --port 4173" 2>/dev/null || true; sleep 0.5
printf 'SUPABASE_URL=http://localhost:54399\nSUPABASE_ANON_KEY=local-test-key\nSUPABASE_SECRET_KEY=local-placeholder\nDAYTONA_API_KEY=local-placeholder\nOPENROUTER_API_KEY=local-placeholder\n' > dist/server/.dev.vars
npx vite preview --port 4173 >/dev/null 2>&1 &
for i in $(seq 1 40); do curl -s localhost:4173/api/health | grep -q '"db":"ok"' && break; sleep 0.5; done
out="$out
$(NODE_PATH=$(npm root -g) node tests/e2e/a11y.cjs 2>&1 | grep -E "^(PASS|FAIL|CRASH)" || true)"
# fourth pass: chat mode with a fake model and fake build functions
pkill -f "tests/e2e/fake-supabase" 2>/dev/null || true; pkill -f "vite preview --port 4173" 2>/dev/null || true; sleep 0.5
printf 'SUPABASE_URL=http://localhost:54399\nSUPABASE_ANON_KEY=local-test-key\nSUPABASE_SECRET_KEY=local-placeholder\nDAYTONA_API_KEY=local-placeholder\nOPENROUTER_API_KEY=local-placeholder\nOPENROUTER_URL=http://localhost:54398/v1/chat/completions\n' > dist/server/.dev.vars
node tests/e2e/fake-supabase.cjs >/dev/null 2>&1 &
npx vite preview --port 4173 >/dev/null 2>&1 &
for i in $(seq 1 40); do curl -s localhost:4173/api/health | grep -q '"db":"ok"' && break; sleep 0.5; done
out="$out
$(NODE_PATH=$(npm root -g) node tests/e2e/chat.cjs 2>&1 | grep -E "^(PASS|FAIL|CRASH)" || true)"
# fifth pass: connect your own Supabase project and push to GitHub (fake GitHub, seeded fake Supabase)
pkill -f "tests/e2e/fake-supabase" 2>/dev/null || true; pkill -f "vite preview --port 4173" 2>/dev/null || true; sleep 0.5
printf 'SUPABASE_URL=http://localhost:54399\nSUPABASE_ANON_KEY=local-test-key\nSUPABASE_SECRET_KEY=local-placeholder\nGITHUB_API_URL=http://localhost:54397\n' > dist/server/.dev.vars
FAKE_SEED=1 node tests/e2e/fake-supabase.cjs >/dev/null 2>&1 &
npx vite preview --port 4173 >/dev/null 2>&1 &
for i in $(seq 1 40); do curl -s localhost:4173/api/health | grep -q '"db":"ok"' && break; sleep 0.5; done
out="$out
$(NODE_PATH=$(npm root -g) node tests/e2e/connect.cjs 2>&1 | grep -E "^(PASS|FAIL|CRASH)" || true)"
echo "$out" | grep -E "^(PASS|FAIL|CRASH)"
echo "$out" | grep -q -E "^(FAIL|CRASH)" && { echo "test-e2e: FAILED"; exit 1; }
echo "$out" | grep -c "^PASS" | xargs -I{} echo "test-e2e: PASSED ({} steps)"
