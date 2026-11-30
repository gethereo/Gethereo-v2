import { getSupabaseConfig, type AppEnv } from './env'

export interface KeepaliveResult {
  ok: boolean
  status: number | null
  ms: number
  reason?: string
}

/**
 * Keeps the free Supabase project from being paused for inactivity:
 * reads one row from the public app_heartbeat table. Never throws, never logs keys.
 * See docs/SUPABASE-KEEPALIVE.md (can be removed on the Pro plan).
 */
export async function runKeepalive(
  source: AppEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<KeepaliveResult> {
  const started = Date.now()
  const config = getSupabaseConfig(source)
  if (!config) {
    const result: KeepaliveResult = { ok: false, status: null, ms: 0, reason: 'supabase_not_configured' }
    console.error('keepalive FAILED', JSON.stringify(result))
    return result
  }
  try {
    const res = await fetchImpl(`${config.url}/rest/v1/app_heartbeat?select=id&limit=1`, {
      headers: { apikey: config.anonKey, Authorization: `Bearer ${config.anonKey}` },
      signal: AbortSignal.timeout(10_000),
    })
    const ms = Date.now() - started
    if (!res.ok) {
      const result: KeepaliveResult = { ok: false, status: res.status, ms, reason: `http_${res.status}` }
      console.error('keepalive FAILED', JSON.stringify(result))
      return result
    }
    const rows: unknown = await res.json()
    if (!Array.isArray(rows) || rows.length < 1) {
      const result: KeepaliveResult = { ok: false, status: res.status, ms, reason: 'heartbeat_row_missing' }
      console.error('keepalive FAILED', JSON.stringify(result))
      return result
    }
    const result: KeepaliveResult = { ok: true, status: res.status, ms }
    console.log('keepalive ok', JSON.stringify(result))
    return result
  } catch (err) {
    const reason = err instanceof Error && err.name === 'TimeoutError' ? 'timeout' : 'network_error'
    const result: KeepaliveResult = { ok: false, status: null, ms: Date.now() - started, reason }
    console.error('keepalive FAILED', JSON.stringify(result))
    return result
  }
}
