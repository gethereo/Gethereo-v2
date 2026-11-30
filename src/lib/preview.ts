// The preview shows model-written code, so it runs in an iframe with an opaque origin (no same-origin
// permission): it cannot read our cookies, storage or page. This file builds the page that goes inside.

/** Some apps use localStorage, which throws inside an opaque-origin frame. A small in-memory stand-in keeps them working. */
const STORAGE_SHIM =
  '<script>(function(){function m(){var d={};return{getItem:function(k){return k in d?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}try{void window.localStorage}catch(e){Object.defineProperty(window,"localStorage",{value:m()});Object.defineProperty(window,"sessionStorage",{value:m()})}})()</script>'

/** No forms to other sites, no frames, no plugins. Network calls over https are allowed (apps may call their own backends). */
export const PREVIEW_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob: https:; font-src data: https:; media-src data: blob: https:; connect-src https:; form-action 'none'; base-uri 'none'; frame-src 'none'; object-src 'none'"

export const PREVIEW_SANDBOX = 'allow-scripts allow-forms allow-popups'

/** Wraps a captured build page for the sandboxed frame (srcDoc). */
export function buildSrcDoc(html: string): string {
  const inject = `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}">${STORAGE_SHIM}`
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + inject)
  return `<!doctype html><html><head>${inject}</head><body>${html}</body></html>`
}

export type DeviceId = 'phone' | 'tablet' | 'desktop'
export const DEVICES: { id: DeviceId; width: number | null }[] = [
  { id: 'phone', width: 390 },
  { id: 'tablet', width: 820 },
  { id: 'desktop', width: null },
]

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
