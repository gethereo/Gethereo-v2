import { checkFileSet } from '../sandbox/paths'
import type { SandboxFile } from '../sandbox/types'

// The starter project every build begins with. It lives as real files in /templates/base-app
// so it can be installed, linted and built on its own (see tests/scaffold).
// Vite's glob skips dotfiles unless the pattern names them, so they are listed explicitly.
// Stylesheets are stored with a .tpl ending: loading a .css file as text gives an EMPTY string in Vite
// (it is processed instead of read), which silently produced projects without any styles.
const raw = import.meta.glob(['../../../templates/base-app/**/*', '../../../templates/base-app/.*'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const PREFIX = '../../../templates/base-app/'

export function getScaffoldFiles(projectName = 'my-app'): SandboxFile[] {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'my-app'
  const files = Object.entries(raw)
    .map(([key, content]) => ({ path: key.slice(PREFIX.length).replace(/\.tpl$/, ''), content }))
    .filter((f) => f.path !== 'package-lock.json')
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((f) => (f.path === 'package.json' ? { ...f, content: f.content.replace('"name": "my-app"', `"name": "${slug}"`) } : f))
  const check = checkFileSet(files)
  if (!check.ok) throw new Error(`scaffold_invalid:${check.reason}`)
  return files
}
