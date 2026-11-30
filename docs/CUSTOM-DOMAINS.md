# Custom domains: design (not built)

Status: **not built, on purpose.** The project rules say custom domains are not rebuilt: v1 had a critical authorization finding. The Settings dialog only shows a "PRO / Soon" notice with a disabled field. This file fixes the rules for the day the owner says go. The pure checks already exist and are tested: `src/lib/domain.ts`.

## Rules (must hold before any code is written)
1. **Proof of control.** A domain is attached only after the person proves they control it with a DNS TXT record `_gethereo-challenge.<host>` = `gethereo-verify=<random token>`. The token is random, single use, stored hashed, and expires.
2. **One owner.** A host name belongs to exactly one project. Attaching a name that another project holds (or held and has not released) is refused. Releasing needs the same proof.
3. **Never ours.** No `gethereo.com` name and no `*.gethereo.com` name (the `*.gethereo.com/*` route belongs to the v1 Worker and is never touched), no IP address, no local name (`checkCustomDomain`).
4. **Separate routes.** A new, more specific route is added per domain method, never the wildcard. No DNS change of gethereo.com.
5. **Only the owner of the project** can start, verify or release (row level security + server check, with tests that user A cannot touch user B's domain).
6. **Rate limits** on verify attempts, and a cap on domains per project.

## Method (zero server cost)
Cloudflare for SaaS / custom hostnames in front of a static host for the published bundle, or a CNAME to a Pages project. The person adds two DNS records (the TXT proof and the CNAME). Certificates are issued by Cloudflare. No process of ours runs per request.

## Badge
Free published sites carry a small "Built with Gethereo" badge. It is removed automatically when a verified custom domain is attached. (Today the badge is shown on the preview in the workspace.)

## Not built yet, in order
verification table and RLS tests, TXT check service, attach and release endpoints, hostname routing, badge switch, plan check (Pro).


## Free addresses today
Published sites live at `beta.gethereo.com/s/<address>` (v2 owns that host). `<name>.gethereo.com` is not used: the `*.gethereo.com/*` route belongs to the v1 Worker, which may already use those names, and the rule is never to change it. Choosing a separate domain for v2 sites is an owner decision.
