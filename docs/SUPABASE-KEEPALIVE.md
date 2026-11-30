# Supabase keep-alive (why it exists, how it works, when to remove it)

## Why
The Supabase **free plan pauses a project after 7 days without activity**. A paused database means the whole app stops working until someone restores it by hand. While v2 is in beta on the free plan, a tiny scheduled query keeps the project active.

## What it does (built inside Block 2)
- A **Cloudflare Cron Trigger** on the `gethereo-v2` Worker runs **every 3 days** (`0 6 */3 * *`, UTC). The longest gap between runs is 3 days, far below the 7-day limit, even at month boundaries.
- Each run sends **one very light read** to Supabase: it selects one row (`limit 1`) from a small table named `app_heartbeat`. That table holds no user data and has RLS enabled with a single read-only policy for exactly this check.
- The result is **logged**:
  - success: one line, `keepalive ok`, with duration in ms
  - failure: `console.error` with `keepalive FAILED`, the HTTP status and a short reason. It is clearly visible in the Worker logs (Cloudflare dashboard, Workers & Pages, `gethereo-v2`, Logs).
  - Nothing secret is ever logged (no keys, no full URLs with keys).
- A failed run does not crash the Worker and does not retry in a loop.

## Secrets (never in the repo)
| Name | Value | Type in Cloudflare |
|---|---|---|
| `SUPABASE_URL` | Supabase Project URL | **Secret** |
| `SUPABASE_ANON_KEY` | Supabase public (anon / publishable) key | **Secret** |

Owner steps (phone), done when Block 2 asks for them:
1. Open the Supabase dashboard, pick the project, go to **Project Settings, then API** (or **API Keys**).
2. Copy the **Project URL**. Copy the **anon public** (also called publishable) key. Do not copy the `service_role` key for this.
3. Open the Cloudflare dashboard, **Workers & Pages, then `gethereo-v2`, then Settings, then Variables and Secrets, then Add**.
4. Set **Type: Secret**, **Name: `SUPABASE_URL`**, paste the URL, then save.
5. Add a second one: **Type: Secret**, **Name: `SUPABASE_ANON_KEY`**, paste the key, then save.
6. Press **Deploy** if the dashboard asks. Secrets stay in place across later deploys from GitHub.
7. Never paste these values into chat, GitHub or any file.

## Removing it
When the project moves to the Supabase **Pro** plan (no auto-pause), remove the measure:
1. Delete the `triggers.crons` entry in `wrangler.jsonc` and the `scheduled` handler (`src/server/keepalive.ts`).
2. Drop the `app_heartbeat` table with a new migration.
3. Delete this file and the keep-alive line in ROADMAP.md.
