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

## 3. Daytona sandbox (free credits, no payment). Replaces the E2B step
What was verified on the official Daytona pages: new accounts get $200 in free compute, the free trial needs no credit card, billing is per second. An email-verified account (Tier 1) can use 10 vCPU / 10 GiB RAM / 30 GiB disk at the same time, which is enough for about 5 of our sandboxes at once. The npm registry is reachable from inside the sandbox. Do **not** link a credit card or top up: nothing in our plan needs it.

1. Open https://app.daytona.io and sign up (email). Confirm your email so the account is verified.
2. Open **Wallet** (https://app.daytona.io/dashboard/billing/wallet). Under **Balances**, tap **See breakdown and expiration** and note the free credit amount and its **expiry date**. Tell me the two numbers (they are not secrets).
3. Open **Keys** (https://app.daytona.io/dashboard/keys), tap **Create Key**. Name: `gethereo-v2`. Set an **expiration date** (for example 90 days). Permissions: only **write:sandboxes** and **delete:sandboxes**. Create it and copy the key.
4. Cloudflare, **Workers & Pages**, **gethereo-v2**, **Settings**, **Variables and Secrets**, **Add**. Type **Secret**, name `DAYTONA_API_KEY`, paste the key, save.
5. Tell me "Daytona hazır". I never see the key.
Do not put a card on the account, do not enable automatic top-up.
