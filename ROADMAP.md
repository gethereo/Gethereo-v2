# ROADMAP.md — Gethereo v2

## Open owner items (kept current)
- E2B connection: not connected. Needs the owner's E2B account and API key (paid). Decided before Block 4 starts.
- Server-side database access for builds and ledger: owner choice pending (docs/BLOCK-3-OWNER-STEPS.md).
- Apply `supabase/bundles/block-3.sql` in the Supabase SQL editor.
- Before any public launch: Supabase email confirmation back ON with a proper sender (Block 6).

Rule: one block at a time. After each block the owner gets the four-line report (Çalışan / Bozuk / Test linki / Sıradaki blok) and must say OK before the next block starts.

## Block 0 — Rules and plan (no app code)
- [x] CLAUDE.md
- [x] ARCHITECTURE.md
- [x] ROADMAP.md
- [x] Committed and pushed
- [x] Owner OK

## Block 1 — Foundation and a live beta page
- [x] TanStack Start + TypeScript strict + Tailwind + shadcn scaffold
- [x] i18n from day one (en default, tr from browser language), no hard-coded strings
- [x] `.env.example`, `.gitignore` (blocks `.env`), `scripts/secret-scan.sh` wired to commit check
- [x] Typecheck and unit tests passing (no linter yet; added in a later block)
- [x] Cloudflare Worker `gethereo-v2` deployed to **beta.gethereo.com** (v1 DNS and `gethereo-sites` untouched)
- [x] Landing page with idea box (not connected yet), works on a phone
- [x] Owner can open the test link

## Block 2 — Accounts, database, credits ledger
- [ ] Supabase project connected on beta (owner enters the two secrets and applies the schema, see `docs/BLOCK-2-OWNER-STEPS.md`)
- [x] Migrations: profiles, projects, versions, builds, build_events, credit_ledger, rate_limits — **RLS on all**
- [x] RLS tests (user A cannot see user B)
- [x] Sign up / log in / log out
- [x] Projects home (list, create, archive)
- [x] Atomic reserve / charge / refund SQL functions + idempotency + tests
- [x] Free starter credit grant (ledger entry, no payments)
- [x] Credit balance and ledger view in the UI
- [x] Supabase keep-alive (free plan pauses after 7 days idle): Cloudflare Cron Trigger on `gethereo-v2` every 3 days reads 1 row from `app_heartbeat`
- [x] Keep-alive logs success and failure clearly (failure visible in Worker logs, no secrets logged)
- [ ] `SUPABASE_URL` and `SUPABASE_ANON_KEY` stored only as Cloudflare Secrets (owner step, not yet confirmed)
- [ ] Verified on beta: `/api/health` says db ok, sign-up and login work (owner step)
- [x] `docs/SUPABASE-KEEPALIVE.md` explains the measure and how to remove it on the Pro plan

## Block 3 — Sandbox build pipeline (no AI yet)
- [x] `limits.ts` with all hard caps (+ `pricing.ts`), covered by tests
- [x] Rate limiter: per-user fixed window in the database, fails closed, tested (database tests + unit tests)
- [x] Sandbox interface (one door for all model-written code) with a provider switch; the default provider is "unavailable" and refuses clearly, so nothing pretends to build
- [x] Base scaffold (Vite + React + TS + Tailwind + Supabase) really installs, type-checks, lints, builds and serves (`npm run test:scaffold`)
- [x] Checks: install, tsc, lint, vite build, smoke test (in order, each with its own time cap, logs scrubbed and size-capped)
- [x] Build pipeline logic: file caps, wall-clock budget, stop, sandbox always killed, settled exactly once, full refund on anything but success (unit tests)
- [ ] Apply `supabase/bundles/block-3.sql` in Supabase (owner step; adds the rate-limit function)
- [ ] Server-side database access for builds, events and ledger (owner decision needed, see `docs/BLOCK-3-OWNER-STEPS.md`)
- [ ] Durable job + `builds` / `build_events` store + live timeline in UI (waits for the line above)
- [ ] Stop button + watchdog for stuck builds with auto refund (stop logic exists; button and watchdog wait for database access)
- [ ] Live preview of the scaffold (auth-gated, short TTL) (needs the real sandbox)
- [ ] **E2B connection (owner-paid step): must be decided BEFORE Block 4 starts**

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
- [ ] Turn email confirmation back ON in Supabase with a custom email sender before any public launch
- [ ] Error pages, empty states, mobile polish, EN/TR copy review (no "unlimited", no competitor claims)
- [ ] Production-like load check on sandbox concurrency limits

## Block 7 — Payments (test mode) and launch prep
- [ ] Stripe **test mode** credit packs and webhook (idempotent, signature verified)
- [ ] Purchases write to the credit ledger
- [ ] Pricing page with honest cost examples
- [ ] Terms / privacy pages (EN/TR)
- [ ] Final checklist and owner decision on going public (live Stripe keys only after explicit owner approval)

## Block 8 — Premium interface polish
Standard: `docs/DESIGN.md`. Every item below is checked at 360 / 768 / 1280 px, light and dark, EN and TR.
- [ ] Design tokens, Inter + JetBrains Mono (self-hosted), spacing, radius, shadow and motion tokens in `src/styles.css`
- [ ] Core components restyled: button, card, input, badge, sheet/dialog, toast, tabs, bottom tab bar
- [ ] Landing page (hero, proof section, honest cost explanation)
- [ ] Login / sign-up screens
- [ ] Projects home (list, cards, search, new project)
- [ ] Chat / idea-to-build screen with pre-action cost bar
- [ ] Live preview screen (full-bleed, bottom sheet on phones)
- [ ] Versions list and version detail
- [ ] Build Receipt card (live while building, stored with each version)
- [ ] Cost indicator, live cost meter and balance chip
- [ ] Empty, error, loading and offline states on every screen
- [ ] Motion polish with `prefers-reduced-motion` support
- [ ] EN/TR copy review for every screen (strings fit, no "unlimited", no competitor claims)
- [ ] Accessibility pass (contrast, keyboard, focus, screen reader, 200 % zoom)
- [ ] Owner review on a real phone
