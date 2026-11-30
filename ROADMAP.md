# ROADMAP.md — Gethereo v2

Rule: one block at a time. After each block the owner gets the four-line report (Çalışan / Bozuk / Test linki / Sıradaki blok) and must say OK before the next block starts.

## Block 0 — Rules and plan (no app code)
- [x] CLAUDE.md
- [x] ARCHITECTURE.md
- [x] ROADMAP.md
- [x] Committed and pushed
- [ ] Owner OK

## Block 1 — Foundation and a live beta page
- [x] TanStack Start + TypeScript strict + Tailwind + shadcn scaffold
- [x] i18n from day one (en default, tr from browser language), no hard-coded strings
- [x] `.env.example`, `.gitignore` (blocks `.env`), `scripts/secret-scan.sh` wired to commit check
- [x] Typecheck and unit tests passing (no linter yet; added in a later block)
- [ ] Cloudflare Worker `gethereo-v2` deployed to **beta.gethereo.com** (v1 DNS and `gethereo-sites` untouched)
- [x] Landing page with idea box (not connected yet), works on a phone
- [ ] Owner can open the test link

## Block 2 — Accounts, database, credits ledger
- [ ] Supabase project connected (owner enters keys step by step)
- [ ] Migrations: profiles, projects, versions, builds, build_events, credit_ledger, rate_limits — **RLS on all**
- [ ] RLS tests (user A cannot see user B)
- [ ] Sign up / log in / log out
- [ ] Projects home (list, create, archive)
- [ ] Atomic reserve / charge / refund SQL functions + idempotency + tests
- [ ] Free starter credit grant (ledger entry, no payments)
- [ ] Credit balance and ledger view in the UI

## Block 3 — Sandbox build pipeline (no AI yet)
- [ ] `limits.ts` with all hard caps
- [ ] Rate limiter (per user + per IP), fails closed, tested
- [ ] E2B sandbox wrapper: create, write files, run with timeout, always killed
- [ ] Base scaffold (Vite + React + TS + Tailwind + Supabase) builds in sandbox
- [ ] Checks: install, tsc, lint, vite build, smoke test
- [ ] Durable job + `builds` / `build_events` + live timeline in UI
- [ ] Stop button + watchdog for stuck sandboxes, with auto refund
- [ ] Live preview of the scaffold (auth-gated, short TTL)

## Block 4 — AI generation
- [ ] `models.ts` single config + OpenRouter client (server only, usage captured)
- [ ] Planner: idea → spec + file plan (schema-validated)
- [ ] Coder: spec → multi-file project within size caps
- [ ] Cost estimate shown **before** the user confirms; reserve credits
- [ ] Chat UI: idea in, timeline and preview out
- [ ] Per-build cost ledger (tokens, model cost, sandbox seconds, credits)
- [ ] Full refund on failure / stop / timeout

## Block 5 — Auto-fix loop and versions
- [ ] Fixer: failure logs → patch, max 3 rounds
- [ ] Failure after round 3 → clear message + refund
- [ ] Versions saved to Storage, version list, open any version
- [ ] Code view (file tree + file viewer)
- [ ] Edit flow: change request on an existing project (estimated cost shown first)
- [ ] End-to-end tests: success, forced failure, fix success, stop, timeout

## Block 6 — Export to GitHub and hardening
- [ ] GitHub OAuth (minimal scope) and export of a version to a repo
- [ ] Download as zip
- [ ] Security pass: secret scan of repo and history, RLS re-check, prompt-injection and sandbox-escape review
- [ ] Abuse tests on rate limits and caps
- [ ] Error pages, empty states, mobile polish, EN/TR copy review (no "unlimited", no competitor claims)
- [ ] Production-like load check on sandbox concurrency limits

## Block 7 — Payments (test mode) and launch prep
- [ ] Stripe **test mode** credit packs and webhook (idempotent, signature verified)
- [ ] Purchases write to the credit ledger
- [ ] Pricing page with honest cost examples
- [ ] Terms / privacy pages (EN/TR)
- [ ] Final checklist and owner decision on going public (live Stripe keys only after explicit owner approval)
