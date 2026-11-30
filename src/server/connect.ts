import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { validateEnvVars, withProjectEnv } from '~/lib/env-vars'
import { parseConnection, type Connection } from '~/lib/supabase-connect'
import { createAdminClient } from './db/admin'
import { getEnv, getGithubApiUrl } from './env'
import { pushToGithub, REPO_NAME, TOKEN_SHAPE } from './github/export'
import { checkRateLimit } from './ratelimit'
import { scrubSecrets } from './scrub'
import { requireUser } from './supabase'

const idInput = z.object({ projectId: z.string().uuid() })

type Db = Awaited<ReturnType<typeof requireUser>>['supabase']
/** The saved connection of one project, or null (also while the database change has not been applied yet). */
export async function loadConnection(supabase: Db, projectId: string): Promise<Connection | null> {
  const { data, error } = await supabase.from('projects').select('supabase_url, supabase_anon_key').eq('id', projectId).maybeSingle()
  const row = data as { supabase_url: string | null; supabase_anon_key: string | null } | null
  if (error || !row?.supabase_url || !row.supabase_anon_key) return null
  return { url: row.supabase_url, anonKey: row.supabase_anon_key }
}

/** The project's public build-time variables (empty while the database change is not applied). */
export async function loadEnvVars(supabase: Db, projectId: string): Promise<Record<string, string>> {
  const { data, error } = await supabase.from('projects').select('env_vars').eq('id', projectId).maybeSingle()
  const v = (data as { env_vars: unknown } | null)?.env_vars
  if (error || !v || typeof v !== 'object' || Array.isArray(v)) return {}
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => typeof x === 'string')) as Record<string, string>
}

/** Everything the exports add on top of the generated files: the Supabase connection and the variables. */
export async function exportFiles(supabase: Db, projectId: string, files: { path: string; content: string }[], dotenv: boolean) {
  const [conn, vars] = await Promise.all([loadConnection(supabase, projectId), loadEnvVars(supabase, projectId)])
  return withProjectEnv(files, conn, vars, { dotenv })
}

export const getEnvVars = createServerFn({ method: 'GET' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }): Promise<{ vars: { name: string; value: string }[] }> => {
    const { supabase } = await requireUser()
    return { vars: Object.entries(await loadEnvVars(supabase, data.projectId)).map(([name, value]) => ({ name, value })) }
  })

export type SaveEnvResult = { ok: true } | { ok: false; code: 'bad_name' | 'managed' | 'duplicate' | 'bad_value' | 'too_many' | 'looks_secret' | 'rate_limited' | 'not_found' | 'save_failed' }

export const saveEnvVars = createServerFn({ method: 'POST' })
  .validator((d: unknown) => idInput.extend({ vars: z.array(z.object({ name: z.string().max(80), value: z.string().max(600) })).max(30) }).parse(d))
  .handler(async ({ data }): Promise<SaveEnvResult> => {
    const { supabase } = await requireUser()
    const checked = validateEnvVars(data.vars)
    if (!checked.ok) return checked
    // a value that the secret scrubber would change looks like a key: refuse it, these values end up in the browser
    if (Object.values(checked.vars).some((v) => scrubSecrets(v) !== v)) return { ok: false, code: 'looks_secret' }
    const limit = await checkRateLimit(supabase, 'supabaseConnect')
    if (!limit.allowed) return { ok: false, code: 'rate_limited' }
    const { data: p } = await supabase.from('projects').select('id').eq('id', data.projectId).maybeSingle()
    const admin = createAdminClient()
    if (!p || !admin) return { ok: false, code: p ? 'save_failed' : 'not_found' }
    const { error } = await admin.from('projects').update({ env_vars: checked.vars }).eq('id', data.projectId)
    return error ? { ok: false, code: 'save_failed' } : { ok: true }
  })

export const getConnection = createServerFn({ method: 'GET' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }): Promise<{ supabaseUrl: string | null }> => {
    const { supabase } = await requireUser()
    return { supabaseUrl: (await loadConnection(supabase, data.projectId))?.url ?? null }
  })

export type SaveConnectionResult = { ok: true; url: string } | { ok: false; code: 'bad_url' | 'bad_key' | 'secret_key' | 'rate_limited' | 'not_found' | 'save_failed' }

export const saveSupabaseConnection = createServerFn({ method: 'POST' })
  .validator((d: unknown) => idInput.extend({ url: z.string().max(300), anonKey: z.string().max(2100) }).parse(d))
  .handler(async ({ data }): Promise<SaveConnectionResult> => {
    const { supabase } = await requireUser()
    const parsed = parseConnection(data.url, data.anonKey)
    if (!parsed.ok) return { ok: false, code: parsed.code }
    const limit = await checkRateLimit(supabase, 'supabaseConnect')
    if (!limit.allowed) return { ok: false, code: 'rate_limited' }
    const { data: p } = await supabase.from('projects').select('id').eq('id', data.projectId).maybeSingle()
    const admin = createAdminClient()
    if (!p || !admin) return { ok: false, code: p ? 'save_failed' : 'not_found' }
    const { error } = await admin.from('projects').update({ supabase_url: parsed.value.url, supabase_anon_key: parsed.value.anonKey }).eq('id', data.projectId)
    return error ? { ok: false, code: 'save_failed' } : { ok: true, url: parsed.value.url }
  })

export const clearSupabaseConnection = createServerFn({ method: 'POST' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const { supabase } = await requireUser()
    const { data: p } = await supabase.from('projects').select('id').eq('id', data.projectId).maybeSingle()
    const admin = createAdminClient()
    if (!p || !admin) return { ok: false }
    const { error } = await admin.from('projects').update({ supabase_url: null, supabase_anon_key: null }).eq('id', data.projectId)
    return { ok: !error }
  })

export type GithubExportResult =
  | { ok: true; url: string }
  | { ok: false; code: 'bad_token' | 'forbidden' | 'repo_exists' | 'too_large' | 'bad_files' | 'github_error' | 'bad_input' | 'rate_limited' | 'no_version' | 'not_found' }

/**
 * One-time push to a new repository in the person's own GitHub account. The token comes in the request body,
 * is used for the calls to GitHub and is then gone: not stored, not logged, not returned.
 */
export const exportToGithub = createServerFn({ method: 'POST' })
  .validator((d: unknown) =>
    idInput.extend({ token: z.string().max(300), repoName: z.string().max(120), isPrivate: z.boolean() }).parse(d),
  )
  .handler(async ({ data }): Promise<GithubExportResult> => {
    const { supabase } = await requireUser()
    const token = data.token.trim()
    if (!TOKEN_SHAPE.test(token) || !REPO_NAME.test(data.repoName)) return { ok: false, code: 'bad_input' }
    const limit = await checkRateLimit(supabase, 'githubExport')
    if (!limit.allowed) return { ok: false, code: 'rate_limited' }
    const { data: project } = await supabase.from('projects').select('id, name, idea, current_version_id').eq('id', data.projectId).maybeSingle()
    const p = project as { id: string; name: string; idea: string; current_version_id: string | null } | null
    if (!p) return { ok: false, code: 'not_found' }
    if (!p.current_version_id) return { ok: false, code: 'no_version' }
    const { data: v } = await supabase.from('versions').select('files').eq('id', p.current_version_id).maybeSingle()
    const raw = (v as { files: { path?: unknown; content?: unknown }[] | null } | null)?.files
    const files = (Array.isArray(raw) ? raw : []).filter((f): f is { path: string; content: string } => typeof f?.path === 'string' && typeof f?.content === 'string')
    const res = await pushToGithub({
      token,
      repoName: data.repoName,
      isPrivate: data.isPrivate,
      description: `${p.name} (made with Gethereo)`,
      files: await exportFiles(supabase, p.id, files, false),
      baseUrl: getGithubApiUrl(getEnv()),
    })
    return res.ok ? { ok: true, url: res.url } : { ok: false, code: res.code }
  })
