# ROADMAP.md — Gethereo v2

## Open owner items (kept current)
- Apply `supabase/bundles/block-4.sql` (right away; until then builds show "database update pending"). Then, if the file `block-3b.sql` was not applied yet, apply that first.
- OpenRouter: create an account, add a small credit, create a key with a spending limit, store it as the Cloudflare Secret `OPENROUTER_API_KEY` (docs/BLOCK-4-OWNER-STEPS.md). Paid step, owner only.
- GitHub export is built with a one-time personal access token the person pastes (no OAuth app needed). A GitHub OAuth app (owner) would make it one tap later; Stripe needs test-mode keys (owner) in Block 7.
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
- [x] Supabase project connected on beta (owner enters the two secrets and applies the schema, see `docs/BLOCK-2-OWNER-STEPS.md`) (done: secrets and schema applied, `/api/health` reports db ok)
- [x] Migrations: profiles, projects, versions, builds, build_events, credit_ledger, rate_limits — **RLS on all**
- [x] RLS tests (user A cannot see user B)
- [x] Sign up / log in / log out
- [x] Projects home (list, create, archive)
- [x] Atomic reserve / charge / refund SQL functions + idempotency + tests
- [x] Free starter credit grant (ledger entry, no payments)
- [x] Credit balance and ledger view in the UI
- [x] Supabase keep-alive (free plan pauses after 7 days idle): Cloudflare Cron Trigger on `gethereo-v2` every 3 days reads 1 row from `app_heartbeat`
- [x] Keep-alive logs success and failure clearly (failure visible in Worker logs, no secrets logged)
- [x] `SUPABASE_URL` and `SUPABASE_ANON_KEY` stored only as Cloudflare Secrets (owner step, not yet confirmed) (done)
- [x] Verified on beta: `/api/health` says db ok, sign-up and login work (owner step) (done: health ok, two accounts exist)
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
- [x] Apply `block-3.sql` and `block-3b.sql` in Supabase (owner, in that order) (done, plus block-4 and block-5, verified from the database)
- [~] Owner: add yourself as admin (one SQL line) and run the quick check on beta; report the numbers (admin rows exist; the quick check result is still missing, see the proof items)
- [ ] **Proof against real Daytona**: quick check passes and the sandbox is verified deleted. (First real build failed with "sandbox could not start", 0 s, fully refunded. Cause found in Daytona's docs: the request sent cpu/memory/disk without an image. Fixed by using the `daytona-medium` preset; the real error text now shows on the receipt and in the server logs.)
- [ ] **Proof of a real starter build** on beta (all five checks pass on Daytona), with measured real cost recorded in the cost note below
- [ ] Live preview of the scaffold (auth-gated, short TTL): deferred, needs a signed preview-link flow
- Block 3 stays open until the three proof items above are done.

### Daytona cost note (to be filled with measurements)
Verified on the official pricing and billing pages (2026-11-30): $200 free compute for new accounts, no credit card for the free trial, billed per second on reserved resources: vCPU $0.0504/h, memory $0.0162/GiB/h, storage $0.000108/GiB/h (first 5 GiB free). Our sandbox uses Daytona's `daytona-medium` preset (2 vCPU, 4 GiB RAM, 8 GiB disk; custom sizes are only allowed with an image, which is why the first real build was rejected). By list price that is about $0.166/h, about $0.0028 per minute, so a 3-minute build is about $0.008 (estimate, not a measurement). Tier 1 (email verified) pool: 10 vCPU / 10 GiB RAM / 30 GiB disk in total, so about 5 sandboxes of our size at once. The npm registry is reachable on every tier. Free credits have an expiry date: the owner checks it in the Daytona Wallet ("See breakdown and expiration") and writes it here.
- Measure: after the first real builds, compare our per-build sandbox seconds with the Daytona Spending page, then record here: credit balance at start, credit used per build (average), builds left, expiry date.
- Stop rule: when less than $20 of free credit remains, pause and ask the owner (no automatic card charge is set up, and none will be added without approval).

## Block 4 — AI generation
- [x] Sandbox runs on Daytona through the sandbox interface (live proof still pending, see Block 3)
- [x] `models.ts` single config + OpenRouter client (server only, usage captured, key never logged, model ids overridable by plain variables)
- [x] Planner: idea -> spec + file plan (schema-validated)
- [x] Coder: spec -> multi-file project on top of the starter; only `src/`, `public/` and `index.html` may be written; no new packages; size caps
- [x] Cost shown **before** the user confirms; credits reserved first (flat price: build 2, change 1)
- [x] Per-build cost ledger: tokens in/out, model cost (USD), sandbox seconds and estimate, fix rounds, credits (builds columns + settle breakdown)
- [x] Full refund on failure / stop / timeout, including every model error (quota, bad key, rejected model, busy, bad output, budget)
- [x] Hard model budget per build (tokens and USD), checked before every call
- [~] **Proof with a real model** (partly done: the planner and both default model names were verified against the real service; a plan costs about $0.002 and plan plus code about $0.125; a real finding was fixed: a reasoning model's thinking tokens count towards the output limit, so they are now capped and a cut-off answer is reported clearly). Still open: a full real build with real checks; the OpenRouter balance was almost empty (about $0.25). Original item: owner stores `OPENROUTER_API_KEY` and applies `block-4.sql` (docs/BLOCK-4-OWNER-STEPS.md), then one real AI build is run and its measured cost recorded
- [x] Architect and worker pipeline: the architect (Sonnet) writes a short blueprint (design identity, files, data flow, at most 1 200 tokens), the cheap worker (DeepSeek) writes the code, edits as search-and-replace patches, repairs (the architect adds one short piece of advice from repair 3), chat uses the worker. Unit tested with scripted models; still to prove with the real key. The old Gemini 2.5 defaults were removed (they expire on 2026-12-01).
- [~] Chat UI: first version is the build panel (idea -> build, change composer, history). A full conversation view is in Block 4B

## Block 4B — Product interface (chat, live progress, code, preview) and theme
Goal: the place where people spend their time must feel premium and trustworthy, built to `docs/DESIGN.md`. No comparison claims anywhere in the product or docs; the quality bar is the owner's review on a real phone. Today's project page is a scaffold (idea card plus a test build panel); this block replaces it.
- [x] Chat mode (done 2026-12): the assistant first works out whether the person asks a question or wants the project built or changed. Questions are answered (free, capped at 40 messages an hour, cost recorded per message); build requests become a proposal card with the cost, and only the person's confirm button starts a build ("Not now" dismisses it). Messages are stored per project, the chat stays open while a build runs, and an instruction hidden in a message cannot start a build. Tested end to end with a fake model.
- [~] Chat-based flow (earlier first version): done: a conversation per project (your requests as message bubbles, each answered by a result card or live progress, newest last), composer fixed at the bottom with the cost next to the button, stop button, receipts. Still to do: free-form messages that are not builds (questions), message persistence beyond builds. Original goal: one conversation per project (idea first, then follow-up requests), messages stored per project, composer with the cost shown before sending, one primary action, keyboard-aware on phones
- [x] Live generation progress (plan, write code, sandbox, five checks, repair rounds, receipt; refreshed every 2.5 s, stop button always reachable). Still to do, true streaming: streamed steps (plan, files written, install, checks, fix rounds 1 to 3) as they really happen, with the Build Receipt closing each build; stop button always reachable
- [~] File tree and code viewer: done: read-only, numbered lines, copy file, .zip download, version picker. Syntax colours added (TS, TSX, CSS, HTML, JSON; tested to never lose a character). Still to do: search. Original goal: syntax highlighting, search, copy file, download, shows exactly what was built per version
- [~] Live preview: done in code and tested: after a successful build the real production build is packed into one page and stored with the version; it is shown in an isolated frame (no same-origin, strict content security policy, storage stand-in), with phone/tablet/full width, reload, full screen, loading, error and empty states. No sandbox runs for it, so it costs nothing and opens instantly. Isolation is checked in a real browser. Still unproven: the packing step inside the real Daytona sandbox (needs the first real build). Not built: open in a new tab (it would break isolation)
- [x] Phone-first layout: fixed-height workspace, chat / preview / code as panes with a bottom tab bar on phones, side-by-side chat and preview from laptop width, thumb-reachable composer. Sheets instead of dialogs: no dialogs exist yet
- [~] Versions: done: list and open any version in the code view. Still to do: restore, compare summary. Original goal: version list, open any version in preview and code, restore, compare summary
- [~] Entry experience: done: after login a home screen with a large prompt box and example ideas, new project opens its workspace straight away, landing page explains the flow. Still to do: landing idea carried straight into the first build, offline banner
- [x] Titanium and Sapphire dark studio look: dark default, process monitor, floating prompt dock with voice input, simplified home prompt (docs/DESIGN.md section 9). Light theme removed on the owner's request: dark only.
- [~] Theme: done: DESIGN.md colour tokens, dark only (owner decision, no theme switch), reduced-motion support. Still to do: remaining DESIGN.md details (component states, motion polish) across every screen (Block 8)
- [~] Performance and accessibility pass: automatic accessibility audit done (see Block 8); still open: performance measurements on a real phone, screen reader walkthrough, 200 % zoom
- [ ] Owner review on a real phone, with a list of changes before this block is closed
Depends on: Block 4 (AI generation) for real content, and the signed preview link flow (Block 3 deferred item). Block 8 then only covers the remaining polish.

## Block 5 — Auto-fix loop and versions
- [x] Fixer: failed check + log tail -> repaired files, at most 3 rounds, then the checks run again from the type check (a failed install is not repaired: packages are off limits)
- [x] Failure after round 3 -> clear message, full refund, rounds used shown on the receipt
- [x] Versions saved with their files in the database (not Storage), one per successful build; a build whose version cannot be saved is not a success
- [x] Code view (file tree + file viewer + version picker)
- [x] Edit flow: change request on an existing project (cost shown first, starts from the current version)
- [x] Logic tests for success, forced failure, fix success, repair limit, stop, timeout, budget (unit and database tests)
- [x] Real end-to-end run against Daytona and a real model (2026-11-30, live on beta): idea -> welcome questions -> architect blueprint -> worker code -> Daytona checks (1 automatic repair) -> preview. Measured: 5.6k tokens, model cost about $0.011, 70 sandbox seconds, 2 credits. Found and fixed on the way: chat rows saved with different columns, over-strict blueprint check, unbound fetch in the sandbox client (Workers), project folder created from inside itself, truncated answers not counted.

## Block 6 — Export to GitHub and hardening
- [x] Push to GitHub: one-time token, new private-by-default repo in the person's own account, one initial commit (unit tests with a fake GitHub, end-to-end test with a fake GitHub server). Still to prove with a real GitHub account.
- [ ] GitHub OAuth (one tap, no token pasting) — optional later upgrade
- [x] Connect your own Supabase project (address + public key, secret keys refused); values go into `.env.example` (zip also `.env`). Not done: ready-made SQL tables button (the generator does not write a database schema yet)
- [x] Download as zip (browser side, from the code view)
- [~] Security pass: written review in `docs/SECURITY.md` (RLS re-check, scrubbing, prompt injection, cost abuse done and tested). Still open: scan of the full git history, outside penetration test, own sandbox-escape tests
- [x] Abuse tests on rate limits and caps (unit and database tests for rate limiter, caps, budgets, parallel builds)
- [ ] Turn email confirmation back ON in Supabase with a custom email sender before any public launch
- [~] Error pages (404 and error screen), empty states and EN/TR copy test (no "unlimited", no competitor claims) exist. Still open: full mobile polish pass (Block 8)
- [ ] Production-like load check on sandbox concurrency limits

## Block 7 — Payments (test mode) and launch prep
- [ ] Stripe **test mode** credit packs and webhook (idempotent, signature verified)
- [ ] Purchases write to the credit ledger
- [x] Credits page `/pricing` with the real numbers (payments not available yet)
- [ ] Terms / privacy pages (EN/TR)
- [ ] Final checklist and owner decision on going public (live Stripe keys only after explicit owner approval)

## Block 8 — Premium interface polish
Standard: `docs/DESIGN.md`. Every item below is checked at 360 / 768 / 1280 px, light and dark, EN and TR.
- [x] Design tokens, Inter + JetBrains Mono (self-hosted), spacing, radius, shadow and motion tokens in `src/styles.css` (done: tokens in `src/styles.css`, fonts bundled)
- [x] Core components restyled: button, card, input, badge, sheet/dialog, toast, tabs, bottom tab bar (button, card, input, badge, toast, tabs and bottom tab bar are done; there are no dialogs or sheets in the app yet, so none were built)
- [x] Landing page (hero with idea box, three-step explanation, receipt example clearly labelled as a sample, honest cost line)
- [x] Login / sign-up screens (tabs, show/hide password, trust line, clear errors)
- [x] Projects home (prompt box with examples, cards, search from four projects, archive with toast)
- [x] Chat / idea-to-build screen with pre-action cost bar (done: conversation thread, cost beside the button)
- [x] Live preview screen (full-bleed, bottom sheet on phones) (done: full-bleed pane, tab bar on phones; no bottom sheets yet)
- [~] Versions list and version detail (a version picker exists in the code view; a separate list and detail screen is not built)
- [x] Build Receipt card (live while building, stored with each version) (done: receipt on every finished build; the live steps list is shown while building)
- [~] Cost indicator, live cost meter and balance chip (cost before the action and the balance chip are done; the live meter during a build is not)
- [x] Empty, error and loading states (loading skeletons on projects, project and credits pages; error and 404 screens; empty states; offline banner)
- [x] Motion: 200 ms rise-in on page content, spinners and skeletons, all switched off by `prefers-reduced-motion`
- [~] EN/TR copy review for every screen (automatic checks for "unlimited" and competitor claims and for missing translations are in the tests; a manual read-through by the owner is still open)
- [~] Accessibility pass (done: an automatic axe audit of landing, pricing, login, home, workspace chat/preview/code and credits in light and dark runs in the test suite and finds no serious problems; still to do by hand: screen reader walkthrough and 200 % zoom)
- [ ] Owner review on a real phone


## Block 9 — Generated database schema (planned, not started)
Goal: when an idea needs stored data, the coder writes `supabase/schema.sql` next to the front-end files (tables, indexes, row level security on every table, policies for the signed-in user) and the app code uses those tables through the person's own Supabase connection.
- [ ] Planner decides whether the idea needs a database; coder prompt asks for `supabase/schema.sql` only then
- [ ] Static checks on the generated SQL before it is shown: RLS enabled on every table, no `grant ... to anon` on private tables, no destructive statements (`drop`, `truncate`), size cap in `limits.ts`
- [ ] Test the schema for real: apply it to a throw-away Postgres in the sandbox and run the RLS check (user A cannot read user B)
- [ ] "Copy the SQL" button in the Supabase dialog, shown only when the version contains a schema file
- [ ] Unit tests (checker), scaffold test (schema applies), end-to-end test (button appears and copies)
Not before the owner confirms the real AI build has been proven (OpenRouter key and Daytona run).


## Open follow-ups after the start-screen and preview round
- [ ] `npm run test:e2e` was NOT run after: instant build from the start screen (`?start=1`), the new preview bar, the badge, the Domain tab and the renamed build steps. The chat pass in `tests/e2e/chat.cjs` still expects the old welcome-first flow and needs updating. Run it before the next release.
- [ ] Publish a version as a static site on `*.gethereo.com` with edge caching (needs a publish feature, a hostname route and a plan decision)
- [ ] Custom domains: design only (docs/CUSTOM-DOMAINS.md); the Settings tab shows "PRO / Soon" with a disabled field
- [ ] Optional "unchecked draft preview" in the browser if sandbox outages prove common
- [x] Icons and images for every generated project: the starter ships lucide-react (pinned), a catalog of 75 stock photos whose links were checked (HTTP 200) on images.unsplash.com, and a Photo component that shows a calm placeholder instead of a broken picture. The prompt forbids icon fonts, text icons, local image paths and invented photo addresses. The preview badge now sits in its own strip under the frame. Checked on a real build.
- [ ] Sample-content quality: the photo catalog is by field, not by make or model (an Audi card can show another car), and the model sometimes repeats the brand ("Audi Audi A4"). Needs a prompt rule for sample data and, later, more specific photo sets.
- [x] Start screen has no inline chat: whatever is typed (a greeting or an idea) opens the project workspace; a described app starts its build at once (cost on the button), anything else opens the chat with the first message at the top. The stateless start-screen chat was removed. `test:e2e` not run for this change either (chat pass edited, unverified).
- [x] Publish: one public site per project at `beta.gethereo.com/s/<address>` (3-30 characters, reserved names, unique, checked while typing), update to the newest version, take offline, share card with confetti, "Live" badge and link in the workspace header, the page around the site has the "Built with Gethereo" strip under it. Database table `sites` with RLS and tests. Proven live (stranger opens it, unknown and malformed addresses give 404, unpublish works).
- [ ] `[name].gethereo.com` addresses: NOT done on purpose. The `*.gethereo.com/*` route belongs to the v1 Worker and v1 may already use those names. Needs an owner decision: a separate domain for v2 sites (for example a new domain, so no v1 name can clash), or a subdomain of beta with a wildcard certificate. The publish code only needs a different address builder when that is decided.
- [ ] Edge caching of published sites is configured through response headers (`s-maxage=300`) but not verified; Workers do not cache by default. Needs a cache rule or the Cache API before the "zero load" claim is true.
- [ ] Abuse of published pages (phishing under our address): rate limits and the sandbox exist; a report link, moderation and a block list are still to do before public launch.
- [ ] Photo catalog has no pets or animals category (a cat food shop got nature photos).
- [~] Faster builds: ready-made Daytona snapshot with the starter packages installed (npm install about 23 s -> about 2 s). Code is live and falls back to the normal start by itself. BLOCKED on one owner step: the Daytona API key must also have the Snapshots permission (today `GET/POST /snapshots` answer 403 "Access denied"). After the key is replaced, the watchdog (every 5 minutes) or one call to `/api/health?deep=1` creates the snapshot; its state shows in `/api/health?deep=1` (missing, building, active, failed or an error with the reason). Builds log `workspace: fast start from <name>` or `workspace: standard start`.
- [x] Builds no longer need Daytona (owner decision): in-process checks (syntax, imports, icons), bundle with Sucrase, libraries from esm.sh in the viewer's browser. Install step and the sandbox wait are gone. Daytona stays available behind `SANDBOX_PROVIDER=daytona`. Trade-off: no TypeScript type check, lint or real Vite build before the person sees the preview; the preview now needs esm.sh and jsdelivr to be reachable.
- [ ] Open: a stronger type check without a remote machine (for example the TypeScript compiler in the browser) if broken exports prove common.
- [x] Repair hardening after the first live failures: OpenRouter keep-alive lines no longer break an answer (and a really bad answer shows how it starts), a repair with no file path in the report sees the entry files only, cannot rewrite index.html and src/main.tsx unless the report names them, and failures of our own machinery (marked [platform]) end the build with a refund instead of a pointless repair.
- [x] The preview checker no longer raises a false alarm for a component taken from an array pattern, reports each problem once, and a repair answer of the wrong shape is retried once.

### Engine tuning (builder model, budget, monitor)
- [x] First full project is written by the strongest model (`builder` role in `src/server/config/models.ts`); edits and repairs stay on the cheap worker.
- [x] Writer answer budget: about 9 000 tokens, 4 to 6 sample items; the measured first run used 16 019 output tokens and 0.19 USD.
- [x] Live four-stage monitor with a running clock; build duration comes from start and finish times (no fake sandbox cost).
- [ ] Measure the real cost per build over a batch of ideas and report it.

### Workspace tools and smarter chat
- [x] Chat in three stages (talk, plan, build); build only through the confirmation button, with the cost shown.
- [x] Attach pictures (read by a vision model), PDFs and text files (read in the browser); at most 2 pictures and 1 document per message.
- [x] Fast small edits: only the files the request is about are sent to the model (measured: 19 s, 8 397 tokens in, 163 out, 0.003 USD).
- [x] Compact build status card, no sideways scrolling on phones, auto scroll to the newest message.
- [x] Device switcher (375, 768, full), QR code of the live site, instant version restore (migration 0011), project download as .zip.
- [ ] Trim the fixed rules out of tiny edits to cut the edit input further.
