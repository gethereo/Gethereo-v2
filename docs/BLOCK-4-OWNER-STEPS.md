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

Models (one config file, `src/server/config/models.ts`): the **architect** `anthropic/claude-sonnet-5.5` only writes a short design blueprint (at most 1 200 tokens, about 1 to 3 cents) and, only after two failed repairs, one short piece of advice. The **worker** `deepseek/deepseek-chat` writes the multi-file code, the small edits and the repairs, and also runs the chat. Prices checked on OpenRouter: architect 2 dollars in and 10 dollars out per million tokens, worker about 0.26 and 1.03. Expected cost of a normal build: a few cents (about 3 to 10 cents, to be measured on the first real builds). There is a hard cap of 50 cents (and 90 000 tokens) per build in the code; a build that reaches it stops and is refunded to the user. If a model name is not accepted, the build receipt says so and the user gets the credits back; you can then set the plain Cloudflare variables `MODEL_ARCHITECT`, `MODEL_WORKER` or `MODEL_CHAT` (type Text, not Secret) to another OpenRouter model id without any code change.

## 3. Run a real AI build
1. Open a project, tap **Projemi oluştur** (Build my project). It costs 2 credits and is refunded if it fails.
2. Watch: Plan, Write code, Sandbox, Install, Type check, Lint, Build, Smoke test. If a check fails you will see **Repair round 1, 2, 3**.
3. When it finishes, open the **Code** tab to read the files, and **Download .zip** to take them.
4. To change something, go back to the **Build** tab, describe the change, and tap **Apply change** (1 credit).
5. Send me the copied receipt, and the OpenRouter **Activity** total and Daytona **Spending** total, so I can record the real cost.
