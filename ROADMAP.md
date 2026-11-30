# ROADMAP.md — Gethereo v2

## Open owner items (kept current)
- Sandbox provider: **Daytona first** (replaces E2B). Connected on the server; real behaviour is proven only after the owner runs the sandbox check and a starter build (Block 3 proof items).
- `SUPABASE_SECRET_KEY` and `DAYTONA_API_KEY` are stored (owner confirmed). Daytona: $100 free credit, expires 2027-11-30, no card, no auto top-up; the API key expires 2027-02-28 (renew before then).
- Apply `supabase/bundles/block-3.sql` and then `block-3b.sql` in the Supabase SQL editor, add yourself as admin, run the sandbox check (docs/BLOCK-3-OWNER-STEPS.md).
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
- [x] Rate limiter: per-user fixed window in the database, fails closed, tested (needs `block-3.sql` applied)
- [x] Sandbox interface (one door for all model-written code); default provider is "unavailable" and refuses clearly
- [x] Base scaffold (Vite + React + TS + Tailwind + Supabase) really installs, type-checks, lints, builds and serves (`npm run test:scaffold`)
- [x] Checks: install, tsc, lint, vite build, smoke test (each time-capped, logs scrubbed and size-capped)
- [x] Daytona provider behind the interface (plain REST, runs on the Worker; hard `ttlMinutes`, auto-stop, always deleted). Unit-tested against a fake HTTP server
- [x] Server-side database access (decision A): the Supabase secret key lives only in `src/server/db/admin.ts`; the `service_role` database role has minimal grants and named functions only (migration 0004, database tests)
- [x] Durable job: a lease-based step runner (one small step per call), so closing the phone never strands a build; settled exactly once; refund on anything but success
- [x] Stop button (user can only stop their own build) and the 5-minute watchdog cron that drives idle builds to an end
- [x] Live timeline and Build Receipt on the project page, honest "coming soon" state when builds are unavailable
- [x] Owner-only sandbox check page (`/admin/sandbox`): creates one small sandbox, runs a command, deletes it, verifies deletion, shows estimated cost
- [x] Browser bundle scan: no server key names in code sent to browsers (`npm run bundle-scan`)
- [ ] Apply `block-3.sql` and `block-3b.sql` in Supabase (owner, in that order)
- [ ] Owner: add yourself as admin (one SQL line) and run the quick check on beta; report the numbers
- [ ] **Proof against real Daytona**: quick check passes and the sandbox is verified deleted. (First real build failed with "sandbox could not start", 0 s, fully refunded. Cause found in Daytona's docs: the request sent cpu/memory/disk without an image. Fixed by using the `daytona-medium` preset; the real error text now shows on the receipt and in the server logs.)
- [ ] **Proof of a real starter build** on beta (all five checks pass on Daytona), with measured real cost recorded in the cost note below
- [ ] Live preview of the scaffold (auth-gated, short TTL): deferred, needs a signed preview-link flow
- Block 3 stays open until the three proof items above are done.

### Daytona cost note (to be filled with measurements)
Verified on the official pricing and billing pages (2026-11-30): $200 free compute for new accounts, no credit card for the free trial, billed per second on reserved resources: vCPU $0.0504/h, memory $0.0162/GiB/h, storage $0.000108/GiB/h (first 5 GiB free). Our sandbox uses Daytona's `daytona-medium` preset (2 vCPU, 4 GiB RAM, 8 GiB disk; custom sizes are only allowed with an image, which is why the first real build was rejected). By list price that is about $0.166/h, about $0.0028 per minute, so a 3-minute build is about $0.008 (estimate, not a measurement). Tier 1 (email verified) pool: 10 vCPU / 10 GiB RAM / 30 GiB disk in total, so about 5 sandboxes of our size at once. The npm registry is reachable on every tier. Free credits have an expiry date: the owner checks it in the Daytona Wallet ("See breakdown and expiration") and writes it here.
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

## Block 4B — Product interface (chat, live progress, code, preview) and theme
Goal: the place where people spend their time must feel premium and trustworthy, built to `docs/DESIGN.md`. No comparison claims anywhere in the product or docs; the quality bar is the owner's review on a real phone. Today's project page is a scaffold (idea card plus a test build panel); this block replaces it.
- [ ] Chat-based flow: one conversation per project (idea first, then follow-up requests), messages stored per project, composer with the cost shown before sending, one primary action, keyboard-aware on phones
- [ ] Live generation progress inside the conversation: streamed steps (plan, files written, install, checks, fix rounds 1 to 3) as they really happen, with the Build Receipt closing each build; stop button always reachable
- [ ] File tree and code viewer: read-only first, syntax highlighting, search, copy file, download, shows exactly what was built per version
- [ ] Live preview in an iframe: auth-gated signed preview link from the sandbox, short TTL, loading and error states, device-width toggle on desktop, full-bleed on phones, open-in-new-tab
- [ ] Phone-first layout: chat, preview and code as switchable panes (bottom tab bar), sheets instead of dialogs, thumb-reachable actions; split view from tablet width up
- [ ] Versions: version list, open any version in preview and code, restore, compare summary
- [ ] Entry experience: landing idea box continues straight into the first build; empty, error, loading and offline states everywhere
- [ ] Theme: DESIGN.md tokens fully applied, light and dark with a manual toggle, restrained motion with `prefers-reduced-motion` support
- [ ] Performance and accessibility pass (contrast, keyboard, focus, screen reader, 200 % zoom), EN/TR copy fits
- [ ] Owner review on a real phone, with a list of changes before this block is closed
Depends on: Block 4 (AI generation) for real content, and the signed preview link flow (Block 3 deferred item). Block 8 then only covers the remaining polish.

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
