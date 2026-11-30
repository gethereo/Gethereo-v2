import { createFileRoute } from '@tanstack/react-router'
import { buildSrcDoc, previewResponseHeaders } from '~/lib/preview'
import { requireUser } from '~/server/supabase'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// The captured build of one version as a page of its own. Only its owner can open it (row level security),
// and it is served with a sandbox policy so the model-written code can never reach our cookies or storage.
export const Route = createFileRoute('/preview/$id')({
  server: {
    handlers: {
      GET: async ({ params }: { params: { id: string } }) => {
        if (!UUID.test(params.id)) return new Response('Not found', { status: 404 })
        try {
          const { supabase } = await requireUser()
          const { data } = await supabase.from('versions').select('preview_html').eq('id', params.id).maybeSingle()
          const html = (data as { preview_html: string | null } | null)?.preview_html
          if (!html) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } })
          return new Response(buildSrcDoc(html), { headers: previewResponseHeaders() })
        } catch {
          return new Response('Sign in to open this preview', { status: 401, headers: { 'cache-control': 'no-store' } })
        }
      },
    },
  },
})
