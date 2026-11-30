import { describe, expect, it } from 'vitest'
import { REPO_NAME, TOKEN_SHAPE, pushToGithub, repoNameFromProject, validateFiles } from '../../src/server/github/export'
import { scrubSecrets } from '../../src/server/scrub'

const TOKEN = 'ghp_' + 'a1B2'.repeat(9)
const files = [{ path: 'package.json', content: '{}' }, { path: 'src/App.tsx', content: 'export default 1' }]

type Call = { method: string; path: string; body: unknown; auth: string | null }
function fakeGithub(over: Record<string, { status: number; json?: unknown }> = {}) {
  const calls: Call[] = []
  const table: Record<string, { status: number; json?: unknown }> = {
    'GET /user': { status: 200, json: { login: 'ada' } },
    'POST /user/repos': { status: 201, json: { name: 'shop', default_branch: 'main' } },
    'GET /repos/ada/shop/git/ref/heads/main': { status: 200, json: { object: { sha: 'init1' } } },
    'POST /repos/ada/shop/git/trees': { status: 201, json: { sha: 'tree1' } },
    'POST /repos/ada/shop/git/commits': { status: 201, json: { sha: 'commit1' } },
    'PATCH /repos/ada/shop/git/refs/heads/main': { status: 200, json: {} },
    ...over,
  }
  const fetchFn = (async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname
    calls.push({ method: init.method ?? 'GET', path, body: init.body ? JSON.parse(String(init.body)) : undefined, auth: (init.headers as Record<string, string>).authorization ?? null })
    const r = table[`${init.method} ${path}`] ?? { status: 500 }
    return { status: r.status, json: async () => r.json ?? null } as Response
  }) as unknown as typeof fetch
  return { calls, fetchFn }
}
const run = (g: ReturnType<typeof fakeGithub>) => pushToGithub({ token: TOKEN, repoName: 'shop', isPrivate: true, description: 'd', files, baseUrl: 'http://gh.test', fetchFn: g.fetchFn, sleep: async () => {} })

describe('pushToGithub', () => {
  it('creates a private repo and pushes all files as ONE commit with the few expected calls', async () => {
    const g = fakeGithub()
    const r = await run(g)
    expect(r).toEqual({ ok: true, url: 'https://github.com/ada/shop', owner: 'ada', repo: 'shop' })
    expect(g.calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'GET /user', 'POST /user/repos', 'GET /repos/ada/shop/git/ref/heads/main', 'POST /repos/ada/shop/git/trees', 'POST /repos/ada/shop/git/commits', 'PATCH /repos/ada/shop/git/refs/heads/main',
    ])
    expect(g.calls[1]!.body).toMatchObject({ name: 'shop', private: true })
    expect((g.calls[3]!.body as { tree: unknown[] }).tree).toHaveLength(2)
    expect(g.calls[4]!.body).toMatchObject({ message: 'Initial commit from Gethereo', parents: ['init1'], tree: 'tree1' })
    expect(g.calls.every((c) => c.auth === `Bearer ${TOKEN}`)).toBe(true)
  })
  it('waits for the first commit to appear', async () => {
    let n = 0
    const g = fakeGithub()
    const inner = g.fetchFn
    const slow = (async (u: string, i: RequestInit) => (new URL(u).pathname.endsWith('/git/ref/heads/main') && n++ < 2 ? ({ status: 404, json: async () => null } as Response) : inner(u, i))) as unknown as typeof fetch
    expect((await pushToGithub({ token: TOKEN, repoName: 'shop', isPrivate: false, description: '', files, baseUrl: 'http://gh.test', fetchFn: slow, sleep: async () => {} })).ok).toBe(true)
  })
  it('maps a bad token, a missing permission and an existing name to clear codes, and stops there', async () => {
    const bad = fakeGithub({ 'GET /user': { status: 401 } })
    expect(await run(bad)).toMatchObject({ ok: false, code: 'bad_token' })
    expect(bad.calls).toHaveLength(1)
    expect(await run(fakeGithub({ 'POST /user/repos': { status: 403 } }))).toMatchObject({ ok: false, code: 'forbidden' })
    const exists = fakeGithub({ 'POST /user/repos': { status: 422, json: { message: 'name already exists' } } })
    expect(await run(exists)).toMatchObject({ ok: false, code: 'repo_exists' })
    expect(exists.calls.some((c) => c.path.includes('/git/'))).toBe(false)
  })
  it('never lets the token into a result', async () => {
    expect(JSON.stringify(await run(fakeGithub({ 'GET /user': { status: 401 } })))).not.toContain(TOKEN)
  })
})

describe('input checks', () => {
  it('rejects unsafe paths and oversized sets before any network call', () => {
    expect(validateFiles([])).toBe('bad_files')
    for (const p of ['../x', '/etc/passwd', 'a/../b', '.git/config', 'a//b', 'a\\b']) expect(validateFiles([{ path: p, content: '' }])).toBe('bad_files')
    expect(validateFiles(Array.from({ length: 81 }, (_, i) => ({ path: `f${i}.ts`, content: '' })))).toBe('too_large')
    expect(validateFiles([{ path: 'a.ts', content: 'x'.repeat(200_001) }])).toBe('too_large')
    expect(validateFiles(files)).toBe('ok')
  })
  it('checks repo names and token shape', () => {
    expect(REPO_NAME.test('my-shop_1.0')).toBe(true)
    for (const n of ['', 'a b', 'a/b', 'x'.repeat(101)]) expect(REPO_NAME.test(n)).toBe(false)
    expect(TOKEN_SHAPE.test(TOKEN)).toBe(true)
    expect(TOKEN_SHAPE.test('short')).toBe(false)
    expect(TOKEN_SHAPE.test('has space in it 12345678901234567890')).toBe(false)
  })
  it('makes a clean repo name from a project name', () => {
    expect(repoNameFromProject('Köpek kuaförü için randevu sitesi')).toBe('kopek-kuaforu-icin-randevu-sitesi')
    expect(repoNameFromProject('!!')).toBe('gethereo-project')
    expect(REPO_NAME.test(repoNameFromProject('A'.repeat(200)))).toBe(true)
  })
  it('scrubs GitHub tokens from logs', () => {
    const fine = 'github_pat_' + 'A1b2C3d4E5'.repeat(4)
    expect(scrubSecrets(`failed with ${TOKEN} and ${fine}`)).not.toMatch(/ghp_|github_pat_/)
  })
})
