// Packs the production build (dist/) into ONE html file: scripts, styles and small assets are inlined.
// The app shows that file in a sandboxed frame, so a preview needs no running server.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'

const DIST = 'dist'
const MAX_BYTES = 1_500_000
const MIME = {
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
}

function walk(dir, base = '') {
  const out = []
  for (const name of readdirSync(dir)) {
    const rel = base ? `${base}/${name}` : name
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full, rel))
    else out.push(rel)
  }
  return out
}

function fail(message) {
  console.error('PREVIEW SKIPPED: ' + message)
  process.exit(2)
}

if (!existsSync(join(DIST, 'index.html'))) fail('no dist/index.html')
const files = walk(DIST)
let html = readFileSync(join(DIST, 'index.html'), 'utf8')
const local = (ref) => ref.startsWith('/') && !ref.startsWith('//') && files.includes(ref.slice(1).split('?')[0])
const text = (ref) => readFileSync(join(DIST, ref.slice(1).split('?')[0]), 'utf8')

html = html.replace(/<link[^>]*rel="modulepreload"[^>]*>/g, '')
html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (m, href) => (local(href) ? `<style>${text(href)}</style>` : m))
html = html.replace(/<script\b([^>]*?)\ssrc="([^"]+)"([^>]*)><\/script>/g, (m, a, src, b) => {
  if (!local(src)) return m
  const attrs = `${a}${b}`.replace(/\scrossorigin(="[^"]*")?/g, '')
  return `<script${attrs}>${text(src).replace(/<\/script/gi, '<\\/script')}</script>`
})

// Small images and fonts become data URIs, wherever the build mentions their path.
for (const rel of files) {
  const mime = MIME[extname(rel).toLowerCase()]
  if (!mime) continue
  const full = join(DIST, rel)
  if (statSync(full).size > 250_000) continue
  const uri = `data:${mime};base64,${readFileSync(full).toString('base64')}`
  html = html.split(`/${rel}`).join(uri)
}

if (/<(?:script|link)\b[^>]*(?:src|href)="\/(?!\/)[^"]*"/.test(html.replace(/<a\b[^>]*>/g, ''))) {
  // some asset could not be inlined; the preview would show a broken page
  const m = html.match(/<(?:script|link)\b[^>]*(?:src|href)="(\/(?!\/)[^"]*)"/)
  fail('asset not inlined: ' + (m ? m[1] : 'unknown'))
}
const bytes = Buffer.byteLength(html)
if (bytes > MAX_BYTES) fail(`too large (${bytes} bytes)`)
writeFileSync(join(DIST, 'preview.html'), html)
console.log(`PREVIEW OK ${bytes} bytes`)
