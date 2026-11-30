// Automatic accessibility audit (axe) of the main screens in light and dark. Needs the seeded fake server.
const { chromium, devices } = require('playwright')
const path = require('node:path')
const AXE = path.join(process.cwd(), 'node_modules/axe-core/axe.min.js')
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1 }

async function audit(p, name) {
  await p.addScriptTag({ path: AXE })
  const res = await p.evaluate(async () => {
    // eslint-disable-next-line no-undef
    const r = await axe.run(document, { resultTypes: ['violations'], runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } })
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' | ' + (n.failureSummary || '').split('\n').slice(0, 2).join(' ').slice(0, 160)) }))
  })
  const blocking = res.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  ok(blocking.length === 0, `${name}: no serious or critical accessibility problems`)
  for (const v of res) console.log(`  ${blocking.includes(v) ? 'BLOCK' : 'note '} [${v.impact}] ${v.id}: ${v.help}\n      ${v.nodes.join('\n      ')}`)
}

;(async () => {
  const b = await chromium.launch()
  const U = 'http://localhost:4173'
  for (const scheme of ['light', 'dark']) {
    const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'en-US', colorScheme: scheme, extraHTTPHeaders: { 'Accept-Language': 'en-US' } })
    const p = await ctx.newPage()
    await ctx.addCookies([{ name: 'gh_theme', value: scheme, url: 'http://localhost:4173' }])
    await p.goto(U + '/'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(400); await audit(p, `${scheme} landing`)
    await p.goto(U + '/pricing'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(400); await audit(p, `${scheme} pricing`)
    await p.goto(U + '/login'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(400); await audit(p, `${scheme} login`)
    await p.click('button.underline, [role=tab]:nth-child(2)'); await p.fill('#email', `ax-${scheme}@example.test`); await p.fill('#password', 'password123'); await p.click('button[type=submit]')
    await p.waitForURL('**/projects'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(400); await audit(p, `${scheme} home`)
    await p.fill('#new-idea', 'A booking site for a dog grooming shop'); await p.click('button[type=submit]')
    await p.waitForURL(/\/projects\/[0-9a-f-]{36}$/); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500); await audit(p, `${scheme} workspace chat`)
    await p.click('nav button:nth-child(2)'); await p.waitForSelector('iframe'); await p.waitForTimeout(400); await audit(p, `${scheme} workspace preview`)
    await p.click('nav button:nth-child(3)'); await p.waitForSelector('pre code'); await p.waitForTimeout(300); await audit(p, `${scheme} workspace code`)
    await p.goto(U + '/credits'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(300); await audit(p, `${scheme} credits`)
    await ctx.close()
  }
  await b.close()
})().catch((e) => { console.error('CRASH', e.message); process.exit(1) })
