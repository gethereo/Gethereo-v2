import { createFileRoute } from '@tanstack/react-router'
import { checkSlug } from '~/lib/slug'
import { buildSiteShell, siteShellHeaders } from '~/lib/site-shell'
import { translate } from '~/i18n'
import { createAdminClient } from '~/server/db/admin'

// A published site: a thin page of ours around the site's own frame, with the "Built with Gethereo" strip under it.
// Public (no sign-in). Only a slug that exists and passes the address rules is looked up.
export const Route = createFileRoute('/s/$slug')({
  server: {
    handlers: {
      GET: async ({ params, request }: { params: { slug: string }; request: Request }) => {
        const checked = checkSlug(params.slug)
        const admin = createAdminClient()
        const notFound = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'public, max-age=30' } })
        if (!checked.ok || !admin) return notFound()
        const { data: site } = await admin.from('sites').select('project_id').eq('slug', checked.slug).maybeSingle()
        const s = site as { project_id: string } | null
        if (!s) return notFound()
        const { data: project } = await admin.from('projects').select('name').eq('id', s.project_id).maybeSingle()
        const lang = /^tr\b/i.test(request.headers.get('accept-language') ?? '') ? 'tr' : 'en'
        const html = buildSiteShell({
          title: (project as { name: string } | null)?.name ?? checked.slug,
          appSrc: `/site-frame/${checked.slug}`,
          badge: translate(lang, 'preview.badge'),
          lang,
        })
        return new Response(html, { headers: { ...siteShellHeaders(), vary: 'accept-language' } })
      },
    },
  },
})
