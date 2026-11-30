import { createFileRoute } from '@tanstack/react-router'
import { isAiReady } from '~/server/builds/deps'
import { getEnv } from '~/server/env'
import { daytonaClient, isSandboxReady } from '~/server/sandbox/provider'
import { snapshotState } from '~/server/sandbox/snapshot'
import { runKeepalive } from '~/server/keepalive'

// Public status check: whether the database answers and whether the model and sandbox keys are set (yes or no only). No keys, no details.
export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const env = getEnv()
        const configured = Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY)
        const db = configured ? ((await runKeepalive(env)).ok ? 'ok' : 'error') : 'not_configured'
        // ?deep=1 also asks Daytona whether the ready-made build snapshot exists (one small request; yes/no style answer only)
        let snapshot: string | undefined
        if (new URL(request.url).searchParams.get('deep') === '1' && isSandboxReady(env)) {
          try {
            const client = daytonaClient(env)
            snapshot = client ? await snapshotState(client) : 'unavailable'
          } catch (err) {
            snapshot = `error:${(err as { code?: string })?.code ?? 'unknown'}`
          }
        }
        return Response.json(
          { app: 'ok', db, ai: isAiReady(env) ? 'configured' : 'missing', sandbox: isSandboxReady(env) ? 'configured' : 'missing', ...(snapshot ? { snapshot } : {}) },
          { status: db === 'error' ? 503 : 200, headers: { 'cache-control': 'no-store' } },
        )
      },
    },
  },
})
