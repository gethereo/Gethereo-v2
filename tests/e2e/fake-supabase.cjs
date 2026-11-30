// TEST ONLY: tiny in-memory stand-in for Supabase, used by tests/e2e. Never part of the app.
const http = require('http')
const stats = { builds: 0, aiCalls: 0, github: [] }; const messages = []
const users = new Map(); const sessions = new Map(); const projects = []; const ledger = []; const builds = []; const events = []; const versions = []
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
function mkSession(u) {
  const now = Math.floor(Date.now() / 1000)
  const tok = `${b64({alg:'HS256'})}.${b64({sub:u.id,exp:now+3600,role:'authenticated'})}.sig`
  sessions.set(tok, u.id)
  return { access_token: tok, refresh_token: 'r-' + tok.slice(-8), token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user: u }
}
const send = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)) }
function seed(p) {
  const t = (m) => new Date(Date.now() - m * 60000).toISOString()
  const failed = { id: crypto.randomUUID(), project_id: p.id, user_id: p.user_id, kind: 'create', mode: 'ai', prompt: p.idea, status: 'failed', step_index: 0, fix_round: 0, error_code: 'sandbox_rejected', estimated_credits: 2, reserved_credits: 2, charged_credits: 0, refunded_credits: 2, sandbox_seconds: 0, stop_requested: false, started_at: t(30), finished_at: t(30) }
  const ok = { id: crypto.randomUUID(), project_id: p.id, user_id: p.user_id, kind: 'create', mode: 'ai', prompt: p.idea, status: 'succeeded', step_index: 4, fix_round: 1, error_code: null, estimated_credits: 2, reserved_credits: 2, charged_credits: 2, refunded_credits: 0, sandbox_seconds: 142, stop_requested: false, started_at: t(10), finished_at: t(7) }
  builds.push(ok, failed)
  const ev = (type, payload) => events.push({ build_id: ok.id, seq: events.filter((e) => e.build_id === ok.id).length, type, payload, created_at: t(9) })
  ev('status', { status: 'planning' }); ev('status', { status: 'generating' }); ev('status', { status: 'building' })
  ev('check', { id: 'install', state: 'passed', ok: true, durationMs: 41200 })
  ev('check', { id: 'typecheck', state: 'failed', ok: false, durationMs: 6100, log: "src/App.tsx(12,7): error TS2322: Type 'string' is not assignable to type 'number'." })
  ev('fix', { round: 1, step: 'typecheck', state: 'running' }); ev('fix', { round: 1, step: 'typecheck', state: 'applied', changed: ['src/App.tsx'] })
  ev('check', { id: 'typecheck', state: 'passed', ok: true, durationMs: 5400 }); ev('check', { id: 'lint', state: 'passed', ok: true, durationMs: 7800 })
  ev('check', { id: 'build', state: 'passed', ok: true, durationMs: 12900 }); ev('check', { id: 'smoke', state: 'passed', ok: true, durationMs: 4200 })
  const files = [
    { path: 'index.html', content: '<!doctype html>\n<html lang="en">\n  <head><title>Paws & Co</title></head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/src/main.tsx"></script>\n  </body>\n</html>\n' },
    { path: 'src/App.tsx', content: "import { useState } from 'react'\nimport { PriceList } from './components/PriceList'\nimport { ContactForm } from './components/ContactForm'\n\nexport default function App() {\n  const [sent, setSent] = useState(false)\n  return (\n    <main className=\"mx-auto max-w-2xl px-6 py-10\">\n      <h1 className=\"text-3xl font-bold\">Paws & Co grooming</h1>\n      <PriceList />\n      <ContactForm onSent={() => setSent(true)} sent={sent} />\n    </main>\n  )\n}\n" },
    { path: 'src/components/PriceList.tsx', content: "export function PriceList() {\n  return <ul>{[['Bath', 25], ['Trim', 40]].map(([n, p]) => <li key={n}>{n}: {p}</li>)}</ul>\n}\n" },
    { path: 'src/components/ContactForm.tsx', content: "export function ContactForm({ onSent, sent }: { onSent: () => void; sent: boolean }) {\n  return <form onSubmit={(e) => { e.preventDefault(); onSent() }}>{sent ? 'Thanks!' : <button>Send</button>}</form>\n}\n" },
    { path: 'src/main.tsx', content: "import { createRoot } from 'react-dom/client'\nimport App from './App'\ncreateRoot(document.getElementById('root')!).render(<App />)\n" },
  ]
  const previewHtml = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Paws</title><style>body{margin:0;font-family:system-ui;background:#fff7ed;color:#431407}main{max-width:520px;margin:0 auto;padding:40px 24px}h1{font-size:34px;margin:0 0 6px}p{color:#9a3412}.card{background:#fff;border:1px solid #fed7aa;border-radius:16px;padding:16px 18px;margin-top:14px;display:flex;justify-content:space-between}button{margin-top:18px;background:#ea580c;color:#fff;border:0;border-radius:12px;padding:12px 18px;font-size:16px}</style></head><body><div id="root"><main><h1>Paws &amp; Co</h1><p>Dog grooming, by appointment</p><div class="card"><span>Bath</span><b>25</b></div><div class="card"><span>Trim</span><b>40</b></div><button>Book a visit</button></main></div></body></html>'
  const vid = crypto.randomUUID(); p.current_version_id = vid
  versions.push({ id: vid, project_id: p.id, number: 1, preview_html: previewHtml, summary: 'A booking page with a price list and a contact form.', created_at: t(7), files, files_manifest: files.map((f) => ({ path: f.path, size: f.content.length })) })
}
const eq = (url, key) => { const v = url.searchParams.get(key); return v && v.startsWith('eq.') ? v.slice(3) : null }
http.createServer((req, res) => {
  let raw = ''; req.on('data', (c) => raw += c); req.on('end', () => {
    const url = new URL(req.url, 'http://x'); const body = raw ? JSON.parse(raw) : {}
    const bearer = (req.headers.authorization || '').replace('Bearer ', '')
    const uid = sessions.get(bearer)
    console.log(req.method, url.pathname + url.search.slice(0, 60))
    if (url.pathname === '/auth/v1/signup') {
      if ([...users.values()].some((u) => u.email === body.email)) return send(res, 422, { code: 422, error_code: 'user_already_exists', msg: 'exists' })
      const u = { id: crypto.randomUUID(), email: body.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() }
      users.set(u.id, { ...u, password: body.password })
      ledger.push({ id: crypto.randomUUID(), user_id: u.id, entry_type: 'grant', credits: 10, reason: 'starter_credits', created_at: new Date().toISOString() })
      return send(res, 200, process.env.CONFIRM ? u : mkSession(u))
    }
    if (url.pathname === '/auth/v1/token') {
      const u = [...users.values()].find((x) => x.email === body.email && x.password === body.password)
      if (!u) return send(res, 400, { code: 400, error_code: 'invalid_credentials', msg: 'bad' })
      const { password, ...pub } = u; return send(res, 200, mkSession(pub))
    }
    if (url.pathname === '/auth/v1/user') { if (!uid) return send(res, 401, { code: 'bad_jwt' }); const { password, ...pub } = users.get(uid); return send(res, 200, pub) }
    if (url.pathname === '/auth/v1/logout') { sessions.delete(bearer); return send(res, 204) }
    if (url.pathname === '/rest/v1/app_heartbeat') return send(res, 200, [{ id: 1 }])
    const isAdmin = bearer === 'local-placeholder'
    if (url.pathname === '/__stats') return send(res, 200, stats)
    if (url.pathname === '/rest/v1/rpc/rate_limit_hit') return send(res, 200, [{ allowed: true, hits: 1, retry_after_seconds: 0 }])
    if (isAdmin && url.pathname === '/rest/v1/rpc/server_start_build') {
      const id = crypto.randomUUID(); stats.builds += 1
      builds.push({ id, project_id: body.p_project, user_id: body.p_user, kind: body.p_kind, mode: body.p_mode, prompt: body.p_prompt, status: 'queued', step_index: 0, fix_round: 0, error_code: null, estimated_credits: body.p_credits, reserved_credits: body.p_credits, charged_credits: 0, refunded_credits: 0, sandbox_seconds: 0, stop_requested: false, started_at: new Date().toISOString(), finished_at: null })
      return send(res, 200, id)
    }
    if (isAdmin && url.pathname === '/rest/v1/rpc/server_claim_build') return send(res, 200, [])
    if (url.pathname === '/rest/v1/messages') {
      if (isAdmin && req.method === 'POST') {
        const rows = (Array.isArray(body) ? body : [body]).map((m, i) => ({ id: crypto.randomUUID(), created_at: new Date(Date.now() + i).toISOString(), action: null, ...m }))
        messages.push(...rows); return send(res, 201, rows)
      }
      if (isAdmin && req.method === 'PATCH') { const id = eq(url, 'id'); const m = messages.find((x) => x.id === id); if (m) Object.assign(m, body); return send(res, 204) }
      if (!uid) return send(res, 401, { message: 'JWT required' })
      const pid = eq(url, 'project_id'), id = eq(url, 'id')
      const mine = messages.filter((m) => m.user_id === uid && (!pid || m.project_id === pid) && (!id || m.id === id))
      if (req.method === 'HEAD') { res.writeHead(200, { 'content-range': `0-0/${mine.length}` }); return res.end() }
      let out = mine.sort((a, b) => a.created_at.localeCompare(b.created_at))
      if ((url.searchParams.get('order') || '').includes('desc')) out = [...out].reverse()
      const lim = Number(url.searchParams.get('limit') || 0); if (lim) out = out.slice(0, lim)
      return send(res, 200, out)
    }
    if (isAdmin && url.pathname === '/rest/v1/projects' && req.method === 'PATCH') { const id = eq(url, 'id'); const p = projects.find((x) => x.id === id); if (p) Object.assign(p, body); return send(res, 204) }
    if (!uid) return send(res, 401, { message: 'JWT required' })
    if (url.pathname === '/rest/v1/projects') {
      if (req.method === 'POST') { const p = { id: crypto.randomUUID(), user_id: uid, name: body.name, idea: body.idea, status: 'active', created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; projects.push(p); if (process.env.FAKE_SEED) seed(p); return send(res, 201, p) }
      if (req.method === 'PATCH') { const id = (url.searchParams.get('id') || '').replace('eq.', ''); const p = projects.find((x) => x.id === id && (isAdmin || x.user_id === uid)); if (p) Object.assign(p, body); return send(res, 204) }
      if (req.method === 'HEAD') { res.writeHead(200, { 'content-range': `0-0/${projects.filter((p) => p.user_id === uid && p.status === 'active').length}` }); return res.end() }
      return send(res, 200, projects.filter((p) => p.user_id === uid && p.status === 'active'))
    }
    if (url.pathname === '/rest/v1/rpc/credit_balance') return send(res, 200, ledger.filter((l) => l.user_id === uid).reduce((s, l) => s + l.credits, 0))
    if (url.pathname === '/rest/v1/builds') { const pid = eq(url, 'project_id'), id = eq(url, 'id'); return send(res, 200, builds.filter((b) => b.user_id === uid && (!pid || b.project_id === pid) && (!id || b.id === id))) }
    if (url.pathname === '/rest/v1/build_events') { const bid = eq(url, 'build_id'); return send(res, 200, events.filter((e) => !bid || e.build_id === bid)) }
    if (url.pathname === '/rest/v1/versions') { const id = eq(url, 'id'), pid = eq(url, 'project_id'); return send(res, 200, versions.filter((v) => (!id || v.id === id) && (!pid || v.project_id === pid))) }
    if (url.pathname === '/rest/v1/admin_users') return send(res, 200, [])
    if (url.pathname === '/rest/v1/credit_ledger') return send(res, 200, ledger.filter((l) => l.user_id === uid))
    send(res, 404, { message: 'unknown ' + url.pathname })
  })
}).listen(54399, () => console.log('fake supabase on 54399'))

// Fake model server for the chat tests: "make ..." or "change ..." means a build request, anything else is a question.
http.createServer((req, res) => {
  let raw = ''; req.on('data', (c) => raw += c); req.on('end', () => {
    stats.aiCalls += 1
    let user = ''
    try { const b = JSON.parse(raw); user = (b.messages || []).map((m) => m.content).join('\n') } catch {}
    const msg = (user.match(/New message from the person:\n"""\n([\s\S]*?)\n"""/) || [])[1] || ''
    const wantsBuild = /\b(make|change|add)\b/i.test(msg)
    const isStart = /start screen of Gethereo/.test(user)
    const opening = /FIRST turn of the project/.test(user)
    const turn = opening
      ? { intent: 'chat', reply: 'Welcome! I understood your idea. What should come first?', options: ['Charts and analytics first', 'Start with the page layout'] }
      : isStart
      ? (/villa/i.test(msg) ? { reply: 'The design is clear. You can start the build.', brief: 'A luxury villa portfolio site with filters and a contact form' } : { reply: 'Hello! What would you like to build?', options: ['Luxury villa portfolio', 'Rental portal with a map'] })
      : wantsBuild
      ? { intent: 'build', reply: 'I can do that. Press the button when you are ready.', brief: 'Apply this request: ' + msg.slice(0, 200) }
      : { intent: 'chat', reply: 'Good question. The page will list prices and have a contact form.' }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(turn) } }], usage: { prompt_tokens: 300, completion_tokens: 60, cost: 0.0004 } }))
  })
}).listen(54398, () => console.log('fake model on 54398'))

// Fake GitHub API for the export test. A token that starts with ghp_BAD is rejected.
const gh = { repos: {} }
http.createServer((req, res) => {
  let raw = ''; req.on('data', (c) => raw += c); req.on('end', () => {
    const body = raw ? JSON.parse(raw) : {}; const path = new URL(req.url, 'http://x').pathname
    const out = (status, json) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(json)) }
    const auth = req.headers.authorization || ''
    if (auth.startsWith('Bearer ghp_BAD')) return out(401, { message: 'Bad credentials' })
    if (req.method === 'GET' && path === '/user') return out(200, { login: 'ada' })
    if (req.method === 'POST' && path === '/user/repos') { if (gh.repos[body.name]) return out(422, { message: 'name already exists on this account' }); gh.repos[body.name] = { private: body.private, files: [], commits: [] }; return out(201, { name: body.name, default_branch: 'main' }) }
    let m
    if ((m = path.match(/^\/repos\/ada\/([^/]+)\/git\/ref\/heads\/main$/))) return out(200, { object: { sha: 'init0' } })
    if ((m = path.match(/^\/repos\/ada\/([^/]+)\/git\/trees$/))) { gh.repos[m[1]].files = body.tree.map((t) => t.path); gh.repos[m[1]].contents = Object.fromEntries(body.tree.map((t) => [t.path, t.content])); return out(201, { sha: 'tree1' }) }
    if ((m = path.match(/^\/repos\/ada\/([^/]+)\/git\/commits$/))) { gh.repos[m[1]].commits.push(body.message); return out(201, { sha: 'commit1' }) }
    if ((m = path.match(/^\/repos\/ada\/([^/]+)\/git\/refs\/heads\/main$/))) { stats.github.push(m[1]); return out(200, {}) }
    out(404, { message: 'not found' })
  })
}).listen(54397, () => console.log('fake github on 54397'))
http.createServer((req, res) => { if (req.url === '/__gh') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(gh)) } else { res.writeHead(404); res.end() } }).listen(54396)
