import { createFileRoute } from '@tanstack/react-router'
import { isAiReady } from '~/server/builds/deps'
import { getEnv } from '~/server/env'
import { daytonaClient, isSandboxReady } from '~/server/sandbox/provider'
import { ensureBaseSnapshot, snapshotState } from '~/server/sandbox/snapshot'
import { scrubSecrets } from '~/server/scrub'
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
            // same idempotent step as the watchdog: creates the snapshot once when it is missing, and shows why if Daytona refuses
            if (client && snapshot === 'missing') snapshot = await ensureBaseSnapshot(client)
          } catch (err) {
            const e = err as { code?: string; status?: number; detail?: string }
            snapshot = scrubSecrets(`error:${e.code ?? 'unknown'}:${e.status ?? ''}:${(e.detail ?? '').replace(/\s+/g, ' ').slice(0, 160)}`)
          }
        }
        return Response.json(
          { app: 'ok', db, ai: isAiReady(env) ? 'configured' : 'missing', sandbox: isSandboxReady(env) ? (env.SANDBOX_PROVIDER?.trim().toLowerCase() === 'daytona' ? 'daytona' : 'browser') : 'missing', ...(snapshot ? { snapshot } : {}) },
          { status: db === 'error' ? 503 : 200, headers: { 'cache-control': 'no-store' } },
        )
      },
    },
  },
})
