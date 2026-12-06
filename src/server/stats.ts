import { createServerFn } from '@tanstack/react-start'
import { createAdminClient } from './db/admin'

/** Two plain totals for the home page: successful builds and sites that are live. No names, no per-person data. */
export type PublicStats = { built: number; live: number } | null

export const getPublicStats = createServerFn({ method: 'GET' }).handler(async (): Promise<PublicStats> => {
  try {
    const admin = createAdminClient()
    if (!admin) return null
    const [b, s] = await Promise.all([
      admin.from('builds').select('id', { count: 'exact', head: true }).eq('status', 'succeeded'),
      admin.from('sites').select('id', { count: 'exact', head: true }),
    ])
    if (b.error || s.error) return null
    return { built: b.count ?? 0, live: s.count ?? 0 }
  } catch {
    return null
  }
})
