#!/usr/bin/env bash
# Fails if a tracked or staged file looks like it contains a secret.
set -u
cd "$(git rev-parse --show-toplevel)"
files=$( { git ls-files; git diff --cached --name-only; } | sort -u | grep -v -e '^package-lock.json$' -e '^scripts/secret-scan.sh$' || true)
bad=0
if echo "$files" | grep -E '(^|/)\.env($|\.)' | grep -v '\.env\.example$' | grep -q .; then
  echo "FAIL: an .env file is tracked"; bad=1
fi
pattern='(sk-or-v1-[A-Za-z0-9]{10,}|sk-[A-Za-z0-9]{32,}|e2b_[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}|gh[pousr]_[A-Za-z0-9]{30,}|sk_(live|test)_[A-Za-z0-9]{10,}|whsec_[A-Za-z0-9]{10,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----)'
for f in $files; do
  [ -f "$f" ] || continue
  if grep -I -n -E "$pattern" "$f" >/dev/null 2>&1; then
    echo "FAIL: possible secret in $f"; bad=1
  fi
done
[ $bad -eq 0 ] && echo "secret-scan: ok"
exit $bad
