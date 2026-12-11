// Teste de ponta a ponta de /hash-senha/ com Playwright (Chromium).
// Uso: npm install --no-save --no-package-lock playwright@1.63.0 && node tests/hash-senha.e2e.cjs
//      Sem internet: CDN_MIRROR=<node_modules com hash-wasm@4.13.0>. SCREENSHOT_DIR=pasta grava capturas.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { serve, mirrorCdn } = require('./_e2e-base.cjs');

const SHOTS = process.env.SCREENSHOT_DIR;
const LARGURAS = [1280, 860, 600, 375];

(async () => {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const erros = [];
  async function abrir(opts = {}) {
    const ctx = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], ...opts });
    await mirrorCdn(ctx);
    const page = await ctx.newPage();
    page.on('pageerror', e => erros.push(`pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') erros.push(`console: ${m.text()}`); });
    await page.goto(base + '/hash-senha/');
    await page.waitForSelector('html[data-hs-pronto="1"]');
    return { ctx, page };
  }
  const status = (page, id) => page.locator(`#status-${id}`);
  async function gerar(page) {
    await page.click('#gerar');
    await page.waitForFunction(() => /Hash gerado|bcrypt usou/.test(document.getElementById('status-gerar').textContent), null, { timeout: 30000 });
    return (await page.locator('#hash').innerText()).trim();
  }
  async function conferir(page, senha, pepper = '') {
    await page.fill('#c-senha', senha);
    await page.fill('#c-pepper', pepper);
    await page.click('#conferir');
    await page.waitForFunction(() => /^(Confere|Não confere)/.test(document.getElementById('status-conferir').textContent), null, { timeout: 30000 });
    return (await status(page, 'conferir').innerText()).startsWith('Confere');
  }

  try {
    let { ctx, page } = await abrir();

    // 1. Padrão: Argon2id com parâmetros OWASP; senha vazia é recusada.
    await page.click('#gerar');
    assert.match(await status(page, 'gerar').innerText(), /Digite a senha/);
    assert.equal(await page.locator('#algoritmos [aria-pressed="true"]').getAttribute('data-alg'), 'argon2id');
    assert.match(await page.locator('#param-resumo').innerText(), /padrão OWASP · 19 MiB · 2 iterações/);
    await page.fill('#senha', 'correto cavalo bateria grampo');
    const h1 = await gerar(page);
    assert.match(h1, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/);
    assert.match(await page.locator('#r-salt').innerText(), /^[0-9a-f]{32} \(128 bits\)$/);
    assert.equal(await page.locator('#r-pepper').innerText(), 'não');
    // Salt novo a cada hash: mesma senha, hash diferente.
    const h2 = await gerar(page);
    assert.notEqual(h1, h2);

    // 2. Copiar e levar para a conferência.
    await page.click('#copiar');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), h2);
    await page.click('#levar');
    assert.equal(await page.inputValue('#c-hash'), h2);
    assert.match(await page.locator('#c-detectado').innerText(), /Detectado: Argon2id, 19 MiB/);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'c-senha');
    assert.equal(await conferir(page, 'correto cavalo bateria grampo'), true);
    assert.equal(await conferir(page, 'correto cavalo bateria grampa'), false);

    // 3. Cada algoritmo, com pepper: confere só com o mesmo pepper.
    await page.click('#pepper-box summary');
    await page.click('#novo-pepper');
    const pepper = await page.inputValue('#pepper');
    assert.match(pepper, /^[A-Za-z0-9+/]{43}$/);
    assert.equal(await page.locator('#pepper-resumo').innerText(), 'com pepper');
    const formatos = { argon2id: /^\$argon2id\$/, scrypt: /^\$scrypt\$ln=17,r=8,p=1\$/, bcrypt: /^\$2b\$12\$/, pbkdf2: /^\$pbkdf2-sha256\$i=600000,l=32\$/ };
    for (const [alg, re] of Object.entries(formatos)) {
      await page.click(`#algoritmos [data-alg="${alg}"]`);
      const h = await gerar(page);
      assert.match(h, re, alg);
      assert.match(await page.locator('#r-pepper').innerText(), /^sim/);
      await page.click('#levar');
      assert.equal(await conferir(page, 'correto cavalo bateria grampo', pepper), true, `${alg} com pepper`);
      assert.equal(await conferir(page, 'correto cavalo bateria grampo', ''), false, `${alg} sem pepper`);
    }
    assert.equal(await page.locator('#salt-bytes').isDisabled(), false, 'salt volta a ser escolhível fora do bcrypt');

    // 4. Parâmetros abaixo do OWASP mostram aviso; inválidos bloqueiam; restaurar volta ao padrão.
    await page.click('#algoritmos [data-alg="pbkdf2"]');
    await page.click('#parametros summary');
    await page.fill('#k-i', '100000');
    assert.equal(await page.locator('#avisos').isVisible(), true);
    assert.match(await page.locator('#avisos').innerText(), /600\.000/);
    await page.fill('#k-i', '10');
    await page.click('#gerar');
    assert.match(await status(page, 'gerar').innerText(), /entre 1\.000 e 10\.000\.000/);
    await page.click('#restaurar');
    assert.equal(await page.inputValue('#k-i'), '600000');
    assert.equal(await page.locator('#avisos').isVisible(), false);
    await page.click('#algoritmos [data-alg="bcrypt"]');
    assert.equal(await page.locator('#salt-bytes').isDisabled(), true);
    assert.equal(await page.locator('#salt-ajuda').isVisible(), true);

    // 5. Escolhas ficam salvas entre visitas (algoritmo e parâmetros; nunca a senha ou o pepper).
    await page.fill('#b-custo', '11');
    await page.reload(); await page.waitForSelector('html[data-hs-pronto="1"]');
    assert.equal(await page.locator('#algoritmos [aria-pressed="true"]').getAttribute('data-alg'), 'bcrypt');
    assert.equal(await page.inputValue('#b-custo'), '11');
    assert.equal(await page.inputValue('#senha'), '');
    assert.equal(await page.inputValue('#pepper'), '');
    const salvo = await page.evaluate(() => localStorage.getItem('qb-hash-senha'));
    assert.ok(!salvo.includes('cavalo') && !salvo.includes(pepper), 'senha e pepper não vão para o localStorage');

    // 6. Hash colado inválido ou de outro algoritmo.
    await page.fill('#c-hash', '$argon2i$v=19$m=4096,t=3,p=1$c2FsdHNhbHQ$aGFzaA');
    assert.match(await page.locator('#c-detectado').innerText(), /só Argon2id/);
    await page.fill('#c-senha', 'x'); await page.click('#conferir');
    assert.match(await status(page, 'conferir').innerText(), /só Argon2id/);
    // Vetor de referência do bcrypt (OpenBSD).
    await page.fill('#c-hash', '$2a$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW');
    assert.equal(await conferir(page, 'U*U'), true);

    // 7. Mostrar/ocultar senha.
    await page.click('.hs-mostrar[data-alvo="senha"]');
    assert.equal(await page.getAttribute('#senha', 'type'), 'text');
    assert.equal(await page.getAttribute('.hs-mostrar[data-alvo="senha"]', 'aria-pressed'), 'true');
    await ctx.close();

    // 8. Layout: sem rolagem horizontal da página em nenhuma largura, nos dois temas.
    for (const tema of ['light', 'dark']) for (const w of LARGURAS) {
      ({ ctx, page } = await abrir({ viewport: { width: w, height: 900 }, colorScheme: tema }));
      await page.fill('#senha', 'teste');
      await page.click('#parametros summary');
      await gerar(page);
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(sobra <= 0, `${tema} ${w}px: rolagem horizontal de ${sobra}px`);
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `hash-senha-${tema}-${w}.png`), fullPage: true }); }
      await ctx.close();
    }

    assert.deepEqual(erros, [], 'sem erros no console');
    console.log('Hash de senha (ponta a ponta): 4 algoritmos com e sem pepper, conferência, avisos OWASP, preferências salvas e layout em 4 larguras × 2 temas: OK');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
