// TEST ONLY: tiny in-memory stand-in for Supabase, used by tests/e2e. Never part of the app.
const http = require('http')
const users = new Map(); const sessions = new Map(); const projects = []; const ledger = []
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
function mkSession(u) {
  const now = Math.floor(Date.now() / 1000)
  const tok = `${b64({alg:'HS256'})}.${b64({sub:u.id,exp:now+3600,role:'authenticated'})}.sig`
  sessions.set(tok, u.id)
  return { access_token: tok, refresh_token: 'r-' + tok.slice(-8), token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user: u }
}
const send = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)) }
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
    if (!uid) return send(res, 401, { message: 'JWT required' })
    if (url.pathname === '/rest/v1/projects') {
      if (req.method === 'POST') { const p = { id: crypto.randomUUID(), user_id: uid, name: body.name, idea: body.idea, status: 'active', created_at: new Date().toISOString() }; projects.push(p); return send(res, 201, p) }
      if (req.method === 'PATCH') { const id = (url.searchParams.get('id') || '').replace('eq.', ''); const p = projects.find((x) => x.id === id && x.user_id === uid); if (p) p.status = body.status; return send(res, 204) }
      if (req.method === 'HEAD') { res.writeHead(200, { 'content-range': `0-0/${projects.filter((p) => p.user_id === uid && p.status === 'active').length}` }); return res.end() }
      return send(res, 200, projects.filter((p) => p.user_id === uid && p.status === 'active'))
    }
    if (url.pathname === '/rest/v1/rpc/credit_balance') return send(res, 200, ledger.filter((l) => l.user_id === uid).reduce((s, l) => s + l.credits, 0))
    if (url.pathname === '/rest/v1/builds' || url.pathname === '/rest/v1/build_events' || url.pathname === '/rest/v1/admin_users' || url.pathname === '/rest/v1/versions') return send(res, 200, [])
    if (url.pathname === '/rest/v1/credit_ledger') return send(res, 200, ledger.filter((l) => l.user_id === uid))
    send(res, 404, { message: 'unknown ' + url.pathname })
  })
}).listen(54399, () => console.log('fake supabase on 54399'))
