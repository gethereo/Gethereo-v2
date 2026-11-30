import { createFileRoute } from '@tanstack/react-router'
import { getEnv } from '~/server/env'
import { runKeepalive } from '~/server/keepalive'

// Public status check: says only whether the database answers. No keys, no details.
export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () => {
        const env = getEnv()
        const configured = Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY)
        const db = configured ? ((await runKeepalive(env)).ok ? 'ok' : 'error') : 'not_configured'
        return Response.json(
          { app: 'ok', db },
          { status: db === 'error' ? 503 : 200, headers: { 'cache-control': 'no-store' } },
        )
      },
    },
  },
})
