import { describe, expect, it } from 'vitest'
import { parseConnection, withSupabaseEnv } from '../../src/lib/supabase-connect'

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = (role: string) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role, iss: 'supabase', ref: 'abcdefghijklmnop' })}.${'s'.repeat(30)}`
const URL_OK = 'https://abcdefghijklmnop.supabase.co'

describe('parseConnection', () => {
  it('accepts a project address with a public anon key', () => {
    expect(parseConnection(URL_OK + '/', jwt('anon'))).toEqual({ ok: true, value: { url: URL_OK, anonKey: jwt('anon') } })
  })
  it('accepts a publishable key', () => {
    const k = 'sb_publishable_' + 'a'.repeat(24)
    expect(parseConnection(URL_OK, k)).toMatchObject({ ok: true })
  })
  it('refuses secret keys of both styles and never returns them', () => {
    expect(parseConnection(URL_OK, jwt('service_role'))).toEqual({ ok: false, code: 'secret_key' })
    expect(parseConnection(URL_OK, 'sb_secret_' + 'a'.repeat(24))).toEqual({ ok: false, code: 'secret_key' })
  })
  it('refuses wrong addresses', () => {
    for (const u of ['', 'abcdefghijklmnop.supabase.co', 'http://abcdefghijklmnop.supabase.co', 'https://evil.example/abcdefghijklmnop.supabase.co', 'https://abcdefghijklmnop.supabase.co.evil.test', URL_OK + '/rest/v1']) expect(parseConnection(u, jwt('anon'))).toEqual({ ok: false, code: 'bad_url' })
  })
  it('refuses malformed keys', () => {
    for (const k of ['', 'short', 'not a key at all with spaces and more than thirty characters', jwt('authenticated'), 'a.b.c']) expect(parseConnection(URL_OK, k)).toEqual({ ok: false, code: 'bad_key' })
  })
})

describe('withSupabaseEnv', () => {
  const conn = { url: URL_OK, anonKey: jwt('anon') }
  const files = [{ path: 'src/App.tsx', content: 'x' }, { path: '.env.example', content: 'VITE_SUPABASE_URL=\n' }]
  it('does nothing without a connection', () => expect(withSupabaseEnv(files, null, { dotenv: true })).toBe(files))
  it('fills .env.example, and adds .env only for the zip', () => {
    const git = withSupabaseEnv(files, conn, { dotenv: false })
    expect(git.map((f) => f.path).sort()).toEqual(['.env.example', 'src/App.tsx'])
    expect(git.find((f) => f.path === '.env.example')!.content).toContain(`VITE_SUPABASE_URL=${URL_OK}`)
    const zip = withSupabaseEnv(files, conn, { dotenv: true })
    expect(zip.map((f) => f.path).sort()).toEqual(['.env', '.env.example', 'src/App.tsx'])
  })
})
