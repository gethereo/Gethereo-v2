// Screenshots only (no assertions): phone-sized, light and dark, EN and TR.
const { chromium, devices } = require('playwright')
const OUT = process.argv[2]
;(async () => {
  const b = await chromium.launch()
  for (const [scheme, lang] of [['light', 'tr-TR'], ['dark', 'en-US']]) {
    const ctx = await b.newContext({ ...devices['iPhone 13'], locale: lang, colorScheme: scheme, extraHTTPHeaders: { 'Accept-Language': lang } })
    const p = await ctx.newPage()
    await ctx.addCookies([{ name: 'gh_theme', value: scheme, url: 'http://localhost:4173' }])
    const U = 'http://localhost:4173'
    await p.goto(U + '/'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${scheme}-0-landing.png`, fullPage: true })
    await p.goto(U + '/login'); await p.fill('#email', `s-${scheme}@example.test`); await p.fill('#password', 'password123')
    await p.click('button:has-text("Hesap oluştur"), button[type=submit]').catch(() => {})
    // switch to sign-up mode
    await p.goto(U + '/login'); await p.click('[role=tab]:nth-child(2)'); await p.fill('#email', `s-${scheme}@example.test`); await p.fill('#password', 'password123'); await p.click('button[type=submit]')
    await p.waitForURL('**/projects')
    await p.fill('#new-idea', 'A booking site for my dog grooming shop with a price list and a contact form'); await p.click('button[type=submit]')
    await p.waitForURL(/\/projects\/[0-9a-f-]{36}$/); await p.waitForLoadState('networkidle')
    await p.screenshot({ path: `${OUT}/${scheme}-1-chat.png` })
    await p.click('nav button:nth-child(2)'); await p.waitForSelector('iframe'); await p.waitForTimeout(500)
    await p.screenshot({ path: `${OUT}/${scheme}-2-preview.png` })
    await p.click('nav button:nth-child(3)'); await p.waitForSelector('pre code'); await p.waitForLoadState('networkidle')
    await p.screenshot({ path: `${OUT}/${scheme}-3-code.png` })
    await p.goto(U + '/projects'); await p.waitForLoadState('networkidle'); await p.screenshot({ path: `${OUT}/${scheme}-4-projects.png`, fullPage: true })
    await p.goto(U + '/pricing'); await p.waitForLoadState('networkidle'); await p.screenshot({ path: `${OUT}/${scheme}-5-pricing.png`, fullPage: true })
    await ctx.close()
  }
  {
    const ctx = await b.newContext({ viewport: { width: 1360, height: 820 }, locale: 'en-US', colorScheme: 'dark', extraHTTPHeaders: { 'Accept-Language': 'en-US' } })
    const p = await ctx.newPage(); const U = 'http://localhost:4173'
    await p.goto(U + '/login'); await p.click('[role=tab]:nth-child(2)'); await p.fill('#email', 's-desktop@example.test'); await p.fill('#password', 'password123'); await p.click('button[type=submit]')
    await p.waitForURL('**/projects')
    await p.fill('#new-idea', 'A booking site for my dog grooming shop with a price list and a contact form'); await p.click('button[type=submit]')
    await p.waitForURL(/\/projects\/[0-9a-f-]{36}$/); await p.waitForSelector('iframe'); await p.waitForTimeout(600)
    await p.screenshot({ path: `${OUT}/desktop-1-workspace.png` })
    await p.click('[role=tab]:has-text("Code")'); await p.waitForSelector('pre code'); await p.waitForTimeout(300)
    await p.screenshot({ path: `${OUT}/desktop-2-code.png` })
    await ctx.close()
  }
  await b.close()
})().catch((e) => { console.error('CRASH', e.message); process.exit(1) })
