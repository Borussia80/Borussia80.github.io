// Teste de aplicação real das duas camadas (Chromium e servidor de dist/_headers).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { serve, monitorRequests } = require('./_e2e-base.cjs');
(async () => {
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  try {
    const policy = async path => {
      const r = await fetch(base + path);
      const header = r.headers.get('content-security-policy');
      assert.ok(header, 'Sem CSP: ' + path);
      return header;
    };
    const general = await policy('/');
    assert.match(general, /style-src 'self' 'unsafe-inline'/);
    assert.match(general, /script-src 'self' 'sha256-/);
    for (const route of ['/senhas','/senhas/','/senhas/index.html','/diceware','/diceware/','/diceware/index.html','/cripto/']) {
      const policies = (await policy(route)).split(',').map(s => s.trim());
      assert.equal(policies.length, 2, 'Duas camadas: ' + route);
      assert.ok(policies[1].includes("connect-src 'none'") && policies[1].includes("style-src 'self';") &&
        policies[1].includes("script-src 'self';"), route);
    }
    assert.match(await policy('/diceware/sw.js'), /connect-src 'self'/);
    // Positivo, inclusive instalação e uso offline real do Diceware.
    const ctx = await browser.newContext();
    const check = await monitorRequests(ctx, base);
    const page = await ctx.newPage();
    await page.goto(base + '/diceware/');
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, undefined, { timeout: 30000 });
    await page.reload();
    await page.locator('#genBtn').click();
    await page.waitForFunction(() => !document.querySelector('#genBtn').disabled && !document.querySelector('#copyBtn').disabled);
    const cache = await page.evaluate(async () => {
      const names = await caches.keys();
      const name = names.find(n => n.startsWith('diceware-pwa-v17'));
      const c = await caches.open(name);
      return {name, paths:(await c.keys()).map(r=>new URL(r.url).pathname)};
    });
    assert.ok(cache.name && cache.paths.includes('/diceware/app.js') && cache.paths.includes('/assets/quebec/theme-head.js'));
    await ctx.setOffline(true);
    await page.reload();
    await page.locator('#genBtn').click();
    await page.waitForFunction(() => !document.querySelector('#genBtn').disabled && !document.querySelector('#copyBtn').disabled);
    check();
    await ctx.close();

    // Negativo isolado: provar que o navegador bloqueia e emite eventos de CSP.
    const neg = await browser.newContext({serviceWorkers:'block'});
    const p = await neg.newPage();
    await p.goto(base + '/senhas/');
    const result = await p.evaluate(async () => {
      const violations = [];
      document.addEventListener('securitypolicyviolation', e => violations.push(e.effectiveDirective));
      const inline = document.createElement('script'); inline.textContent = 'window.__cspUnexpectedExecution = true'; document.head.append(inline);
      const style = document.createElement('style'); style.textContent = 'body{outline:7px solid red}'; document.head.append(style);
      let fetchBlocked = false;
      try { await fetch('/lib/senhas-core.js'); } catch { fetchBlocked = true; }
      await new Promise(resolve=>setTimeout(resolve,100));
      return {violations, executed:!!window.__cspUnexpectedExecution, fetchBlocked};
    });
    assert.equal(result.executed, false);
    assert.equal(result.fetchBlocked, true);
    for (const directive of ['script-src-elem','style-src-elem','connect-src']) assert.ok(result.violations.includes(directive), directive);
    await neg.close();
    console.log('CSP: duas camadas, bloqueios reais de script/estilo/fetch e Diceware offline sem violações inesperadas.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
