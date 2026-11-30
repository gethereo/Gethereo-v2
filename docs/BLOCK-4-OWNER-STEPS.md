# Block 4: owner steps (phone friendly)

## 1. Apply the newest SQL file (do this first)
`supabase/bundles/block-4.sql`, same way as before: GitHub, open the file, **Copy raw file**; Supabase, **SQL Editor**, **New query**, paste, **Run**. Run it **once**. Expected: "Success. No rows returned".
If `block-3b.sql` was never applied, apply that one first. Until `block-4.sql` is in, the project page shows "A database update is waiting" and builds are paused (nothing is charged).

## 2. OpenRouter (paid, your decision)
OpenRouter is the one place all model calls go through, from our server only.
1. Open https://openrouter.ai, sign up, then **Credits**: add a small amount first (for example 5 dollars). Nothing is charged automatically unless you turn on auto top-up: leave it off.
2. **Keys** (https://openrouter.ai/settings/keys), **Create Key**. Name `gethereo-v2`. Set a **credit limit** on the key (for example 5 dollars) so it can never spend more.
3. Copy the key. Cloudflare, **Workers & Pages**, **gethereo-v2**, **Settings**, **Variables and Secrets**, **Add**. Type **Secret**, name `OPENROUTER_API_KEY`, paste, save.
4. Never paste the key into chat or GitHub. Tell me "OpenRouter hazır".

What it costs (estimates, to be measured on the first real builds): the default models are `google/gemini-2.5-pro` (writing and repairs) and `google/gemini-2.5-flash` (planning). A build with the usual output is roughly 5 to 30 cents. There is a hard cap of 50 cents (and 90 000 tokens) per build in the code; a build that reaches it stops and is refunded to the user. If a model name is not accepted, the build receipt says so and the user gets the credits back; you can then set the plain Cloudflare variables `MODEL_PLANNER`, `MODEL_CODER` or `MODEL_FIXER` (type Text, not Secret) to another OpenRouter model id without any code change.

## 3. Run a real AI build
1. Open a project, tap **Projemi oluştur** (Build my project). It costs 2 credits and is refunded if it fails.
2. Watch: Plan, Write code, Sandbox, Install, Type check, Lint, Build, Smoke test. If a check fails you will see **Repair round 1, 2, 3**.
3. When it finishes, open the **Code** tab to read the files, and **Download .zip** to take them.
4. To change something, go back to the **Build** tab, describe the change, and tap **Apply change** (1 credit).
5. Send me the copied receipt, and the OpenRouter **Activity** total and Daytona **Spending** total, so I can record the real cost.
