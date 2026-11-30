import { createFileRoute } from '@tanstack/react-router'
import { isAiReady } from '~/server/builds/deps'
import { getEnv } from '~/server/env'
import { isSandboxReady } from '~/server/sandbox/provider'
import { runKeepalive } from '~/server/keepalive'

// Public status check: whether the database answers and whether the model and sandbox keys are set (yes or no only). No keys, no details.
export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () => {
        const env = getEnv()
        const configured = Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY)
        const db = configured ? ((await runKeepalive(env)).ok ? 'ok' : 'error') : 'not_configured'
        return Response.json(
          { app: 'ok', db, ai: isAiReady(env) ? 'configured' : 'missing', sandbox: isSandboxReady(env) ? 'configured' : 'missing' },
          { status: db === 'error' ? 503 : 200, headers: { 'cache-control': 'no-store' } },
        )
      },
    },
  },
})
