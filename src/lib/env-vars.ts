import type { Connection } from './supabase-connect'

/** Public build-time variables a person can set for a project. VITE_ variables are baked into the browser bundle, so they are public by nature. */
export const ENV_NAME = /^VITE_[A-Z][A-Z0-9_]{1,60}$/
export const MANAGED_NAMES = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'] as const
export const MAX_ENV_VARS = 20
export const MAX_ENV_VALUE = 500

export type EnvVar = { name: string; value: string }
export type EnvCheck = { ok: true; vars: Record<string, string> } | { ok: false; code: 'bad_name' | 'managed' | 'duplicate' | 'bad_value' | 'too_many' }

export function validateEnvVars(list: EnvVar[]): EnvCheck {
  if (list.length > MAX_ENV_VARS) return { ok: false, code: 'too_many' }
  const out: Record<string, string> = {}
  for (const { name, value } of list) {
    if (!ENV_NAME.test(name)) return { ok: false, code: 'bad_name' }
    if ((MANAGED_NAMES as readonly string[]).includes(name)) return { ok: false, code: 'managed' }
    if (name in out) return { ok: false, code: 'duplicate' }
    if (value.length > MAX_ENV_VALUE || /[\r\n\0]/.test(value)) return { ok: false, code: 'bad_value' }
    out[name] = value
  }
  return { ok: true, vars: out }
}

type F = { path: string; content: string }

/**
 * Adds the person's own settings to the exported files: .env.example always, and .env for the zip.
 * Everything in it is public by design (the Supabase address and public key, VITE_ variables).
 */
export function withProjectEnv(files: F[], conn: Connection | null, vars: Record<string, string>, opts: { dotenv: boolean }): F[] {
  const lines: string[] = []
  if (conn) lines.push(`VITE_SUPABASE_URL=${conn.url}`, `VITE_SUPABASE_ANON_KEY=${conn.anonKey}`)
  for (const [k, v] of Object.entries(vars)) lines.push(`${k}=${v}`)
  if (lines.length === 0) return files
  const body = `# Public values for this project (they end up in the browser). Never put a secret or service key here.\n${lines.join('\n')}\n`
  const out = files.filter((f) => f.path !== '.env.example' && (!opts.dotenv || f.path !== '.env'))
  out.push({ path: '.env.example', content: body })
  if (opts.dotenv) out.push({ path: '.env', content: body })
  return out
}
