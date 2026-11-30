import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getEnv, getSupabaseConfig, type AppEnv } from '../env'

/**
 * Database client that uses the Supabase secret key (the service_role database role).
 * THE ONLY FILE that touches that key. What this role may do is limited by explicit grants in
 * supabase/migrations/0004_build_runner.sql, and every call goes through a named function or column.
 * Never import this from code that runs in the browser.
 */
export function createAdminClient(source: AppEnv = getEnv()): SupabaseClient | null {
  const config = getSupabaseConfig(source)
  const secret = source.SUPABASE_SECRET_KEY?.trim()
  if (!config || !secret) return null
  return createClient(config.url, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
