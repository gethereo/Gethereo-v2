/**
 * The colours a built site is made of, read from its own stylesheet (the preview page carries it). The preview stage
 * is lit in those colours, so the room around a site glows like the site itself. Hex colours only; greys are ignored.
 */
function hsv(hex: string): { h: number; s: number; v: number } {
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d > 0) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s: max === 0 ? 0 : d / max, v: max }
}

export function extractPalette(html: string, max = 2): string[] {
  const css = [...html.matchAll(/<style[^>]*type="text\/tailwindcss"[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
  const found = [...new Set((css.match(/#[0-9a-fA-F]{6}\b/g) ?? []).map((h) => h.toLowerCase()))]
  const scored = found
    .map((hex) => ({ hex, ...hsv(hex) }))
    .filter((c) => c.s >= 0.35 && c.v >= 0.35)
    .sort((a, b) => b.s * b.v - a.s * a.v)
  const out: typeof scored = []
  for (const c of scored) {
    if (out.every((o) => Math.min(Math.abs(o.h - c.h), 360 - Math.abs(o.h - c.h)) > 40)) out.push(c)
    if (out.length >= max) break
  }
  return out.map((c) => c.hex)
}
