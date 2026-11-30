// The preview must show the real page AND stay isolated from our app. Needs the fake server seeded (FAKE_SEED=1).
const { chromium, devices } = require('playwright')
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1 }
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'en-US', extraHTTPHeaders: { 'Accept-Language': 'en-US' } })
  const p = await ctx.newPage(); const U = 'http://localhost:4173'
  await p.goto(U + '/login'); await p.click('[role=tab]:nth-child(2)'); await p.fill('#email', 'pv@example.test'); await p.fill('#password', 'password123'); await p.click('button[type=submit]')
  await p.waitForURL('**/projects'); await p.fill('#new-idea', 'A booking site for a dog grooming shop'); await p.click('button[type=submit]')
  await p.waitForURL(/\/projects\/[0-9a-f-]{36}(\?.*)?$/)
  await p.click('nav button:nth-child(2)'); await p.waitForSelector('iframe')
  const sandbox = await p.getAttribute('iframe', 'sandbox')
  ok(sandbox.includes('allow-scripts') && !sandbox.includes('allow-same-origin') && !sandbox.includes('allow-top-navigation'), 'preview frame is sandboxed without same-origin or top navigation')
  await p.waitForTimeout(500)
  const frame = p.frames().find((f) => f !== p.mainFrame())
  ok((await frame.textContent('h1')) === 'Paws & Co', 'the real built page is shown in the frame')
  const probe = await frame.evaluate(() => {
    const out = {}
    try { void parent.document.title; out.parent = 'LEAK' } catch { out.parent = 'blocked' }
    try { void document.cookie; out.cookie = 'LEAK' } catch { out.cookie = 'blocked' }
    try { localStorage.setItem('a', '1'); out.storage = localStorage.getItem('a') } catch { out.storage = 'broken' }
    return out
  })
  ok(probe.parent === 'blocked', 'code in the preview cannot read our page')
  ok(probe.cookie === 'blocked', 'code in the preview cannot read cookies')
  ok(probe.storage === '1', 'apps that use localStorage still work in the preview (in-memory stand-in)')
  const csp = await frame.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') || '')
  ok(csp.includes("default-src 'none'") && csp.includes("form-action 'none'"), 'the preview page carries a strict content security policy')
  await p.click('button[aria-label="Full screen"]'); ok((await p.locator('div.fixed.inset-0 iframe').count()) === 1, 'full screen keeps the same isolated frame')
  await p.keyboard.press('Escape'); ok((await p.locator('div.fixed.inset-0').count()) === 0, 'Escape leaves full screen')
  await p.click('nav button:nth-child(3)'); await p.waitForSelector('pre code'); ok(true, 'code tab opens')
  await b.close()
})().catch((e) => { console.error('CRASH', e.message); process.exit(1) })
