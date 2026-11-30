import { env } from 'cloudflare:workers'

/** Names of the variables the Worker reads. Values live only in Cloudflare (or the git-ignored .dev.vars). */
export interface AppEnv {
  SUPABASE_URL?: string
  SUPABASE_ANON_KEY?: string
  /** Server-only. Acts as the service_role database role; used only in src/server/db/admin.ts. */
  SUPABASE_SECRET_KEY?: string
  /** Server-only. Used only by the Daytona provider. */
  DAYTONA_API_KEY?: string
  /** Server-only. Used only by src/server/ai/openrouter.ts. */
  OPENROUTER_API_KEY?: string
  /** Optional, not secret: override the model ids from src/server/config/models.ts. */
  /** Optional, not secret: "daytona" switches the remote Daytona sandbox on (default: the in-process preview build). */
  SANDBOX_PROVIDER?: string
  /** Optional, not secret: a Daytona snapshot name, or "default". */
  DAYTONA_SNAPSHOT?: string
  MODEL_ARCHITECT?: string
  MODEL_BUILDER?: string
  MODEL_WORKER?: string
  MODEL_CHAT?: string
  /** Optional, not secret: where model calls go. Only https (or localhost for tests) is accepted. */
  OPENROUTER_URL?: string
  /** Optional, not secret: GitHub API address. Only https (or localhost for tests) is accepted. */
  GITHUB_API_URL?: string
}

export function getEnv(): AppEnv {
  return env as unknown as AppEnv
}

/** Returns the Supabase settings, or null when they are not configured yet. */
export function getSupabaseConfig(source: AppEnv = getEnv()): { url: string; anonKey: string } | null {
  const url = source.SUPABASE_URL?.trim()
  const anonKey = source.SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey) return null
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') return null
  } catch {
    return null
  }
  return { url: url.replace(/\/+$/, ''), anonKey }
}

/** The model endpoint: the default, or an https/localhost override (used by the automated tests). */
export function getOpenRouterUrl(source: AppEnv = getEnv()): string | undefined {
  const raw = source.OPENROUTER_URL?.trim()
  if (!raw) return undefined
  try {
    const u = new URL(raw)
    if (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1') return raw
  } catch {
    /* ignore */
  }
  return undefined
}

/** The GitHub API address: the default, or an https/localhost override (used by the automated tests). */
export function getGithubApiUrl(source: AppEnv = getEnv()): string | undefined {
  const raw = source.GITHUB_API_URL?.trim()
  if (!raw) return undefined
  try {
    const u = new URL(raw)
    if (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1') return raw
  } catch {
    /* ignore */
  }
  return undefined
}
