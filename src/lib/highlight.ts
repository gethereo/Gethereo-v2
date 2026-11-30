// A small, dependency-free syntax colouring for the code view. It is not a parser: it only needs to
// colour comments, strings, numbers, keywords and tags well enough to read, and to never lose a character.
export type TokenKind = 'plain' | 'comment' | 'string' | 'keyword' | 'number' | 'tag' | 'punct'
export interface Token {
  text: string
  kind: TokenKind
}

const KEYWORDS = new Set((
  'import export from default const let var function return if else for while do switch case break continue new class extends ' +
  'interface type enum async await try catch finally throw typeof instanceof in of as null undefined true false void this static ' +
  'readonly public private protected implements satisfies keyof'
).split(' '))
const CSS_AT = /^@[a-z-]+/i

export type Lang = 'ts' | 'css' | 'html' | 'json' | 'plain'

export function langOf(path: string): Lang {
  const ext = path.split('.').pop()?.toLowerCase() ?? ''
  if (['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs'].includes(ext)) return 'ts'
  if (ext === 'css') return 'css'
  if (ext === 'html') return 'html'
  if (ext === 'json') return 'json'
  return 'plain'
}

function push(out: Token[], text: string, kind: TokenKind) {
  if (!text) return
  const last = out[out.length - 1]
  if (last && last.kind === kind) last.text += text
  else out.push({ text, kind })
}

/** Colours a whole file, returning one token list per line. Block comments may span lines. */
export function highlight(code: string, lang: Lang): Token[][] {
  const lines = code.split('\n')
  if (lang === 'plain') return lines.map((l) => (l ? [{ text: l, kind: 'plain' as const }] : []))
  let inBlock = false
  return lines.map((line) => {
    const out: Token[] = []
    let i = 0
    const n = line.length
    while (i < n) {
      if (inBlock) {
        const end = lang === 'html' ? line.indexOf('-->', i) : line.indexOf('*/', i)
        const stop = end < 0 ? n : end + (lang === 'html' ? 3 : 2)
        push(out, line.slice(i, stop), 'comment')
        i = stop
        if (end >= 0) inBlock = false
        continue
      }
      const rest = line.slice(i)
      const c = line[i]!
      if (lang !== 'json' && lang !== 'html' && rest.startsWith('//')) { push(out, rest, 'comment'); break }
      if (lang !== 'json' && lang !== 'html' && rest.startsWith('/*')) { push(out, '/*', 'comment'); i += 2; inBlock = true; continue }
      if (lang === 'html' && rest.startsWith('<!--')) { push(out, '<!--', 'comment'); i += 4; inBlock = true; continue }
      if (c === '"' || c === "'" || c === '`') {
        let j = i + 1
        while (j < n && line[j] !== c) j += line[j] === '\\' ? 2 : 1
        push(out, line.slice(i, Math.min(j + 1, n)), 'string')
        i = Math.min(j + 1, n)
        continue
      }
      if (/[0-9]/.test(c) && !/[A-Za-z_$]/.test(line[i - 1] ?? '')) {
        const m = rest.match(/^[0-9][0-9_.]*(?:e[+-]?[0-9]+)?/i)!
        push(out, m[0], 'number')
        i += m[0].length
        continue
      }
      if ((lang === 'ts' || lang === 'html') && c === '<') {
        const m = rest.match(/^<\/?[A-Za-z][\w.:-]*/)
        if (m) {
          push(out, '<', 'punct')
          if (m[0].startsWith('</')) { out[out.length - 1]!.text = '</'; push(out, m[0].slice(2), 'tag') } else push(out, m[0].slice(1), 'tag')
          i += m[0].length
          continue
        }
      }
      if (lang === 'css' && CSS_AT.test(rest)) {
        const m = rest.match(CSS_AT)!
        push(out, m[0], 'keyword')
        i += m[0].length
        continue
      }
      if (/[A-Za-z_$]/.test(c)) {
        const m = rest.match(/^[A-Za-z_$][\w$-]*/)!
        push(out, m[0], lang === 'ts' && KEYWORDS.has(m[0]) ? 'keyword' : 'plain')
        i += m[0].length
        continue
      }
      push(out, c, /[{}()[\];,.:=<>/+\-*&|!?]/.test(c) ? 'punct' : 'plain')
      i += 1
    }
    return out
  })
}
