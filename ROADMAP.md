# ROADMAP.md — Gethereo v2

## Open owner items (kept current)
- Sandbox provider: **Daytona first** (replaces E2B; free credits, no payment). Needs the owner's Daytona sign-up and an API key stored as the Cloudflare Secret `DAYTONA_API_KEY` (steps in `docs/BLOCK-3-OWNER-STEPS.md`). Not connected yet. Must be settled before Block 4 starts.
- `SUPABASE_SECRET_KEY` is stored (owner confirmed). The database-backed build store can now be written.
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
- [ ] **Daytona connection (free credits, no payment): owner signs up and stores `DAYTONA_API_KEY`. Must be done BEFORE Block 4 starts**
- [ ] Daytona provider behind the sandbox interface (REST first, SDK only if it proves to run on the Worker), with `ttlMinutes` as a hard server-side lifetime, auto-stop, cpu/memory/disk from `limits.ts`, and cleanup in `finally`
- [ ] Measure real cost per build while free credits last (see the cost note below)

### Daytona cost note (to be filled with measurements)
Verified on the official pricing and billing pages (2026-11-30): $200 free compute for new accounts, no credit card for the free trial, billed per second on reserved resources: vCPU $0.0504/h, memory $0.0162/GiB/h, storage $0.000108/GiB/h (first 5 GiB free). Our planned sandbox (2 vCPU, 2 GiB) is about $0.133/h, which is about $0.0022 per minute, so a 3-minute build is about $0.007 by that formula (estimate, not a measurement). Tier 1 (email verified) pool: 10 vCPU / 10 GiB RAM / 30 GiB disk in total, so about 5 sandboxes of our size at once. The npm registry is reachable on every tier. Free credits have an expiry date: the owner checks it in the Daytona Wallet ("See breakdown and expiration") and writes it here.
- Measure: after the first real builds, compare our per-build sandbox seconds with the Daytona Spending page, then record here: credit balance at start, credit used per build (average), builds left, expiry date.
- Stop rule: when less than $20 of free credit remains, pause and ask the owner (no automatic card charge is set up, and none will be added without approval).

## Block 4 — AI generation
- [ ] Sandbox runs on Daytona through the sandbox interface (needs the Daytona connection above; no AI code runs anywhere else)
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
