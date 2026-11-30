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
  // onboarding: an idea typed on the landing page before signing in survives sign-up and opens its studio
  await p.goto(U + '/'); await p.waitForLoadState('networkidle'); await p.fill('#idea', 'A booking site for a dog grooming shop with prices and a contact form'); await p.click('form button[type=submit]')
  await p.waitForURL('**/login'); await p.click('[role=tab]:nth-child(2)'); await p.fill('#email', 'cn@example.test'); await p.fill('#password', 'password123'); await p.click('button[type=submit]')
  await p.waitForURL(/\/projects\/[0-9a-f-]{36}(\?.*)?$/); ok(true, 'an idea typed before signing in opens its studio right after sign-up')
  await p.waitForSelector('button[aria-label="Settings"]')
  ok(true, 'the workspace header has one Settings button')

  // Supabase: a secret key is refused and not kept
  await p.click('button[aria-label="Settings"]'); await p.waitForSelector('#settings-name'); ok((await p.locator('dialog[open] [role=tab]').count()) === 6, 'Settings has six tabs: General, GitHub, Supabase, Variables, Domain, Export')
  await p.click('[role=tab]:has-text("Supabase")'); await p.waitForSelector('#sb-url')
  await p.fill('#sb-url', 'https://abcdefghijklmnop.supabase.co'); await p.fill('#sb-key', jwt('service_role')); await p.click('dialog[open] button[type=submit]')
  await p.waitForSelector('dialog[open] [role=alert]'); ok((await p.textContent('dialog[open] [role=alert]')).includes('secret key'), 'a secret key is refused with a clear message')
  await p.fill('#sb-key', jwt('anon')); await p.click('dialog[open] button[type=submit]')
  await p.waitForSelector('dialog[open] [role=status]'); ok((await p.textContent('dialog[open]')).includes('abcdefghijklmnop.supabase.co'), 'the public key is accepted and the project shows as connected')
  
  // Variables: names are checked, secret-looking values are refused, good ones are saved
  await p.click('[role=tab]:has-text("Variables")'); await p.click('button:has-text("Add variable")')
  await p.fill('input[aria-label="Variable name"]', 'APP_NAME'); await p.fill('input[aria-label="Value"]', 'Shop'); await p.click('dialog[open] button[type=submit]')
  await p.waitForSelector('dialog[open] [role=alert]'); ok((await p.textContent('dialog[open] [role=alert]')).includes('VITE_'), 'a name without VITE_ is refused')
  await p.fill('input[aria-label="Variable name"]', 'VITE_API_KEY'); await p.fill('input[aria-label="Value"]', 'sk-or-v1-' + 'a'.repeat(30)); await p.click('dialog[open] button[type=submit]')
  await p.waitForFunction(() => document.querySelector('dialog[open] [role=alert]')?.textContent.includes('secret')); ok(true, 'a value that looks like a secret key is refused')
  await p.fill('input[aria-label="Variable name"]', 'VITE_APP_NAME'); await p.fill('input[aria-label="Value"]', 'Shop'); await p.click('dialog[open] button[type=submit]')
  await p.waitForSelector('dialog[open] [role=status]:has-text("Saved")'); ok(true, 'a public variable is saved')
  await p.click('[role=tab]:has-text("General")'); await p.fill('#settings-name', 'Studio One'); await p.click('dialog[open] form:has(#settings-name) button[type=submit]')
  await p.waitForSelector('h1:has-text("Studio One")'); ok(true, 'renaming in General updates the workspace title')
  await p.keyboard.press('Escape'); await p.waitForSelector('dialog[open]', { state: 'detached' })

  // GitHub: bad token first, then a good push
  await p.click('button[aria-label="Settings"]'); await p.click('[role=tab]:has-text("GitHub")'); await p.waitForSelector('#gh-token')
  ok((await p.inputValue('#gh-repo')).startsWith('studio-one'), 'the repository name is suggested from the project name')
  await p.fill('#gh-token', 'ghp_BAD' + 'x'.repeat(30)); await p.click('dialog[open] button[type=submit]')
  await p.waitForSelector('dialog[open] [role=alert]'); ok((await p.textContent('dialog[open] [role=alert]')).includes('did not accept'), 'a bad token gives a clear message')
  ok(Object.keys((await gh()).repos).length === 0, 'a bad token creates nothing on GitHub')
  await p.fill('#gh-token', 'ghp_' + 'a1B2'.repeat(9)); await p.click('dialog[open] button[type=submit]')
  await p.waitForSelector('dialog[open] a[href^="https://github.com/ada/"]'); ok(true, 'a good token pushes and shows the repository link')
  const g = await gh(); const repo = Object.values(g.repos)[0]
  ok(Object.keys(g.repos).length === 1 && repo.private === true, 'exactly one private repository was created')
  ok(repo.commits.length === 1 && repo.commits[0] === 'Initial commit from Gethereo', 'the code arrives as one initial commit')
  ok(repo.files.includes('src/App.tsx') && repo.files.includes('.env.example'), 'the files and the .env.example are in the repository')
  ok(repo.contents['.env.example'].includes('VITE_SUPABASE_URL=https://abcdefghijklmnop.supabase.co') && repo.contents['.env.example'].includes('VITE_APP_NAME=Shop') && !repo.files.includes('.env'), 'the Supabase address and the variable are in .env.example, and no .env is pushed')
  ok(!(await p.content()).includes('a1B2a1B2a1B2'), 'the token is not left in the page after the push')
  ok(errs.length === 0, 'no page errors')
  await b.close()
})().catch((e) => { console.error('CRASH', e.message); process.exit(1) })
