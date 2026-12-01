import handler from '@tanstack/react-start/server-entry'
import { runKeepalive } from '~/server/keepalive'
import { runWatchdog } from '~/server/watchdog'
import type { AppEnv } from '~/server/env'

const KEEPALIVE_CRON = '0 6 */3 * *'

export default {
  fetch: handler.fetch,
  // Cloudflare Cron Triggers (see wrangler.jsonc):
  //  - every 3 days: keeps the free Supabase project awake
  //  - every minute: the build watchdog (drives on, finishes or refunds builds nobody is watching)
  async scheduled(controller: { cron?: string }, env: AppEnv, ctx: { waitUntil(p: Promise<unknown>): void }) {
    ctx.waitUntil(controller.cron === KEEPALIVE_CRON ? runKeepalive(env) : runWatchdog(env))
  },
}
