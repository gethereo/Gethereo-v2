import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { checkSlug } from '~/lib/slug'
import { createAdminClient } from './db/admin'
import { checkRateLimit } from './ratelimit'
import { requireUser } from './supabase'

const idInput = z.object({ projectId: z.string().uuid() })
const slugInput = idInput.extend({ slug: z.string().max(60) })

export type PublishState = { published: false } | { published: true; slug: string; publishedAt: string; updateAvailable: boolean }
type SlugCode = 'too_short' | 'too_long' | 'bad_chars' | 'reserved' | 'taken'

/** Is this address held by ANOTHER project? (The project's own site does not count, so it can keep its address.) */
async function takenByOther(admin: NonNullable<ReturnType<typeof createAdminClient>>, slug: string, projectId: string): Promise<boolean> {
  const { data } = await admin.from('sites').select('project_id').eq('slug', slug).maybeSingle()
  const row = data as { project_id: string } | null
  return Boolean(row && row.project_id !== projectId)
}

export const getPublishState = createServerFn({ method: 'GET' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }): Promise<PublishState> => {
    const { supabase } = await requireUser()
    const [site, project] = await Promise.all([
      supabase.from('sites').select('slug, version_id, published_at').eq('project_id', data.projectId).maybeSingle(),
      supabase.from('projects').select('current_version_id').eq('id', data.projectId).maybeSingle(),
    ])
    const s = site.data as { slug: string; version_id: string; published_at: string } | null
    if (site.error || !s) return { published: false }
    const current = (project.data as { current_version_id: string | null } | null)?.current_version_id
    return { published: true, slug: s.slug, publishedAt: s.published_at, updateAvailable: Boolean(current && current !== s.version_id) }
  })

export const checkSlugAvailable = createServerFn({ method: 'POST' })
  .validator((d: unknown) => slugInput.parse(d))
  .handler(async ({ data }): Promise<{ ok: true; slug: string } | { ok: false; code: SlugCode | 'rate_limited' | 'unavailable' }> => {
    const { supabase } = await requireUser()
    const checked = checkSlug(data.slug)
    if (!checked.ok) return checked
    const limit = await checkRateLimit(supabase, 'slugCheck')
    if (!limit.allowed) return { ok: false, code: 'rate_limited' }
    const admin = createAdminClient()
    if (!admin) return { ok: false, code: 'unavailable' }
    return (await takenByOther(admin, checked.slug, data.projectId)) ? { ok: false, code: 'taken' } : { ok: true, slug: checked.slug }
  })

export type PublishResult =
  | { ok: true; slug: string }
  | { ok: false; code: SlugCode | 'rate_limited' | 'not_found' | 'no_preview' | 'unavailable' | 'save_failed' }

/** Puts the project's CURRENT version online at the chosen address, or moves an existing site to the new version / address. */
export const publishSite = createServerFn({ method: 'POST' })
  .validator((d: unknown) => slugInput.parse(d))
  .handler(async ({ data }): Promise<PublishResult> => {
    const { supabase, userId } = await requireUser()
    const checked = checkSlug(data.slug)
    if (!checked.ok) return checked
    const limit = await checkRateLimit(supabase, 'publish')
    if (!limit.allowed) return { ok: false, code: 'rate_limited' }
    const admin = createAdminClient()
    if (!admin) return { ok: false, code: 'unavailable' }

    // only the owner's own project and its current version, read with the person's rights
    const { data: project } = await supabase.from('projects').select('id, current_version_id').eq('id', data.projectId).maybeSingle()
    const p = project as { id: string; current_version_id: string | null } | null
    if (!p) return { ok: false, code: 'not_found' }
    if (!p.current_version_id) return { ok: false, code: 'no_preview' }
    const { data: version } = await supabase.from('versions').select('id, preview_html').eq('id', p.current_version_id).maybeSingle()
    if (!(version as { preview_html: string | null } | null)?.preview_html) return { ok: false, code: 'no_preview' }

    if (await takenByOther(admin, checked.slug, p.id)) return { ok: false, code: 'taken' }
    const { data: existing } = await admin.from('sites').select('id').eq('project_id', p.id).maybeSingle()
    const { error } = existing
      ? await admin.from('sites').update({ slug: checked.slug, version_id: p.current_version_id }).eq('project_id', p.id)
      : await admin.from('sites').insert({ project_id: p.id, user_id: userId, slug: checked.slug, version_id: p.current_version_id })
    if (error) return { ok: false, code: error.code === '23505' ? 'taken' : 'save_failed' }
    return { ok: true, slug: checked.slug }
  })

export const unpublishSite = createServerFn({ method: 'POST' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const { supabase } = await requireUser()
    const { data: owned } = await supabase.from('sites').select('id').eq('project_id', data.projectId).maybeSingle()
    const admin = createAdminClient()
    if (!owned || !admin) return { ok: false }
    const { error } = await admin.from('sites').delete().eq('project_id', data.projectId)
    return { ok: !error }
  })
