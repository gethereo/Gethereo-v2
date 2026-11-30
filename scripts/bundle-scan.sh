#!/usr/bin/env bash
# After a build: the code sent to browsers must never contain server key names or key-looking text.
set -u
cd "$(git rev-parse --show-toplevel)"
[ -d dist/client ] || { echo "bundle-scan: no dist/client (run npm run build first)"; exit 1; }
bad=0
if grep -r -l -E 'SUPABASE_SECRET_KEY|DAYTONA_API_KEY|OPENROUTER_API_KEY|service_role|sb_secret_|cloudflare:workers' dist/client >/dev/null 2>&1; then
  echo "FAIL: a server-only name appears in the browser bundle:"; grep -r -l -E 'SUPABASE_SECRET_KEY|DAYTONA_API_KEY|OPENROUTER_API_KEY|service_role|sb_secret_|cloudflare:workers' dist/client; bad=1
fi
if grep -r -l -E 'sk-or-v1-[A-Za-z0-9]{10,}|dtn_[A-Za-z0-9]{16,}|sb_secret_[A-Za-z0-9_-]{10,}' dist/client >/dev/null 2>&1; then
  echo "FAIL: key-looking text in the browser bundle"; bad=1
fi
[ $bad -eq 0 ] && echo "bundle-scan: ok"
exit $bad
