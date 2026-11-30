# ARCHITECTURE.md — Gethereo v2

Status: **plan only** (Block 0). No app code exists yet. Details may be refined in later blocks, but changes to this file must be mentioned to the owner.

## 1. Overview

```
Browser (TanStack Start UI, EN/TR)
   │  (Supabase Auth session cookie)
   ▼
Cloudflare Worker  (TanStack Start server functions / API routes)
   │   auth → zod validate → rate limit → credit reserve → act → ledger
   ├──► Supabase (Postgres + RLS, Auth, Storage)
   ├──► OpenRouter (all LLM calls, server side)
   ├──► isolated sandbox (Daytona first) (install, build, check, preview)
   └──► GitHub API (export, using the user's own OAuth token)
```

The build runs as a **durable job**: the request creates a `builds` row and returns immediately; the UI follows progress by reading `build_events` (Supabase Realtime). The agent loop runs in a Cloudflare Queue consumer / Durable Object (decided in Block 3) so it survives closed phone tabs.

## 2. Final folder structure

```
Gethereo-v2/
├─ CLAUDE.md                  # rules for every session
├─ ARCHITECTURE.md            # this file
├─ ROADMAP.md                 # blocks + checkboxes
├─ .env.example               # variable NAMES only, empty values
├─ package.json
├─ vite.config.ts
├─ tsconfig.json
├─ wrangler.jsonc             # Cloudflare config (worker name: gethereo-v2)
├─ components.json            # shadcn
├─ public/
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/             # SQL, RLS in the same file as each table
│  └─ tests/                  # RLS tests (user A vs user B)
├─ scripts/
│  └─ secret-scan.sh          # blocks commits that contain secrets
├─ src/
│  ├─ routes/                 # TanStack file routes
│  │  ├─ __root.tsx
│  │  ├─ index.tsx            # landing + idea box
│  │  ├─ login.tsx
│  │  ├─ projects/index.tsx   # projects home
│  │  ├─ projects/$id.tsx     # chat + preview + code view + versions
│  │  └─ api/                 # HTTP endpoints (builds, export, webhooks later)
│  ├─ components/
│  │  ├─ ui/                  # shadcn
│  │  └─ app/                 # CostBadge, BuildTimeline, FileTree, PreviewFrame...
│  ├─ i18n/
│  │  ├─ index.ts             # language detection (browser → en|tr), t()
│  │  ├─ en.json
│  │  └─ tr.json
│  ├─ lib/                    # client-safe helpers (formatting, hooks)
│  ├─ server/                 # SERVER ONLY, never imported by client code
│  │  ├─ config/
│  │  │  ├─ models.ts         # THE one model config (OpenRouter model ids per role)
│  │  │  ├─ limits.ts         # ALL hard caps (time, size, rounds, rate limits)
│  │  │  └─ pricing.ts        # credit prices + cost estimator constants
│  │  ├─ auth/                # session helpers, requireUser()
│  │  ├─ db/                  # Supabase clients (user-scoped, service-role)
│  │  ├─ ai/
│  │  │  ├─ openrouter.ts     # single client wrapper, usage → ledger
│  │  │  └─ prompts/          # planner, coder, fixer prompts
│  │  ├─ sandbox/
│  │  │  ├─ e2b.ts            # create/kill sandbox, run command with timeout
│  │  │  └─ checks.ts         # install, typecheck, lint, vite build, smoke test
│  │  ├─ agent/
│  │  │  ├─ loop.ts           # the build agent loop (section 4)
│  │  │  ├─ plan.ts           # idea → spec + file plan
│  │  │  ├─ generate.ts       # spec → files
│  │  │  └─ fix.ts            # failure logs → patch
│  │  ├─ credits/
│  │  │  ├─ estimate.ts       # cost shown before action
│  │  │  └─ ledger.ts         # reserve / settle / refund (atomic via SQL fn)
│  │  ├─ ratelimit.ts         # per-user + per-IP limits, fail closed
│  │  ├─ export/github.ts     # push project files to user's repo
│  │  └─ templates/           # base Vite+React+TS+Tailwind+Supabase scaffold
│  └─ types/
└─ tests/
   ├─ unit/
   └─ e2e/                    # Playwright against beta/preview
```

## 3. Data model

All tables: `id uuid pk`, `created_at`, RLS **on**. "Owner" = `auth.uid()`. Writes to ledger/builds/events happen **only from the server with the service role**; users get read-only access to their own rows.

### users
Supabase `auth.users` is the identity. We add:

**profiles** — `user_id (pk, fk auth.users)`, `display_name`, `locale ('en'|'tr')`, `github_login null`, `created_at`.
RLS: select own row; update only `display_name` and `locale` (column grants). The credit balance is never stored: it is always the sum of the user's ledger rows (`public.credit_balance()`).

### projects
**projects** — `id`, `user_id`, `name`, `idea text`, `current_version_id null`, `github_repo null`, `status ('active'|'archived')`, `created_at`, `updated_at`.
RLS: owner full access to own rows (insert forces `user_id = auth.uid()`).

### versions
One immutable snapshot of the whole project after a successful build or edit.

**versions** — `id`, `project_id`, `user_id`, `number int` (1,2,3…), `build_id`, `summary text`, `files_path text` (Storage path to a tar/zip), `files_manifest jsonb` (path, size, sha256 per file; used by the code view), `created_at`.
RLS: owner select; insert/update by server only. Files are stored in a private Storage bucket with owner-scoped policies.

### builds
One attempt to turn an idea (or an edit request) into a verified version.

**builds** — `id`, `project_id`, `user_id`, `kind ('create'|'edit')`, `prompt text`, `status ('queued'|'planning'|'generating'|'building'|'checking'|'fixing'|'succeeded'|'failed'|'stopped'|'timed_out')`, `fix_round int (0–3)`, `estimated_credits int`, `reserved_credits int`, `charged_credits int`, `refunded_credits int`, `sandbox_id null`, `sandbox_seconds int`, `tokens_in int`, `tokens_out int`, `model_cost_usd numeric`, `result_version_id null`, `error_code null`, `started_at`, `finished_at`.
**build_events** — `id`, `build_id`, `user_id`, `seq`, `type ('status'|'log'|'check'|'fix'|'cost')`, `payload jsonb` (truncated, secret-scrubbed), `created_at`. Powers the live timeline.
RLS: owner select only.

### credit ledger
Append-only. Never updated or deleted.

**credit_ledger** — `id`, `user_id`, `build_id null`, `entry_type ('grant'|'reserve'|'charge'|'refund'|'adjust')`, `credits int` (+ adds, − spends), `reason text`, `cost_breakdown jsonb` (model tokens, model usd, sandbox seconds), `idempotency_key text unique`, `created_at`.
RLS: owner select only. Two functions in the non-exposed `private` schema (`credit_reserve`, `credit_settle`) do reserve/charge/refund atomically (per-user lock, refuse a negative balance, one settlement per build); the unique `idempotency_key` makes retries safe (a refund can never be paid twice). No API role can execute them. Sign-up creates the profile and a one-time 10 starter credits through a trigger. The ledger is append-only, with two narrow exceptions that keep account deletion possible. A database trigger enforces this even for privileged roles.

**rate_limits** — `key text`, `window_start`, `count`; server-only (no user policies). Used by `ratelimit.ts`.

Credit prices start from v1 (plan 1 / build 2 / edit 1) but live only in `pricing.ts`, and the real price is shown to the user as an estimate before they confirm. Payments are not part of this model yet.

## 4. The build agent loop

```
POST /api/builds  {projectId, prompt, kind}
 1. requireUser → zod validate → rate limit (per user, per IP) → size caps on prompt
 2. estimate cost (pricing.ts) → return it to UI; UI shows "This will cost N credits" and the user confirms
 3. reserve credits (ledger, atomic)  → create builds row (queued) → enqueue job → return buildId

JOB (runs server side, writes build_events as it goes):
 4. BLUEPRINT model(architect): idea → short blueprint: design identity, screens, file plan, data flow (JSON, schema-validated,
                      at most 1 600 output tokens, never code)
 5. GENERATE  model(worker)  : blueprint + scaffold → files (caps: file count, bytes per file, total bytes)
 6. SANDBOX   Daytona create (hard TTL) → write scaffold + files
 7. CHECK     in sandbox, each step with its own timeout:
                a. npm install
                b. tsc --noEmit
                c. lint
                d. vite build
                e. smoke test: start preview server, request "/" → HTTP 200 and no console errors
 8. if all pass → go to 11
 9. FIX (round 1..3)  model(worker): trimmed failure logs + relevant files → search-and-replace patches (or whole files)
                      from round 3 on (after two failed repairs) the architect adds one short piece of advice (≤ 500 tokens)
                      apply patch in sandbox → back to step 7
    Chat, idea chat and small edits use the cheap worker model too. The architect is never used for them.
10. if round 3 still fails → status=failed
11. SUCCESS: snapshot files → Storage, insert versions row, set project.current_version_id,
             open live preview URL from the sandbox (short TTL, auth-gated), status=succeeded
12. SETTLE: charge actual cost (never above the reserved estimate), refund the difference;
            on failed / stopped / timed_out / internal error → full refund of the reservation.
            Always write the cost breakdown into credit_ledger and builds.

Stop button: sets status=stopped, kills the sandbox, refunds. A watchdog cron kills any sandbox past its TTL and refunds stuck builds.
```

Guarantees: max 3 fix rounds; every step has a timeout; total wall-clock cap per build; output size cap; sandbox always killed in a `finally`; the user never pays for a failed build.

Export to GitHub: separate action on a version. User connects GitHub (OAuth, minimal scope), the server pushes the files from Storage into a repo the user picks or creates. No secrets from our side are ever written into exported code.

### Database access rules (Block 2)
The Supabase project has "grant API access to new tables automatically" switched **off**. Every migration therefore grants privileges table by table and column by column, only what is needed. Tables the user may not write (builds, versions, build_events, credit_ledger, rate_limits) have no write grant at all. Schema files: `supabase/migrations/`; the paste-ready bundle `supabase/bundles/block-2.sql` is generated by `scripts/bundle-sql.sh`. `npm run test:db` applies them to a throw-away Postgres and checks RLS, grants and the credit rules.

Open decision for Block 3: server-side writes to builds/ledger need a privileged path. The owner chose not to share the `service_role` key so far, so Block 3 will first propose an alternative (for example a dedicated limited database role) and ask before any key is requested.

### Block 3 status (what exists in code)
- `src/server/config/limits.ts` and `pricing.ts`: every cap and price in one place.
- `src/server/sandbox/types.ts`: the only door to a sandbox. `provider.ts` picks the provider; today it always returns "unavailable", which refuses to run (no pretend builds). The Daytona adapter plugs in here (other providers can follow).
- `src/server/sandbox/checks.ts`: install (scripts disabled), typecheck, lint, build, smoke, in order, each time-capped; logs are scrubbed and size-capped.
- `src/server/agent/pipeline.ts`: runs a build against a `BuildStore` interface. Guarantees: sandbox always killed, settled exactly once, refund on anything but success, wall-clock budget, stop support.
- `templates/base-app/`: the real starter project (installed and built in a real test).
- `src/server/ratelimit.ts` + `public.rate_limit_hit` (migration 0003): per-user fixed-window limiter that fails closed.
- `src/server/sandbox/daytona.ts`: the Daytona provider (REST with fetch: sandbox create/get/delete on the control plane, command and file calls through the per-sandbox toolbox address). Hard time-to-live, auto-stop, deletion in every end path.
- `src/server/builds/advance.ts`: the durable build runner. One small step per call (set up, then one check at a time), progress stored in the database, a lease so only one worker moves a build, so closing the browser never strands it. `src/server.ts` runs a 5-minute watchdog cron that drives idle builds to an end.
- `src/server/db/admin.ts`: the only file that uses the Supabase secret key. The `service_role` database role has minimal grants and named functions only (migration 0004).
- Pages: `/projects/$id` (starter build, timeline, Build Receipt, stop) and `/admin/sandbox` (owner-only real sandbox check).
- Not built yet: live preview (needs a signed preview-link flow) and everything AI (Block 4).

## 5. Which parts need which secrets

Secrets are **never** in the repo. Local dev uses a git-ignored `.env`; deployed values live in the dashboards below. `.env.example` lists names only.

| Part | Secret / variable | Public? | Where the owner enters it (done step by step when the block needs it) |
|---|---|---|---|
| Supabase (server side: login, projects, keep-alive) | `SUPABASE_URL`, `SUPABASE_ANON_KEY` | public by design (RLS protects data), but stored as Cloudflare **Secrets** by owner choice | Supabase dashboard → Project Settings → API (copy) → Cloudflare dashboard → Workers → gethereo-v2 → Settings → Variables and Secrets (type Secret) |
| Server DB writes, ledger | `SUPABASE_SERVICE_ROLE_KEY` | **SECRET** | Supabase → Project Settings → API → paste into Cloudflare → Worker → Settings → Variables and Secrets → "Secret" type |
| AI (architect / worker / chat) | `OPENROUTER_API_KEY` | **SECRET** | openrouter.ai → Keys → create key with a spending limit → paste as Cloudflare Worker secret |
| Sandbox (Daytona) | `DAYTONA_API_KEY` | **SECRET** | app.daytona.io → Dashboard → API Keys → Create Key (least-privilege scopes) → paste as Cloudflare Worker secret |
| GitHub export | `GITHUB_CLIENT_ID` (public), `GITHUB_CLIENT_SECRET` | secret part: **SECRET** | GitHub → Settings → Developer settings → OAuth Apps → new app (callback on beta.gethereo.com) → paste secret into Cloudflare Worker secret |
| Rate-limit / session signing | `APP_SECRET` (random 32+ bytes) | **SECRET** | generated with a one-off command whose output is **not stored anywhere**; owner pastes it into Cloudflare Worker secret |
| Deploy from CI / CLI | `CLOUDFLARE_API_TOKEN` (scoped to the gethereo-v2 worker only) | **SECRET** | Cloudflare → My Profile → API Tokens; kept in the session/CI secret store, never the repo |
| Payments (last block) | `STRIPE_SECRET_KEY` (test), `STRIPE_WEBHOOK_SECRET` | **SECRET** | Stripe dashboard in **test mode** → Developers → API keys / Webhooks → Cloudflare Worker secret |

Rules that follow from this table:
- The browser only ever sees `SUPABASE_URL` and `SUPABASE_ANON_KEY`.
- The service-role key is used only inside `src/server/db/` for ledger/build writes, never for user-driven reads.
- The OpenRouter key and the Daytona key are used only in `src/server/ai/` and `src/server/sandbox/`.
- Generated projects get **their own** Supabase placeholders at runtime in the sandbox; none of our secrets are ever injected into a sandbox.

## 6. Hosting and domain

- New Cloudflare Worker named `gethereo-v2`, route `beta.gethereo.com` only.
- `gethereo.com` (live v1) and the worker `gethereo-sites` are **off limits**. Adding the single `beta` DNS record is the only DNS change allowed, and only after the owner approves it in the block that deploys.
- No custom-domain feature in v2.


## Scale and failure behaviour (honest)
What already scales without our effort: the Worker (Cloudflare adds capacity by itself), and **viewing a preview**, because a finished version's preview is a stored static page: opening it starts no sandbox and calls no model.
What does not scale for free, and how it is held in check:
- **Builds.** One build uses a Daytona sandbox, a few cents of model cost and 2 credits. Limits: 10 builds per hour per user, 3 per minute, at most 3 repairs, a USD and token cap per build, and a wall-clock cap. The Daytona free tier allows about 5 sandboxes at once; more builds wait or fail with a full refund. A paid Daytona plan raises this.
- **Database.** Supabase free tier. Every table is behind RLS; chat and builds are rate limited. A paid plan is the next step before real traffic.
- **Model spend.** Per-build caps plus the spending limit set on the OpenRouter key.
If the sandbox or the model is down, a build fails fast with the real reason and the credits come back. There is no pretend success.

Not built, decided against for now: running generated code in the visitor's browser as a fallback (WebContainer: commercial licence and weak on phones; a browser bundler cannot give the "tested build" the product promises). A clearly labelled "unchecked draft preview" could be added later if sandbox outages turn out to be common.
Planned, not built: publishing a version as a static site on `*.gethereo.com` behind Cloudflare's edge cache (viewers then cost the database nothing), and custom domains (docs/CUSTOM-DOMAINS.md).


## Build checks without a remote machine (current default)
Decision of the owner (in writing): no more waiting for a remote sandbox. `SANDBOX_PROVIDER` is unset, so builds use the in-process provider (`src/server/sandbox/browser.ts`):
- the same step machine and the same five steps, but each runs inside our own server code in milliseconds: install (nothing), type check (= syntax and import check of every file: syntax errors, missing files, missing default or named exports, invented icons, packages that are not available), lint (nothing), build (bundles the project into one page), smoke (the page has its root);
- the bundle (`src/server/preview/bundle.ts`) converts TypeScript and JSX with Sucrase and loads react, react-dom, lucide-react and the Supabase client from esm.sh (pinned versions) and Tailwind from its browser build (jsdelivr), when the preview is opened;
- model-written code is never RUN on the server, only converted to text. It runs in the viewer's browser in an isolated frame (opaque origin, strict CSP; scripts only from inline code and those two hosts);
- the project on disk is still a normal Vite + React + Tailwind project: zip and GitHub export are unchanged.
What is lost compared with the remote sandbox: TypeScript type checking, lint rules and a real `vite build`. They run when the person builds the downloaded project. `SANDBOX_PROVIDER=daytona` (with its key) switches the remote sandbox back on for those checks.
