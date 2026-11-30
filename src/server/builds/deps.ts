import { createOpenRouter } from '../ai/openrouter'
import { resolveModel } from '../config/models'
import type { createAdminClient } from '../db/admin'
import { getOpenRouterUrl, type AppEnv } from '../env'
import { selectProvider } from '../sandbox/provider'
import { getScaffoldFiles } from '../templates/scaffold'
import type { AdvanceDeps } from './advance'
import { createSupabaseJobStore } from './supabase-store'

/** True when the server can call a model (the key is a Cloudflare Secret). */
export function isAiReady(env: AppEnv): boolean {
  return Boolean(env.OPENROUTER_API_KEY?.trim())
}

/** The model client and model names for chat (null when no key is set). */
export function createAi(env: AppEnv): { client: ReturnType<typeof createOpenRouter>; models: { planner: string; coder: string; fixer: string } } | null {
  const key = env.OPENROUTER_API_KEY?.trim()
  if (!key) return null
  return {
    client: createOpenRouter({ apiKey: key, url: getOpenRouterUrl(env) }),
    models: { planner: resolveModel('planner', env), coder: resolveModel('coder', env), fixer: resolveModel('fixer', env) },
  }
}

/** Everything the build runner needs, built the same way for the page and for the watchdog. */
export function buildAdvanceDeps(env: AppEnv, admin: NonNullable<ReturnType<typeof createAdminClient>>): AdvanceDeps {
  const key = env.OPENROUTER_API_KEY?.trim()
  return {
    provider: selectProvider(env),
    store: createSupabaseJobStore(admin),
    files: async (rec) => {
      const { data: p } = await admin.from('projects').select('name').eq('id', rec.projectId).maybeSingle()
      return getScaffoldFiles((p as { name?: string } | null)?.name ?? 'my-app')
    },
    ai: key
      ? {
          client: createOpenRouter({ apiKey: key, url: getOpenRouterUrl(env) }),
          models: { planner: resolveModel('planner', env), coder: resolveModel('coder', env), fixer: resolveModel('fixer', env) },
        }
      : undefined,
  }
}
