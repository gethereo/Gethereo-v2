/**
 * The page around a published site: the site itself in an isolated frame, and a thin strip under it with the
 * "Built with Gethereo" badge. The strip is its own row, so the badge can never cover the site's own bottom menu.
 * Everything that comes from a person (the title) is escaped. No script runs in this page.
 */
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

export const SITE_FRAME_SANDBOX = 'allow-scripts allow-forms allow-popups allow-modals'

export function buildSiteShell(o: { title: string; appSrc: string; badge: string; lang: string }): string {
  return `<!doctype html>
<html lang="${escape(o.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${escape(o.title)}</title>
<style>
html,body{height:100%;margin:0;background:#07080f}
body{display:flex;flex-direction:column;height:100dvh}
iframe{flex:1;min-height:0;width:100%;border:0;background:#fff}
footer{flex:none;display:flex;justify-content:flex-end;align-items:center;height:30px;padding:0 12px calc(env(safe-area-inset-bottom,0px));box-sizing:content-box;background:#07080f;border-top:1px solid rgba(255,255,255,.08)}
a{display:inline-flex;align-items:center;gap:6px;color:#9aa4b2;font:12px/1 system-ui,-apple-system,Segoe UI,sans-serif;text-decoration:none;opacity:.85}
a:hover{opacity:1}
i{width:6px;height:6px;border-radius:50%;background:#c9f23f;display:inline-block}
</style>
</head>
<body>
<iframe src="${escape(o.appSrc)}" title="${escape(o.title)}" sandbox="${SITE_FRAME_SANDBOX}" referrerpolicy="no-referrer"></iframe>
<footer><a href="/" target="_blank" rel="noopener noreferrer"><i></i>${escape(o.badge)}</a></footer>
</body>
</html>`
}

/** Headers of the page around the site. Only our own frame source is allowed, no scripts. */
export function siteShellHeaders(): Record<string, string> {
  return {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-src 'self'; base-uri 'none'; form-action 'none'",
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-robots-tag': 'noindex',
    'cache-control': 'public, max-age=60, s-maxage=300',
  }
}
