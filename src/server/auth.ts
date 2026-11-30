import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getSupabaseConfig } from './env'
import { createSupabase } from './supabase'

export type SessionInfo = {
  configured: boolean
  user: { id: string; email: string | null } | null
}

export type AuthCode =
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'weak_password'
  | 'email_taken'
  | 'rate_limited'
  | 'invalid_input'
  | 'not_configured'
  | 'unknown'

export type AuthResult = { ok: true; needsConfirmation?: boolean } | { ok: false; code: AuthCode }

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(72),
})

export const getSession = createServerFn({ method: 'GET' }).handler(async (): Promise<SessionInfo> => {
  if (!getSupabaseConfig()) return { configured: false, user: null }
  try {
    const { data } = await createSupabase().auth.getUser()
    return {
      configured: true,
      user: data.user ? { id: data.user.id, email: data.user.email ?? null } : null,
    }
  } catch {
    return { configured: true, user: null }
  }
})

function mapError(error: { code?: string; status?: number; message?: string }): AuthCode {
  switch (error.code) {
    case 'invalid_credentials':
      return 'invalid_credentials'
    case 'email_not_confirmed':
      return 'email_not_confirmed'
    case 'weak_password':
      return 'weak_password'
    case 'user_already_exists':
    case 'email_exists':
      return 'email_taken'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'rate_limited'
  }
  return error.status === 429 ? 'rate_limited' : 'unknown'
}

export const signIn = createServerFn({ method: 'POST' })
  .validator((d: unknown) => credentials.parse(d))
  .handler(async ({ data }): Promise<AuthResult> => {
    if (!getSupabaseConfig()) return { ok: false, code: 'not_configured' }
    const { error } = await createSupabase().auth.signInWithPassword(data)
    return error ? { ok: false, code: mapError(error) } : { ok: true }
  })

export const signUp = createServerFn({ method: 'POST' })
  .validator((d: unknown) => credentials.parse(d))
  .handler(async ({ data }): Promise<AuthResult> => {
    if (!getSupabaseConfig()) return { ok: false, code: 'not_configured' }
    const { data: res, error } = await createSupabase().auth.signUp(data)
    if (error) return { ok: false, code: mapError(error) }
    // With email confirmation on, there is no session yet. Same answer for existing and new emails.
    return { ok: true, needsConfirmation: !res.session }
  })

export const signOut = createServerFn({ method: 'POST' }).handler(async (): Promise<{ ok: true }> => {
  if (getSupabaseConfig()) await createSupabase().auth.signOut()
  return { ok: true }
})
