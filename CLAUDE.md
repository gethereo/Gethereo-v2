# CLAUDE.md — Gethereo v2 rules (every session must follow these)

## Who you work for
The owner is **not a developer** and works **only from a phone**.
- Talk to the owner in **plain Turkish**. Short sentences, no jargon (or explain it in one line).
- Work in **small, verified blocks**. Never start a block that is not in ROADMAP.md or not approved.
- **End every block** with exactly these four lines:
  1. **Çalışan:** what works
  2. **Bozuk:** what is broken (say "yok" only if verified)
  3. **Test linki:** a link the owner can open on a phone
  4. **Sıradaki blok:** what comes next
- **If something fails twice, STOP and ask the owner.** Do not try a third guess silently.
- After finishing a block, **wait for the owner's OK** before the next one.
- Report honestly: failing tests, skipped steps and guesses are stated plainly.

## Product
User types an idea → system writes a real multi-file project (React + TypeScript + Vite + Tailwind + Supabase) → builds it in an **isolated sandbox (Daytona first)** → checks → **up to 3 automatic fix rounds** → live preview → export to GitHub.

Positioning: **"Tested builds, real code you own, see the cost before you spend."**
- English is the default language; Turkish is chosen automatically from the browser language. **i18n from day one**: no hard-coded UI strings, everything goes through the translation files (`en`, `tr`).
- **Never claim** "better than Lovable" (or any competitor) and **never say "unlimited"** anywhere (UI, docs, emails, code comments).

## Stack (fixed, do not swap without asking)
- TanStack Start + TypeScript (strict) + Tailwind + shadcn/ui
- Supabase (Postgres + Auth + Storage). **RLS enabled on every table, no exceptions.**
- Models **only via OpenRouter, server side only**, defined in **one config file** (`src/server/config/models.ts`). No user-supplied API keys, ever.
- Sandboxes: **Daytona first** (owner decision, free credits, no payment), always behind the one sandbox interface so the provider can be swapped (E2B or another) without touching build logic
- Cloudflare for hosting. Target: **beta.gethereo.com**
- Stripe: **last, test mode only** (see rule 4)

## HARD RULES
1. **No secret in the repo, ever.** No `.env` committed (only `.env.example` with empty values), no keys in code, tests, docs, logs or screenshots. When a secret is needed, tell the owner **step by step which dashboard to open and where to paste it** (phone-friendly, numbered). Never ask the owner to paste a secret into chat. A secret-scan check must run before each commit.
2. **Cost is visible and accounted.** Show the cost **before every action** that spends credits or money. Reserve credits first; **auto-refund on failure or stop**; every build has a **cost ledger** (model tokens, sandbox seconds, credits charged/refunded).
3. **Rate limit all AI and sandbox endpoints.** Hard caps on sandbox time (wall clock), sandbox resources, number of fix rounds (max 3), prompt size, generated file count/size and total output size. Caps live in one config file and fail closed.
4. **No payments yet.** No Stripe code until the roadmap's last block, and then test mode only.

## Design rule
- **Every screen written from now on must follow `docs/DESIGN.md`**: its tokens, typography, spacing, components, motion, mobile-first layout, Build Receipt and cost indicator language, and the screen-state checklist. No raw colors or ad-hoc styles. If something is missing there, add it to DESIGN.md first. Premium and trustworthy, not flashy.

## Quality rules (owner's explicit instruction)
- **No mock or fake integrations in the product, and no dead buttons.** Every button, link and form either works for real or is not shown. Do not ship placeholder data, fake success messages or stubbed services as if they were real. Test doubles are allowed only inside tests and local checks, never in code that runs for users. If a feature cannot be finished, hide it and say so in the report.
- **Every module gets automated tests**, written together with the module (unit tests, plus database tests for SQL and end-to-end checks for user flows). A module without tests is not done.
- **Never break existing features untested.** Before every commit run `npm run check` (secret scan, typecheck, unit tests, database tests, build). If a change touches an existing feature, add or extend a test for it first. A failing check blocks the commit.
- **Keys are never logged and never embedded in source code.** Not in logs, errors, health pages, test output, screenshots or client bundles. Keys exist only as Cloudflare Secrets (or the git-ignored `.dev.vars` on a developer machine).
- **Model-written code runs only inside the isolated sandbox (Daytona first, behind the sandbox interface).** Never on the Worker, never in the browser app's own origin, never with our secrets in its environment.
- **Every project and every build has resource and time limits**: sandbox wall-clock time, CPU/memory, number of fix rounds, generated file count and size, total output size, requests per user. Limits live in the one config file (`src/server/config/limits.ts`), fail closed, and are covered by tests.
- **Long-term ideas live in `docs/VISION.md` and are not built before their turn.** The block order in ROADMAP.md and the rule "no user API keys (no BYOK)" stay as they are unless the owner changes them in writing.

## Domain safety
- `gethereo.com` is the **live v1 site. Never touch its DNS, and never touch the existing `gethereo-sites` Cloudflare worker.** v2 lives only on `beta.gethereo.com` (and its own new worker/project name, e.g. `gethereo-v2`).
- **Routing (owner confirmed):** the route `*.gethereo.com/*` belongs to the `gethereo-sites` Worker and is **NEVER changed**. `beta.gethereo.com` is served by `gethereo-v2` through its own, more specific route (`beta.gethereo.com/*`) plus a Custom Domain. For any new subdomain use the same method: add a separate, more specific route first, and do not touch the wildcard rule.
- **Do not rebuild custom domains.** (v1 had a critical custom-domain authorization finding.)
- Do not copy code from v1. Use v1 only as a feature reference.

## v1 reference (facts only)
v1 generated one single HTML file (Tailwind CDN + Alpine). Credits: plan 1, build 2, edit 1. It had: projects home, chat, preview, code view, versions, publish dialog, EN/TR strings.
Known v1 weaknesses v2 must fix: no sandbox verification, no rate limiting, custom-domain authorization hole, committed `.env`.

## Engineering conventions
- TypeScript strict, no `any` without a comment explaining why.
- Server-only code lives under `src/server/` and must never be imported by client code.
- Every API route: authenticate → validate input (zod) → rate limit → check credits → act → write ledger.
- Every DB change is a migration file in `supabase/migrations/` that enables RLS and adds policies in the same file. Test RLS (user A cannot read user B's rows).
- Generated user projects run **only inside the isolated sandbox**, never on our server/worker. Treat generated code as untrusted.
- Never log secrets, prompts containing user data at info level, or full model outputs in production logs.
- Each block ends with: typecheck + lint + tests passing, app deployed to beta (or a preview URL), and the four-line report above.
- Git: commit small with clear messages; **never force-push**; no PR unless the owner asks. The owner asked for pushes to `main`.

## Attribution rules (owner's explicit instruction)
- **No signatures in commits**: never add `Co-Authored-By`, "Generated with", session links or any AI/tool signature to commit messages or PR text. Plain, human-style messages only.
- **No tool/AI wording in the project**: do not write the words "Claude" or "AI-generated" (or similar) in code, comments, UI text, docs or file names. The only exception is the file name `CLAUDE.md` itself, which the tooling requires.
