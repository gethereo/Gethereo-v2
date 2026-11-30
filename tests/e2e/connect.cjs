// Connect your own Supabase project and push to GitHub, against a fake Supabase and a fake GitHub. Needs the seeded fake server.
const { chromium, devices } = require('playwright')
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1 }
const gh = async () => (await fetch('http://localhost:54396/__gh')).json()
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = (role) => `${b64({ alg: 'HS256' })}.${b64({ role, ref: 'abcdefghijklmnop' })}.${'s'.repeat(30)}`
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'en-US', extraHTTPHeaders: { 'Accept-Language': 'en-US' } })
  const p = await ctx.newPage(); const U = 'http://localhost:4173'
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)))
  await p.goto(U + '/login'); await p.click('[role=tab]:nth-child(2)'); await p.fill('#email', 'cn@example.test'); await p.fill('#password', 'password123'); await p.click('button[type=submit]')
  await p.waitForURL('**/projects'); await p.waitForLoadState('networkidle')
  await p.fill('#new-idea', 'A booking site for a dog grooming shop with prices'); await p.click('form button[type=submit]')
  await p.waitForURL(/\/projects\/[0-9a-f-]{36}$/); await p.waitForSelector('button[aria-label="Project actions"]')
  ok(await p.locator('button[aria-label="Connect Supabase"]').isHidden(), 'on a phone the two actions sit in one menu, not in the header')

  // Supabase: a secret key is refused and not kept
  await p.click('button[aria-label="Project actions"]'); await p.click('[role=menuitem]:has-text("Connect Supabase")'); await p.waitForSelector('#sb-url')
  await p.fill('#sb-url', 'https://abcdefghijklmnop.supabase.co'); await p.fill('#sb-key', jwt('service_role')); await p.click('dialog[open] button[type=submit]')
  await p.waitForSelector('dialog[open] [role=alert]'); ok((await p.textContent('dialog[open] [role=alert]')).includes('secret key'), 'a secret key is refused with a clear message')
  await p.fill('#sb-key', jwt('anon')); await p.click('dialog[open] button[type=submit]')
  await p.waitForSelector('dialog[open] [role=status]'); ok((await p.textContent('dialog[open]')).includes('abcdefghijklmnop.supabase.co'), 'the public key is accepted and the project shows as connected')
  await p.keyboard.press('Escape'); await p.waitForSelector('dialog[open]', { state: 'detached' })

  // GitHub: bad token first, then a good push
  await p.click('button[aria-label="Project actions"]'); await p.click('[role=menuitem]:has-text("Push to GitHub")'); await p.waitForSelector('#gh-token')
  ok((await p.inputValue('#gh-repo')).startsWith('a-booking-site'), 'the repository name is suggested from the project name')
  await p.fill('#gh-token', 'ghp_BAD' + 'x'.repeat(30)); await p.click('dialog[open] button[type=submit]')
  await p.waitForSelector('dialog[open] [role=alert]'); ok((await p.textContent('dialog[open] [role=alert]')).includes('did not accept'), 'a bad token gives a clear message')
  ok(Object.keys((await gh()).repos).length === 0, 'a bad token creates nothing on GitHub')
  await p.fill('#gh-token', 'ghp_' + 'a1B2'.repeat(9)); await p.click('dialog[open] button[type=submit]')
  await p.waitForSelector('dialog[open] a[href^="https://github.com/ada/"]'); ok(true, 'a good token pushes and shows the repository link')
  const g = await gh(); const repo = Object.values(g.repos)[0]
  ok(Object.keys(g.repos).length === 1 && repo.private === true, 'exactly one private repository was created')
  ok(repo.commits.length === 1 && repo.commits[0] === 'Initial commit from Gethereo', 'the code arrives as one initial commit')
  ok(repo.files.includes('src/App.tsx') && repo.files.includes('.env.example'), 'the files and the .env.example are in the repository')
  ok(repo.contents['.env.example'].includes('VITE_SUPABASE_URL=https://abcdefghijklmnop.supabase.co') && !repo.files.includes('.env'), 'the connected Supabase address is in .env.example, and no .env is pushed')
  ok(!(await p.content()).includes('a1B2a1B2a1B2'), 'the token is not left in the page after the push')
  ok(errs.length === 0, 'no page errors')
  await b.close()
})().catch((e) => { console.error('CRASH', e.message); process.exit(1) })
