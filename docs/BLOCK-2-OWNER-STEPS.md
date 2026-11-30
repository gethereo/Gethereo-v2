# Block 2: owner steps (phone friendly)

Never paste keys into chat, GitHub or any file. Only the two places named below.

## 1. Put the two Supabase values into Cloudflare (Secrets)
1. Open the Supabase dashboard, project **gethereo-v2**, then **Project Settings**, then **API** (or **API Keys**).
2. Copy the **Project URL** (looks like `https://xxxx.supabase.co`).
3. Copy the **publishable (anon)** key. Do **not** copy the `service_role` key and do not share the database password.
4. Open the Cloudflare dashboard, **Workers & Pages**, **gethereo-v2**, **Settings**, **Variables and Secrets**, **Add**.
5. Type: **Secret**, name `SUPABASE_URL`, paste the URL, save.
6. Add again: Type **Secret**, name `SUPABASE_ANON_KEY`, paste the key, save. Deploy if asked.

## 2. Create the tables (run the schema once)
1. Open GitHub, repo `gethereo/Gethereo-v2`, file `supabase/bundles/block-2.sql`.
2. Use the **Copy raw file** icon (top right of the file view) to copy the whole file.
3. Supabase dashboard, **SQL Editor**, **New query**, paste, press **Run**.
4. Expected: "Success. No rows returned". Run it **only once**. If you see an error, do not run it again; send me the error text (it contains no secrets).
5. Check: **Table Editor** shows the tables `profiles`, `projects`, `versions`, `builds`, `build_events`, `credit_ledger`, `rate_limits`, `app_heartbeat`.

## 3. Sign-in settings in Supabase
1. **Authentication**, **Sign In / Providers**: make sure **Email** is on.
2. **Authentication**, **URL Configuration**: set **Site URL** to `https://beta.gethereo.com`.
3. Email confirmation (**Confirm email**): the built-in Supabase mail sender allows only a few emails per hour, so testing is painful. For the private beta test I recommend turning **Confirm email OFF**. Before any public launch it must be turned back ON with a proper email sender (this is in ROADMAP, Block 6). While it is off, anyone can create accounts with any email and get the 10 starter credits, so keep the beta link private.

## 4. Check on the live site
1. Open `https://beta.gethereo.com/api/health`. Expected: `{"app":"ok","db":"ok"}`. If `db` says `not_configured`, step 1 is not finished. If it says `error`, tell me.
2. Open `https://beta.gethereo.com`, tap **Log in**, create an account, create a project, open the credits chip (it should show 10).
3. Cloudflare, **gethereo-v2**, **Settings**, **Trigger Events**: the cron `0 6 */3 * *` should be listed.
4. After 3 days at most, Cloudflare **Logs** should show a line `keepalive ok`. A problem shows as `keepalive FAILED`.
