import { describe, expect, it } from 'vitest'
import { validateEnvVars, withProjectEnv } from '../../src/lib/env-vars'

const conn = { url: 'https://abcdefghijklmnop.supabase.co', anonKey: 'k'.repeat(40) }
const files = [{ path: 'src/App.tsx', content: 'x' }, { path: '.env.example', content: 'VITE_SUPABASE_URL=\n' }]

describe('validateEnvVars', () => {
  it('accepts VITE_ names with plain values', () => expect(validateEnvVars([{ name: 'VITE_APP_NAME', value: 'Shop' }])).toEqual({ ok: true, vars: { VITE_APP_NAME: 'Shop' } }))
  it('refuses names that are not VITE_ names, so server-only names can never be set', () => {
    for (const name of ['APP_NAME', 'vite_x', 'VITE_', 'VITE_a', 'SUPABASE_SECRET_KEY', 'VITE_BAD NAME']) expect(validateEnvVars([{ name, value: 'x' }])).toEqual({ ok: false, code: 'bad_name' })
  })
  it('keeps the Supabase pair for the Supabase tab', () => expect(validateEnvVars([{ name: 'VITE_SUPABASE_URL', value: 'x' }])).toEqual({ ok: false, code: 'managed' }))
  it('refuses duplicates, multi-line values, huge values and too many variables', () => {
    expect(validateEnvVars([{ name: 'VITE_A1', value: 'x' }, { name: 'VITE_A1', value: 'y' }])).toEqual({ ok: false, code: 'duplicate' })
    expect(validateEnvVars([{ name: 'VITE_A1', value: 'a\nb' }])).toEqual({ ok: false, code: 'bad_value' })
    expect(validateEnvVars([{ name: 'VITE_A1', value: 'x'.repeat(501) }])).toEqual({ ok: false, code: 'bad_value' })
    expect(validateEnvVars(Array.from({ length: 21 }, (_, i) => ({ name: `VITE_V${i}`, value: 'x' })))).toEqual({ ok: false, code: 'too_many' })
  })
})

describe('withProjectEnv', () => {
  it('does nothing when there is nothing to add', () => expect(withProjectEnv(files, null, {}, { dotenv: true })).toBe(files))
  it('writes the Supabase pair and the variables into .env.example, and .env only for the zip', () => {
    const git = withProjectEnv(files, conn, { VITE_APP_NAME: 'Shop' }, { dotenv: false })
    expect(git.map((f) => f.path).sort()).toEqual(['.env.example', 'src/App.tsx'])
    const body = git.find((f) => f.path === '.env.example')!.content
    expect(body).toContain(`VITE_SUPABASE_URL=${conn.url}`)
    expect(body).toContain('VITE_APP_NAME=Shop')
    expect(withProjectEnv(files, null, { VITE_APP_NAME: 'Shop' }, { dotenv: true }).map((f) => f.path).sort()).toEqual(['.env', '.env.example', 'src/App.tsx'])
  })
})
