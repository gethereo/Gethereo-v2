# Deploying beta.gethereo.com (owner steps, phone friendly)

Rules: only the new Worker `gethereo-v2` is created. The `gethereo-sites` Worker, `gethereo.com` and every existing DNS record stay untouched.

1. Cloudflare dashboard -> Workers & Pages -> Create -> Import a repository (Workers Builds).
2. Choose GitHub repo `gethereo/Gethereo-v2`, branch `main`.
3. Worker name: `gethereo-v2` (must match wrangler.jsonc).
4. Build command: `npm run build`. Deploy command: `npx wrangler deploy`. Root directory: `/`.
5. Save and deploy. A `*.workers.dev` test link appears.
6. After the test link works: Worker `gethereo-v2` -> Settings -> Domains & Routes -> Add -> Custom domain -> `beta.gethereo.com`. This adds only the `beta` DNS record.

## Routing facts (owner confirmed, must not change)
- The route `*.gethereo.com/*` belongs to the `gethereo-sites` Worker and is **NEVER changed**.
- `beta.gethereo.com` is served by `gethereo-v2` through its own, more specific route (`beta.gethereo.com/*`) plus a Custom Domain. The wildcard route is left alone.
- If another subdomain is ever needed, use the same method: add a separate, more specific route for that one host first. Never touch the wildcard rule.
