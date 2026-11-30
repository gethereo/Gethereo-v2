import handler from '@tanstack/react-start/server-entry'
import { runKeepalive } from '~/server/keepalive'
import type { AppEnv } from '~/server/env'

export default {
  fetch: handler.fetch,
  // Cloudflare Cron Trigger (see wrangler.jsonc). Keeps the free Supabase project awake.
  async scheduled(_controller: unknown, env: AppEnv, ctx: { waitUntil(p: Promise<unknown>): void }) {
    ctx.waitUntil(runKeepalive(env))
  },
}
