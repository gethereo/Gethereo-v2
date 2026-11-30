// The preview shows model-written code, so it runs in an iframe with an opaque origin (no same-origin
// permission): it cannot read our cookies, storage or page. This file builds the page that goes inside.

/** Some apps use localStorage, which throws inside an opaque-origin frame. A small in-memory stand-in keeps them working. */
const STORAGE_SHIM =
  '<script>(function(){function m(){var d={};return{getItem:function(k){return k in d?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}try{void window.localStorage}catch(e){Object.defineProperty(window,"localStorage",{value:m()});Object.defineProperty(window,"sessionStorage",{value:m()})}["pushState","replaceState"].forEach(function(n){var o=history[n];history[n]=function(){try{return o.apply(history,arguments)}catch(e){}}})})()</script>'

/**
 * No forms to other sites, no frames, no plugins. Network calls over https are allowed (apps may call their own backends).
 * Scripts: only the page's own inline code and the two hosts the in-browser preview loads its libraries from (pinned versions).
 */
export const PREVIEW_CSP =
  "default-src 'none'; script-src 'unsafe-inline' https://esm.sh https://cdn.jsdelivr.net; style-src 'unsafe-inline'; img-src data: blob: https:; font-src data: https:; media-src data: blob: https:; connect-src https:; form-action 'none'; base-uri 'none'; frame-src 'none'; object-src 'none'"

export const PREVIEW_SANDBOX = 'allow-scripts allow-forms allow-popups allow-modals'

/** Wraps a captured build page for the sandboxed frame (srcDoc). */
/** `public: true` for a published site: its visitors never see the debug error strip. */
export function buildSrcDoc(html: string, opts: { public?: boolean } = {}): string {
  const inject = `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}">${opts.public ? '<script>window.__GH_PUBLIC__=true</script>' : ''}${STORAGE_SHIM}`
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + inject)
  return `<!doctype html><html><head>${inject}</head><body>${html}</body></html>`
}

export type DeviceId = 'phone' | 'tablet' | 'desktop'
/** The screen width each device mode pretends to have (CSS pixels). The page is laid out at this width and scaled to fit. */
export const DEVICES: { id: DeviceId; width: number }[] = [
  { id: 'phone', width: 390 },
  { id: 'tablet', width: 820 },
  { id: 'desktop', width: 1280 },
]

/** Below this container width the preview is shown as it is (a real phone must not see a tiny, scaled page). */
export const NATIVE_BELOW = 640

/**
 * How to fit a page of `virtualWidth` into a container: lay it out at its own width and scale it down, so the
 * site looks like it does on a real screen of that size and never overflows the edges. Never scales up.
 */
export function previewFit(containerWidth: number, virtualWidth: number): { native: boolean; scale: number } {
  if (containerWidth <= 0 || containerWidth < NATIVE_BELOW) return { native: true, scale: 1 }
  return { native: false, scale: Math.min(1, containerWidth / virtualWidth) }
}

/**
 * Headers for the stand-alone preview page (opened in its own tab). The `sandbox` directive gives the page an opaque
 * origin, exactly like the frame in the workspace: it cannot read our cookies or storage even though it is served
 * from our domain. Never add allow-same-origin here.
 */
export function previewResponseHeaders(): Record<string, string> {
  return {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': `sandbox ${PREVIEW_SANDBOX}; ${PREVIEW_CSP}`,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'cache-control': 'private, no-store',
  }
}
