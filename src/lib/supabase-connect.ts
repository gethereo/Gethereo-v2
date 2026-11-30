/**
 * Checks what a person pastes when they connect their OWN Supabase project: the project address and the PUBLIC
 * (anon / publishable) key. A secret key (service_role / sb_secret_) is refused and never stored.
 */
export type Connection = { url: string; anonKey: string }
export type ParseResult = { ok: true; value: Connection } | { ok: false; code: 'bad_url' | 'bad_key' | 'secret_key' }

const HOST = /^[a-z0-9]{10,30}\.supabase\.co$/

function jwtRole(key: string): string | null {
  const parts = key.split('.')
  if (parts.length !== 3 || !parts[1]) return null
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = typeof atob === 'function' ? atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)) : Buffer.from(b64, 'base64').toString('utf8')
    const role = (JSON.parse(json) as { role?: unknown }).role
    return typeof role === 'string' ? role : null
  } catch {
    return null
  }
}

export function parseConnection(urlInput: string, keyInput: string): ParseResult {
  let url: URL
  try {
    url = new URL(urlInput.trim())
  } catch {
    return { ok: false, code: 'bad_url' }
  }
  if (url.protocol !== 'https:' || !HOST.test(url.hostname) || (url.pathname !== '/' && url.pathname !== '')) return { ok: false, code: 'bad_url' }
  const key = keyInput.trim()
  if (/^sb_secret_/.test(key)) return { ok: false, code: 'secret_key' }
  if (/^sb_publishable_[A-Za-z0-9_-]{10,200}$/.test(key)) return { ok: true, value: { url: `https://${url.hostname}`, anonKey: key } }
  if (!/^[A-Za-z0-9._-]{30,2000}$/.test(key)) return { ok: false, code: 'bad_key' }
  const role = jwtRole(key)
  if (role === 'anon') return { ok: true, value: { url: `https://${url.hostname}`, anonKey: key } }
  if (role === 'service_role') return { ok: false, code: 'secret_key' }
  return { ok: false, code: 'bad_key' }
}
