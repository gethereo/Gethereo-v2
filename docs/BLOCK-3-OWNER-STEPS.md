# Block 3: owner steps (phone friendly)

Nothing here needs a key typed into chat. Do the steps in this order.

## 1. Paste the two SQL files, in this order
For each file: GitHub, repo `gethereo/Gethereo-v2`, open the file, tap **Copy raw file**; Supabase, **SQL Editor**, **New query**, paste, **Run**. Expected: "Success. No rows returned". Run each **once**. If you see an error, do not run it again, send me the error text (it has no secrets).
1. `supabase/bundles/block-3.sql` (rate limiter). Skip it if you already ran it.
2. `supabase/bundles/block-3b.sql` (build runner: server functions, stop button, admin list).

Until step 1 and 2 are done, the project page shows "Builds are coming soon" and the 5-minute watchdog writes a harmless "watchdog FAILED" line in the Cloudflare logs. Nothing else is affected.

## 2. Make yourself the admin (one SQL line)
Supabase, **SQL Editor**, **New query**. Paste this, **change the email to the one you signed up with**, then **Run**:

```sql
insert into public.admin_users (user_id)
select id from auth.users where email = 'YOUR-EMAIL-HERE';
```
Expected: "Success. 1 row". (0 rows means the email is not exactly the one you signed up with.)

## 3. Run the real sandbox check (costs a fraction of a cent)
1. Open https://beta.gethereo.com/admin/sandbox (log in first).
2. Tap **Run quick check** (**Hızlı kontrolü çalıştır**). It creates one small sandbox, runs a command, writes and reads a file, deletes the sandbox and checks it is gone.
3. Send me what the page shows: every line (✓ or ✕ with milliseconds), "Sandbox deleted", the seconds and the estimated cost. A screenshot is fine. It contains no secrets.

## 4. Run a real starter build
1. Open a project, tap **Run starter build** (**Başlangıç build'ini çalıştır**). It costs 2 credits and is refunded automatically if it fails or you stop it.
2. Watch the progress list. The first install can take a minute or two.
3. When it ends, tap **Copy receipt** (**Makbuzu kopyala**) and paste it to me.

## 5. Look at the real Daytona bill
Daytona, **Dashboard**, **Spending** (https://app.daytona.io/dashboard/billing/spending), and **Wallet**. Tell me the total cost so far and the free credit left. Do not add a card and do not turn on automatic top-up.
