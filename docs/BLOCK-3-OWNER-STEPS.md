# Block 3: owner decisions and steps (phone friendly)

Nothing here needs a key to be typed into chat. Keys go only into the dashboards named below.

## 1. Paste the small SQL file (rate limiter)
1. GitHub, repo `gethereo/Gethereo-v2`, file `supabase/bundles/block-3.sql`. Use **Copy raw file**.
2. Supabase, **SQL Editor**, **New query**, paste, **Run**. Run it once. Expected: "Success. No rows returned".

## 2. Decide how the server may write builds and credits (needed for real builds)
Builds, build events and the credit ledger must be written by our server, never by the user (otherwise a user could refund a failed build they already used). Today the server only has the public key, which is deliberately not allowed to do that.

**Option A (simple, my recommendation): a Supabase "secret API key" kept as a Cloudflare Secret.**
- You create it in your own Supabase dashboard and paste it directly into Cloudflare. I never see it.
- It can bypass the row rules, so the code uses it in one single file only, and it can be revoked or replaced any time without touching other keys.
- Steps: Supabase, **Project Settings**, **API Keys**, **Secret keys**, **Create new secret key**, copy it. Cloudflare, **Workers & Pages**, **gethereo-v2**, **Settings**, **Variables and Secrets**, **Add**, Type **Secret**, name `SUPABASE_SECRET_KEY`, paste, save.

**Option B (no powerful key at all): a private server key that only opens a few database functions.**
- More work for me and two extra steps for you (a random password for Cloudflare, and one SQL line in Supabase that stores its fingerprint). Safer if the Worker were ever compromised, because the key cannot read or change anything except through those functions.

Please answer with **A** or **B**. If you do not answer, I will not start the database-backed build runner.

## 3. E2B (paid, decided before Block 4)
The sandbox provider is switched off on purpose ("unavailable"), so no build pretends to run. When you are ready:
1. Create an account at e2b.dev and look at the plan and price.
2. Tell me the plan you chose (not the key). I will then write the exact steps to store the key as a Cloudflare Secret named `E2B_API_KEY`.
I will not start Block 4 (AI generation) before this is settled.
