import { createServerClient } from '@supabase/ssr'
import { getCookies, setCookie } from '@tanstack/react-start/server'
import { getSupabaseConfig } from './env'

type CookieOptions = Parameters<typeof setCookie>[2]

/** Supabase client that acts as the signed-in user (cookies), so row level security always applies. */
export function createSupabase() {
  const config = getSupabaseConfig()
  if (!config) throw new Error('supabase_not_configured')
  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => Object.entries(getCookies()).map(([name, value]) => ({ name, value })),
      setAll: (list) => {
        // the sign-in stays for about 400 days (the longest a browser keeps a cookie) until the person signs out
        for (const { name, value, options } of list) setCookie(name, value, { ...(options as CookieOptions), secure: true, sameSite: 'lax', path: '/' })
      },
    },
  })
}

export class AuthRequiredError extends Error {
  constructor() {
    super('auth_required')
  }
}

/** For server functions that need a signed-in user. Returns the client and the verified user id. */
export async function requireUser() {
  const supabase = createSupabase()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) throw new AuthRequiredError()
  return { supabase, userId: data.user.id }
}
