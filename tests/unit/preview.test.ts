import { describe, expect, it } from 'vitest'
import { DEVICES, PREVIEW_SANDBOX, buildSrcDoc } from '../../src/lib/preview'

describe('buildSrcDoc', () => {
  it('puts the security policy and the storage stand-in first inside <head>, keeping the page intact', () => {
    const page = '<!doctype html><html lang="en"><head><title>A</title></head><body><div id="root"></div></body></html>'
    const doc = buildSrcDoc(page)
    expect(doc.startsWith('<!doctype html>')).toBe(true)
    const head = doc.indexOf('<head>')
    expect(doc.indexOf('Content-Security-Policy')).toBeGreaterThan(head)
    expect(doc.indexOf('Content-Security-Policy')).toBeLessThan(doc.indexOf('<title>'))
    expect(doc).toContain('id="root"')
    expect(doc).toContain('localStorage')
  })
  it('works with a head that has attributes, and with a page that has no head', () => {
    expect(buildSrcDoc('<html><head data-x="1"><title>t</title></head><body></body></html>')).toMatch(/<head data-x="1"><meta http-equiv="Content-Security-Policy"/)
    const bare = buildSrcDoc('<div id="root"></div>')
    expect(bare).toContain('<head><meta http-equiv="Content-Security-Policy"')
    expect(bare).toContain('<body><div id="root"></div></body>')
  })
  it('the policy blocks other sites, frames, forms and plugins', () => {
    const doc = buildSrcDoc('<head></head>')
    for (const rule of ["default-src 'none'", "form-action 'none'", "frame-src 'none'", "object-src 'none'", "base-uri 'none'"]) expect(doc).toContain(rule)
    // scripts: our own inline code and exactly the two library hosts, never any other https source
    const scriptSrc = /script-src([^;]*)/.exec(doc)?.[1] ?? ''
    expect(scriptSrc.trim().split(/\s+/).sort()).toEqual(["'unsafe-inline'", 'https://cdn.jsdelivr.net', 'https://esm.sh'])
    expect(scriptSrc).not.toMatch(/https:(?!\/\/)/)
  })
  it('the frame never gets same-origin, top navigation or downloads', () => {
    expect(PREVIEW_SANDBOX).not.toContain('allow-same-origin')
    expect(PREVIEW_SANDBOX).not.toContain('allow-top-navigation')
    expect(PREVIEW_SANDBOX).not.toContain('allow-downloads')
    expect(PREVIEW_SANDBOX).toContain('allow-scripts')
  })
  it('offers phone, tablet and full width', () => {
    expect(DEVICES.map((d) => d.id)).toEqual(['phone', 'tablet', 'desktop'])
    expect(DEVICES[2]!.width).toBe(1280) // a desktop page is laid out at a real desktop width and scaled to fit
  })
})

import { previewResponseHeaders } from '../../src/lib/preview'
describe('stand-alone preview page headers', () => {
  const h = previewResponseHeaders()
  it('sandboxes the page without same-origin, so model-written code cannot reach our cookies or storage', () => {
    expect(h['content-security-policy']).toMatch(/^sandbox allow-scripts allow-forms allow-popups allow-modals;/)
    expect(h['content-security-policy']).not.toContain('allow-same-origin')
    expect(h['content-security-policy']).not.toContain('allow-top-navigation')
    expect(h['content-security-policy']).toContain("default-src 'none'")
  })
  it('is never cached or sniffed and sends no referrer', () => {
    expect(h['cache-control']).toBe('private, no-store')
    expect(h['x-content-type-options']).toBe('nosniff')
    expect(h['referrer-policy']).toBe('no-referrer')
  })
})

import { PREVIEW_CSP } from '../../src/lib/preview'
describe('images in the preview', () => {
  it('lets https pictures load (stock photos, the person\'s own storage) and nothing from other schemes except data and blob', () => {
    const img = PREVIEW_CSP.split(';').map((x) => x.trim()).find((x) => x.startsWith('img-src')) ?? ''
    expect(img).toContain('https:')
    expect(img).toContain('data:')
    expect(img).not.toContain('http:')
    expect(img).not.toContain('*')
  })
})

describe('published pages never show the debug strip', () => {
  it('marks a public document and keeps the strip logic quiet for origin errors', async () => {
    const { buildSrcDoc } = await import('../../src/lib/preview')
    expect(buildSrcDoc('<html><head></head><body></body></html>', { public: true })).toContain('__GH_PUBLIC__=true')
    expect(buildSrcDoc('<html><head></head><body></body></html>')).not.toContain('__GH_PUBLIC__')
  })
})
