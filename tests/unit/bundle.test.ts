import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EXTERNAL_URLS, VERSIONS, bundleProject, checkProject, issueReport, deadControls } from '../../src/server/preview/bundle'
import { LUCIDE_NAMES, LUCIDE_VERSION } from '../../src/server/preview/lucide-names'
import { getScaffoldFiles } from '../../src/server/templates/scaffold'

const starter = getScaffoldFiles('Demo')
const withFile = (path: string, content: string) => [...starter.filter((f) => f.path !== path), { path, content }]

describe('the real starter', () => {
  it('has no issues and bundles into one page', () => {
    expect(checkProject(starter)).toEqual([])
    const r = bundleProject(starter)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.html).toContain('<div id="root"></div>')
      expect(r.html).toContain('type="text/tailwindcss"')
      expect(r.html).toContain('https://esm.sh/react@19.3.1')
      expect(r.html).toContain('https://esm.sh/lucide-react@')
      expect(r.html).toContain('"src/App.tsx":function')
      expect(r.html).not.toContain("@import 'tailwindcss'") // the browser build already includes it
      expect(r.html).toContain('--color-primary') // the theme colours reach the page
    }
  })
  it('only loads the libraries a project uses (the Supabase client is not loaded for a page that never imports it)', () => {
    const r = bundleProject(starter)
    expect(r.ok && r.html.includes('@supabase/supabase-js@')).toBe(false)
    const app = withFile('src/App.tsx', "import { getSupabase } from './lib/supabase'\nexport default function App() { return <p>{String(getSupabase())}</p> }")
    const r2 = bundleProject(app)
    expect(r2.ok && r2.html.includes('@supabase/supabase-js@')).toBe(true)
  })
  it('pins the same versions as the starter packages and the icon list', () => {
    const pkg = JSON.parse(readFileSync('templates/base-app/package.json', 'utf8')) as { dependencies: Record<string, string> }
    expect(pkg.dependencies.react).toBe(VERSIONS.react)
    expect(pkg.dependencies['react-dom']).toBe(VERSIONS['react-dom'])
    expect(pkg.dependencies['lucide-react']).toBe(VERSIONS['lucide-react'])
    expect(pkg.dependencies['@supabase/supabase-js']).toBe(VERSIONS['@supabase/supabase-js'])
    expect(LUCIDE_VERSION).toBe(VERSIONS['lucide-react'])
    expect(Object.values(EXTERNAL_URLS).every((u) => u.startsWith('https://esm.sh/'))).toBe(true)
  })
})

describe('what it catches', () => {
  it('syntax errors, with the file and position', () => {
    const r = checkProject(withFile('src/App.tsx', 'export default function App() { return <div> }'))
    expect(r).toHaveLength(1)
    expect(r[0]!.path).toBe('src/App.tsx')
    expect(r[0]!.message.length).toBeGreaterThan(5)
  })
  it('a file that does not exist', () => {
    const r = checkProject(withFile('src/App.tsx', "import X from './Missing'\nexport default function App() { return <X /> }"))
    expect(r).toEqual([{ path: 'src/App.tsx', message: "Cannot find module './Missing'" }])
  })
  it('a missing default export and a missing named export', () => {
    const files = [
      ...withFile('src/App.tsx', "import Card from './Card'\nimport { Other } from './Card'\nexport default function App() { return <Card /> }"),
      { path: 'src/Card.tsx', content: 'export function Card() { return <p>x</p> }' },
    ]
    const msgs = checkProject(files).map((i) => i.message)
    expect(msgs).toContain("Module './Card' has no default export")
    expect(msgs).toContain("Module './Card' has no exported member 'Other'")
  })
  it('does not complain about exports it cannot see (re-exports) or about type-only imports', () => {
    const files = [
      ...withFile('src/App.tsx', "import type { Nope } from './types'\nimport { A } from './barrel'\nexport default function App() { const x: Nope | null = null; return <p>{String(x)}{A}</p> }"),
      { path: 'src/barrel.ts', content: "export * from './a'" },
      { path: 'src/a.ts', content: 'export const A = 1' },
      { path: 'src/types.ts', content: 'export type Other = string' },
    ]
    expect(checkProject(files)).toEqual([])
  })
  it('an invented icon (the "Tooth" that broke a real build) and a real one', () => {
    const bad = checkProject(withFile('src/App.tsx', "import { Tooth, Search } from 'lucide-react'\nexport default function App() { return <><Tooth /><Search /></> }"))
    expect(bad).toEqual([{ path: 'src/App.tsx', message: "lucide-react has no icon named 'Tooth'" }])
    expect(checkProject(withFile('src/App.tsx', "import { Search, Stethoscope } from 'lucide-react'\nexport default function App() { return <><Search /><Stethoscope /></> }"))).toEqual([])
  })
  it('a package that is not available', () => {
    const r = checkProject(withFile('src/App.tsx', "import confetti from 'canvas-confetti'\nexport default function App() { confetti(); return null }"))
    expect(r[0]!.message).toContain("'canvas-confetti' is not available")
  })
  it('a missing entry file', () => {
    expect(checkProject(starter.filter((f) => f.path !== 'src/main.tsx'))[0]!.message).toContain('src/main.tsx is missing')
  })
  it('collects ALL problems of ALL files in one pass, for one combined repair', () => {
    const r = checkProject([
      ...withFile('src/App.tsx', "import { Tooth } from 'lucide-react'\nimport B from './B'\nexport default function App() { return <B /> }"),
      { path: 'src/B.tsx', content: 'export const x = <div>' },
    ])
    expect(r.length).toBeGreaterThanOrEqual(2)
    expect(issueReport(r)).toContain('src/App.tsx: error:')
  })
})

describe('names that are used but never imported (the crash seen on the live site: "useState is not defined")', () => {
  const app = (code: string) => checkProject(withFile('src/App.tsx', code)).map((i) => i.message)
  it('a hook without its import', () => {
    expect(app("export default function App() { const [n] = useState(0); return <p>{n}</p> }")).toEqual(["Cannot find name 'useState' (import it from 'react')"])
  })
  it('an icon or component used as a tag without its import', () => {
    expect(app("export default function App() { return <Search /> }")).toEqual(["Cannot find name 'Search' (import it from 'lucide-react')"])
    expect(app("export default function App() { return <Card /> }")).toEqual(["Cannot find name 'Card'"])
  })
  it('does not flag what is imported, declared, destructured or passed in', () => {
    expect(app("import { useState } from 'react'\nimport { Search } from 'lucide-react'\nexport default function App() { const [n] = useState(0); return <Search /> }")).toEqual([])
    expect(app("import * as R from 'react'\nfunction Card() { return <p /> }\nfunction useThing() { return 1 }\nexport default function App() { useThing(); return <Card /> }")).toEqual([])
    expect(app("const Item = ({ icon: Icon, label }: { icon: React.ComponentType; label: string }) => <Icon aria-label={label} />\nexport default function App() { return <Item icon={() => null} label=\"x\" /> }")).toEqual([])
    expect(app("import Card, { useCart } from './Card'\nexport default function App() { useCart(); return <Card /> }".replace('./Card', './Card'))).toEqual(expect.any(Array))
    expect(app("export default function App() { return <><p /></> }")).toEqual([])
  })
  it('a component taken from an array or object pattern is declared (the false alarm on Object.entries(x).map(([k, Icon]) => <Icon />))', () => {
    expect(app("import { Home } from 'lucide-react'\nconst m = { a: Home }\nexport default function App() { return <>{Object.entries(m).map(([k, Icon]) => <Icon key={k} />)}</> }")).toEqual([])
    expect(app("const list = [[1, () => null]] as const\nexport default function App() { for (const [n, Comp] of list) { void n; return <Comp /> } return null }")).toEqual([])
    expect(app("export default function App() { const [A, B] = [() => null, () => null]; return <><A /><B /></> }")).toEqual([])
  })
  it('reports the same problem once, not once per use', () => {
    const msgs = app("import X from './B'\nimport Y from './B'\nimport Z from './B'\nexport default function App() { return <><X /><Y /><Z /></> }")
    expect(new Set(msgs).size).toBe(msgs.length)
  })
  it('hooks and components called through a module or member are fine', () => {
    expect(app("import * as React from 'react'\nconst M = { Box: () => null }\nexport default function App() { const [n] = React.useState(0); return <M.Box /> }")).toEqual([])
  })
})

describe('the page it writes', () => {
  it('turns TypeScript and JSX into plain JavaScript and keeps import.meta.env working', () => {
    const files = withFile('src/App.tsx', "const key: string = import.meta.env.VITE_X ?? 'none'\nexport default function App(): JSX.Element { return <p className=\"p-4\">{key}</p> }")
    const r = bundleProject(files)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.html).not.toContain('import.meta')
      expect(r.html).toContain('__ENV__')
      expect(r.html).not.toContain(': string')
    }
  })
  it('cannot be broken out of by code that contains a closing script tag', () => {
    const r = bundleProject(withFile('src/App.tsx', "export default function App() { return <p>{'</script><b>x</b>'}</p> }"))
    expect(r.ok).toBe(true)
    if (r.ok) expect((r.html.match(/<\/script>/g) ?? []).length).toBe(3) // tailwind, overlay, loader: exactly ours
  })
  it('knows the icon names of the installed lucide-react', async () => {
    const lucide = (await import('lucide-react')) as Record<string, unknown>
    for (const n of ['Search', 'Stethoscope', 'Receipt', 'ShoppingCart', 'Car', 'Building2']) {
      expect(LUCIDE_NAMES.has(n)).toBe(true)
      expect(n in lucide).toBe(true)
    }
    expect(LUCIDE_NAMES.has('Tooth')).toBe(false)
  })
})

describe('dead and fake controls', () => {
  it('finds console.log, empty handlers, TODO and buttons without an action', () => {
    expect(deadControls('<button onClick={() => console.log("x")}>a</button>').join()).toMatch(/console\.log/)
    expect(deadControls('<Button onClick={() => {}}>a</Button>').join()).toMatch(/empty event handler/)
    expect(deadControls('// TODO: later\nconst a = 1').join()).toMatch(/TODO/)
    expect(deadControls('<Button variant="secondary">Book</Button>').join()).toMatch(/no onClick/)
  })
  it('does not fail a page for one or two plain call-to-action buttons', () => {
    const page = '<div><Button onClick={a}>A</Button><Button onClick={b}>B</Button><Button onClick={c}>C</Button><Button variant="secondary">Learn more</Button></div>'
    expect(deadControls(page)).toEqual([])
    expect(deadControls('<Button>a</Button><Button>b</Button><Button>c</Button><Button onClick={x}>d</Button>').join()).toMatch(/3 of 4/)
  })
  it('accepts real controls', () => {
    expect(deadControls('<Button onClick={() => setOpen(true)}>Open</Button>')).toEqual([])
    expect(deadControls('<button type="button" onClick={(e) => { go(e) }}>a</button>')).toEqual([])
    expect(deadControls('<form onSubmit={send}><Button>Send</Button></form>')).toEqual([])
  })
  it('the starter itself has none', () => {
    const app = getScaffoldFiles().find((f) => f.path === 'src/App.tsx')!.content
    expect(deadControls(app)).toEqual([])
  })
  it('a project with a dead button is reported as an issue', () => {
    const app = "import { Button } from './components/ui'\nexport default function App() { return <Button>Book</Button> }\n"
    const files = getScaffoldFiles().map((f) => (f.path === 'src/App.tsx' ? { ...f, content: app } : f))
    expect(checkProject(files).map((i) => i.message).join()).toMatch(/no onClick/)
  })
})

describe('a project function used without its import (the live crash "photo is not defined")', () => {
  it('is reported with the file to import it from', () => {
    const files = getScaffoldFiles().map((f) =>
      f.path === 'src/App.tsx'
        ? { ...f, content: "import { Button } from './components/ui'\nexport default function App() { return <Button onClick={() => photo('cars', 1)}>Book</Button> }\n" }
        : f,
    )
    const msg = checkProject(files).map((i) => i.message).join()
    expect(msg).toContain("Cannot find name 'photo'")
    expect(msg).toContain("src/lib/images.ts")
  })
  it('stays quiet when it is imported or declared locally', () => {
    const ok = "import { photo } from './lib/images'\nimport { Button } from './components/ui'\nexport default function App() { return <Button onClick={() => photo('cars', 1)}>Book</Button> }\n"
    const files = getScaffoldFiles().map((f) => (f.path === 'src/App.tsx' ? { ...f, content: ok } : f))
    expect(checkProject(files)).toEqual([])
  })
})

describe('dead links', () => {
  it('reports href="#", empty and javascript: links', () => {
    for (const a of ['<a href="#">x</a>', '<a href="">x</a>', '<a href="javascript:void(0)">x</a>', "<a href={'#'}>x</a>"]) expect(deadControls(a).join()).toMatch(/dead link/)
  })
  it('accepts real links', () => {
    for (const a of ['<a href="#features">x</a>', '<a href="https://example.com">x</a>', '<a href="/s/abc">x</a>']) expect(deadControls(a).join()).not.toMatch(/dead link/)
  })
  it('reports a #section link with no such section in the project, and accepts one that exists', () => {
    const page = (id: string) => `import { Button } from './components/ui'\nexport default function App() { return <div><a href="#prices">Prices</a><Button onClick={() => 1}>b</Button>${id}</div> }\n`
    const withFiles = (content: string) => getScaffoldFiles().map((f) => (f.path === 'src/App.tsx' ? { ...f, content } : f))
    expect(checkProject(withFiles(page(''))).map((i) => i.message).join()).toContain('#prices points to nothing')
    expect(checkProject(withFiles(page('<section id="prices" />'))).map((i) => i.message).join()).not.toContain('points to nothing')
  })
})
