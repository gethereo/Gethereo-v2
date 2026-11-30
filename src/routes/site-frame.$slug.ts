import { createFileRoute } from '@tanstack/react-router'
import { buildSrcDoc, previewResponseHeaders } from '~/lib/preview'
import { checkSlug } from '~/lib/slug'
import { createAdminClient } from '~/server/db/admin'

// The site itself. Served with a sandbox policy (an opaque origin, like the preview): the page is model-written code
// and must never reach our cookies or storage, even though it comes from our address.
export const Route = createFileRoute('/site-frame/$slug')({
  server: {
    handlers: {
      GET: async ({ params }: { params: { slug: string } }) => {
        const checked = checkSlug(params.slug)
        const admin = createAdminClient()
        const notFound = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'public, max-age=30' } })
        if (!checked.ok || !admin) return notFound()
        const { data: site } = await admin.from('sites').select('version_id').eq('slug', checked.slug).maybeSingle()
        const s = site as { version_id: string } | null
        if (!s) return notFound()
        const { data: version } = await admin.from('versions').select('preview_html').eq('id', s.version_id).maybeSingle()
        const html = (version as { preview_html: string | null } | null)?.preview_html
        if (!html) return notFound()
        return new Response(buildSrcDoc(html, { public: true }), { headers: { ...previewResponseHeaders(), 'cache-control': 'public, max-age=60, s-maxage=300' } })
      },
    },
  },
})
