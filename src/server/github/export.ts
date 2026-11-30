import { LIMITS } from '../config/limits'

/**
 * Pushes the files of one version to a NEW repository in the person's own GitHub account, as one commit.
 * The token is used for these few calls only. It is never stored, logged or returned. Errors carry a code, never the token.
 * Uses the Git Data API with inline file contents, so the number of requests does not grow with the number of files.
 */
export type ExportFile = { path: string; content: string }
export type ExportResult =
  | { ok: true; url: string; owner: string; repo: string }
  | { ok: false; code: 'bad_token' | 'forbidden' | 'repo_exists' | 'too_large' | 'bad_files' | 'github_error'; status?: number }

type Fetch = typeof fetch
export type ExportOptions = {
  token: string
  repoName: string
  isPrivate: boolean
  description: string
  files: ExportFile[]
  baseUrl?: string
  fetchFn?: Fetch
  sleep?: (ms: number) => Promise<void>
}

export { REPO_NAME, TOKEN_SHAPE, repoNameFromProject } from '~/lib/repo-name'

export function validateFiles(files: ExportFile[]): 'ok' | 'too_large' | 'bad_files' {
  if (files.length === 0) return 'bad_files'
  if (files.length > LIMITS.output.maxFiles) return 'too_large'
  let total = 0
  for (const f of files) {
    if (!f.path || f.path.startsWith('/') || f.path.split('/').some((s) => s === '..' || s === '.git' || s === '') || /[\0\\]/.test(f.path)) return 'bad_files'
    total += f.content.length
    if (f.content.length > LIMITS.output.maxFileBytes) return 'too_large'
  }
  return total > LIMITS.output.maxTotalBytes ? 'too_large' : 'ok'
}

export async function pushToGithub(o: ExportOptions): Promise<ExportResult> {
  const check = validateFiles(o.files)
  if (check !== 'ok') return { ok: false, code: check }
  const base = (o.baseUrl ?? 'https://api.github.com').replace(/\/$/, '')
  const f = o.fetchFn ?? fetch
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const headers = { authorization: `Bearer ${o.token}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'x-github-api-version': '2022-11-28', 'user-agent': 'gethereo-export' }
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await f(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    let json: unknown = null
    try { json = await res.json() } catch { /* empty body */ }
    return { status: res.status, json: json as Record<string, unknown> | null }
  }
  const fail = (status: number): ExportResult => ({ ok: false, code: status === 401 ? 'bad_token' : status === 403 ? 'forbidden' : 'github_error', status })

  try {
    const me = await call('GET', '/user')
    if (me.status !== 200 || typeof me.json?.login !== 'string') return fail(me.status)
    const owner = me.json.login

    const created = await call('POST', '/user/repos', { name: o.repoName, description: o.description.slice(0, 300), private: o.isPrivate, auto_init: true })
    if (created.status === 422) return { ok: false, code: 'repo_exists', status: 422 }
    if (created.status !== 201 || typeof created.json?.name !== 'string') return fail(created.status)
    const repo = created.json.name
    const branch = typeof created.json.default_branch === 'string' ? created.json.default_branch : 'main'

    // the first commit of a new repository can take a moment to appear
    let sha: string | null = null
    for (let i = 0; i < 5 && !sha; i++) {
      const ref = await call('GET', `/repos/${owner}/${repo}/git/ref/heads/${branch}`)
      const obj = ref.json?.object as { sha?: unknown } | undefined
      if (ref.status === 200 && typeof obj?.sha === 'string') sha = obj.sha
      else if (ref.status === 404 || ref.status === 409) await sleep(700)
      else return fail(ref.status)
    }
    if (!sha) return { ok: false, code: 'github_error', status: 404 }

    const tree = await call('POST', `/repos/${owner}/${repo}/git/trees`, { tree: o.files.map((x) => ({ path: x.path, mode: '100644', type: 'blob', content: x.content })) })
    if (tree.status !== 201 || typeof tree.json?.sha !== 'string') return fail(tree.status)
    const commit = await call('POST', `/repos/${owner}/${repo}/git/commits`, { message: 'Initial commit from Gethereo', tree: tree.json.sha, parents: [sha] })
    if (commit.status !== 201 || typeof commit.json?.sha !== 'string') return fail(commit.status)
    const moved = await call('PATCH', `/repos/${owner}/${repo}/git/refs/heads/${branch}`, { sha: commit.json.sha, force: false })
    if (moved.status !== 200) return fail(moved.status)
    return { ok: true, url: `https://github.com/${owner}/${repo}`, owner, repo }
  } catch {
    return { ok: false, code: 'github_error' }
  }
}
