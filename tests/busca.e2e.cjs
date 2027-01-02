// Janela de busca de ferramentas: teclado, sinônimos, links diretos, abertura na mesma aba, celular e movimento reduzido.
// Uso: node tools/build-site.mjs && node tests/busca.e2e.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { serve, monitorRequests } = require('./_e2e-base.cjs');

const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
// O que a pessoa digita → a primeira opção da lista.
const FRASES = {
  'juntar pdf': '/pdf/#merge', 'quero juntar dois PDFs': '/pdf/#merge', 'combinar arquivos': '/pdf/#merge', 'mesclar': '/pdf/#merge',
  'diminuir pdf': '/pdf/#compress', 'pdf menor': '/pdf/#compress', 'compactar': '/pdf/#compress', 'pdf pesado': '/pdf/#compress',
  'separar páginas': '/pdf/#split', 'apagar página': '/pdf/#organize', 'virar página': '/pdf/#rotate',
  'foto para pdf': '/pdf/#imageToPdf', 'pdf para jpg': '/pdf/#pdfToPng', 'escrever no pdf': '/pdf/#edit', 'paginação': '/pdf/#number',
  'password': '/senhas/', 'senha forte': '/senhas/', 'senha fácil de lembrar': '/diceware/', 'frase-senha': '/diceware/',
  'polegadas em mm': '/unidades/#in-mm', 'mm para polegadas': '/unidades/#mm-in', 'libras para quilos': '/unidades/#lb-kg', 'fahrenheit em celsius': '/unidades/#F-C',
  'fluxograma': '/diagramas/', 'organograma': '/diagramas/', 'prazo em dias úteis': '/dias-uteis/#t-somar', 'quantos dias úteis entre datas': '/dias-uteis/#t-contar', 'feriados 2027': '/dias-uteis/', 'lista de feriados': '/dias-uteis/#t-feriados', 'feriado': '/dias-uteis/', 'tarefas': '/eisenhower/', 'prioridade': '/eisenhower/',
  'abrir stl': '/3d/', 'medir peça': '/3d/',
  'comprmir': '/pdf/#compress', 'jutnar': '/pdf/#merge'
};

(async () => {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const falhas = [];
  const passo = async (nome, fn) => { try { await fn(); console.log('ok     ' + nome); } catch (e) { falhas.push(nome); console.log('FALHOU ' + nome + '\n         ' + e.message.split('\n').slice(0, 6).join('\n         ')); } };
  const nova = async (opts, url) => { const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block', ...opts }); const conferir = await monitorRequests(ctx, base); const p = await ctx.newPage(); p.setDefaultTimeout(5000); await p.goto(base + url); await p.waitForFunction(() => document.querySelector('[data-qb-launch] .qb-go-list')); return { ctx, p, conferir }; };
  const campo = '[data-qb-launch] [data-qb-go]', lista = '[data-qb-launch] li:not([hidden]) a';
  const foco = p => p.evaluate(() => document.activeElement.getAttribute('href') || document.activeElement.type || document.activeElement.tagName);
  const aberta = p => p.evaluate(() => document.querySelector('[data-qb-launch]').open);
  try {
    await passo('teclado: abre, percorre, volta a digitar e fecha', async () => {
      const { ctx, p, conferir } = await nova({}, '/unidades/');
      await p.focus('#swap'); await p.keyboard.press('/');
      assert.equal(await aberta(p), true); assert.equal(await foco(p), 'search');
      await p.keyboard.press('ArrowDown'); assert.equal(await foco(p), '/pdf/');
      await p.keyboard.press('End'); assert.equal(await foco(p), '/eisenhower/');
      await p.keyboard.press('Home'); assert.equal(await foco(p), '/pdf/');
      await p.keyboard.press('ArrowUp'); assert.equal(await foco(p), 'search');
      await p.keyboard.type('sen'); await p.keyboard.press('ArrowDown'); await p.keyboard.type('ha');
      assert.equal(await p.inputValue(campo), 'senha', 'digitar com o foco na lista deve continuar a busca');
      await p.keyboard.press('Escape'); assert.equal(await aberta(p), false);
      assert.equal(await p.evaluate(() => document.activeElement.id), 'swap', 'o foco volta para onde estava');
      await p.focus('#value'); await p.keyboard.press('Control+k'); assert.equal(await aberta(p), true, 'Ctrl+K abre mesmo dentro de um campo');
      for (let i = 0; i < 12; i++) { await p.keyboard.press('Tab'); assert.ok(await p.evaluate(() => !!document.activeElement.closest('[data-qb-launch]') || document.activeElement === document.body), 'o Tab não sai da janela'); }
      conferir(); await ctx.close();
    });
    await passo('primeiro resultado fica marcado e é anunciado', async () => {
      const { ctx, p } = await nova({}, '/unidades/');
      await p.keyboard.press('/'); await p.keyboard.type('juntar');
      assert.equal(await p.locator('[data-qb-launch] li.is-hit').count(), 1);
      assert.match(await p.locator('[data-qb-launch] [data-qb-go-status]').textContent(), /Enter abre Unir PDF/);
      await ctx.close();
    });
    await passo('sinônimos e erros de digitação em português', async () => {
      const { ctx, p } = await nova({}, '/unidades/'); await p.keyboard.press('/');
      const erros = [];
      for (const [frase, alvo] of Object.entries(FRASES)) { await p.fill(campo, frase); const a = await p.locator(lista).first().getAttribute('href', { timeout: 300 }).catch(() => 'nada'); if (a !== alvo) erros.push(`“${frase}” → ${a}, esperado ${alvo}`); }
      await p.fill(campo, 'bolo de cenoura'); if (await p.locator(lista).count()) erros.push('“bolo de cenoura” deveria não achar nada');
      assert.equal(erros.length, 0, erros.join('\n')); await ctx.close();
    });
    await passo('links diretos abrem a operação', async () => {
      const { ctx, p } = await nova({}, '/diagramas/');
      const diretos = await p.$$eval('[data-qb-launch] a[data-qb-task]', as => as.map(a => a.getAttribute('href')));
      assert.ok(diretos.length >= 20, 'poucos links diretos: ' + diretos.length);
      for (const u of diretos) {
        const q = await ctx.newPage(); await q.goto(base + u); const k = u.split('#')[1];
        if (u.startsWith('/pdf/')) await q.waitForFunction(() => [...document.querySelectorAll('#tools, #workspace, #compressor')].some(e => !e.hidden && e.offsetParent), null, { timeout: 8000 }).catch(() => { throw Error(u + ' não abriu a operação'); });
        else if (u.startsWith('/dias-uteis/')) { await q.waitForSelector('html[data-du-pronto="1"]'); await q.waitForTimeout(150); const y = await q.evaluate(k => document.getElementById(k).getBoundingClientRect().top, k); assert.ok(y > -5 && y < 640, `${u} parou em ${y}`); }
        else assert.equal(await q.evaluate(() => document.getElementById('from').value + '-' + document.getElementById('to').value), k, u);
        await q.close();
      }
      await ctx.close();
    });
    await passo('abre sempre na mesma aba, com ou sem dados preenchidos', async () => {
      for (const preencher of [false, true]) {
        const { ctx, p } = await nova({}, '/unidades/');
        if (preencher) await p.fill('#value', '42');
        await p.keyboard.press('Control+k'); await p.keyboard.type('juntar pdf'); await p.keyboard.press('Enter');
        await p.waitForURL('**/pdf/#merge'); assert.equal(ctx.pages().length, 1, 'não pode abrir outra aba');
        await p.goBack(); await p.waitForURL('**/unidades/');
        await p.click('[data-qb-open]'); await p.click(`${lista}[href="/senhas/"]`);
        await p.waitForURL('**/senhas/'); assert.equal(ctx.pages().length, 1, 'clique e Enter seguem a mesma regra');
        assert.equal(await p.locator('[data-qb-launch] a[target], .qb-header a[target]').count(), 0);
        await ctx.close();
      }
    });
    await passo('Ctrl + clique abre outra aba e mantém a janela', async () => {
      const { ctx, p } = await nova({}, '/unidades/'); await p.keyboard.press('Control+k');
      const [outra] = await Promise.all([ctx.waitForEvent('page'), p.click(`${lista}[href="/pdf/"]`, { modifiers: ['Control'] })]);
      await outra.waitForURL('**/pdf/'); assert.equal(p.url(), base + '/unidades/'); assert.equal(await aberta(p), true); await ctx.close();
    });
    await passo('a mesma tarefa pode ser escolhida de novo', async () => {
      const { ctx, p } = await nova({}, '/unidades/#in-mm');
      await p.click('#swap'); assert.equal(await p.inputValue('#from'), 'mm');
      await p.keyboard.press('Control+k'); await p.keyboard.type('polegadas em mm'); await p.keyboard.press('Enter');
      await p.waitForFunction(() => document.getElementById('from').value === 'in'); assert.equal(await aberta(p), false); await ctx.close();
    });
    await passo('catálogo: "/" vai ao campo da página, que entende os mesmos sinônimos', async () => {
      const { ctx, p } = await nova({}, '/'); await p.keyboard.press('/');
      assert.equal(await aberta(p), false); assert.equal(await p.evaluate(() => document.activeElement.hasAttribute('data-qb-search')), true);
      const visiveis = async t => { await p.fill('[data-qb-search]', t); return p.$$eval('[data-qb-item]', as => as.filter(a => !a.hidden).map(a => a.querySelector('a').getAttribute('href'))); };
      assert.deepEqual(await visiveis(''), ['/pdf/', '/diceware/', '/senhas/', '/unidades/', '/diagramas/', '/3d/', '/dias-uteis/', '/eisenhower/']);
      assert.deepEqual(await visiveis('juntar dois pdfs'), ['/pdf/']); assert.deepEqual(await visiveis('password'), ['/senhas/']);
      assert.deepEqual(await visiveis('ordenar tamanho'), ['/pdf/']); assert.ok((await visiveis('idade')).includes('/unidades/'), 'trecho no meio da palavra continua valendo');
      assert.deepEqual(await visiveis('bolo de cenoura'), []); assert.equal(await p.locator('[data-qb-empty]').isVisible(), true);
      await p.click('[data-qb-clear]'); await p.click('[data-qb-filter="seguranca"]'); assert.equal(await p.locator('[data-qb-item]:not([hidden])').count(), 2);
      await p.click('[data-qb-filter="todas"]'); await p.fill('[data-qb-search]', 'virar página'); assert.equal(await p.locator('.cat-tarefas .is-hit').textContent(), 'Girar PDF', 'a tarefa certa fica marcada');
      await p.focus('[data-qb-search]'); await p.keyboard.press('Enter'); await p.waitForURL('**/pdf/#rotate'); await p.goto(base + '/');
      await p.keyboard.press('Control+k'); assert.equal(await aberta(p), true); await ctx.close();
    });
    await passo('prévia ao lado: exemplos sem texto, ferramenta escolhida, e nada da busca anterior quando não há resultado', async () => {
      const { ctx, p } = await nova({}, '/unidades/'); await p.click('[data-qb-open]');
      const ve = s => p.locator(s).isVisible(), imagem = () => p.$$eval('[data-qb-tela] img', is => is.filter(i => i.checkVisibility()).map(i => i.dataset.view));
      const neutro = async quando => { assert.equal(await ve('[data-qb-dica]'), true, quando); assert.equal(await ve('[data-qb-tela]'), false, quando); assert.equal(await ve('.k-abrir'), false, quando + ': o Enter não abre nada'); };
      await neutro('ao abrir');
      await p.keyboard.press('ArrowDown'); assert.deepEqual(await imagem(), ['/pdf/']); assert.equal(await ve('.k-abrir'), true); assert.equal(await ve('[data-qb-dica]'), false);
      await p.keyboard.press('ArrowUp'); await neutro('de volta ao campo');
      await p.fill('[data-qb-go]', 'prazo'); assert.deepEqual(await imagem(), ['/dias-uteis/']); assert.equal(await p.textContent('[data-view-name]'), 'Somar dias úteis');
      await p.hover('.qb-go-list a[href="/dias-uteis/"]'); assert.equal(await p.textContent('[data-view-name]'), 'Dias úteis e feriados');
      await p.fill('[data-qb-go]', 'pra'); await p.fill('[data-qb-go]', 'prazo'); await p.waitForTimeout(150); assert.equal(await p.textContent('[data-view-name]'), 'Somar dias úteis', 'ponteiro parado não muda a prévia');
      await p.mouse.move(5, 5); assert.equal(await p.textContent('[data-view-name]'), 'Somar dias úteis', 'sem o ponteiro, volta ao que o Enter abre');
      await p.fill('[data-qb-go]', 'bolo <b>de</b> cenoura'); await neutro('sem resultado'); assert.equal(await ve('.k-lista'), false);
      assert.equal(await p.textContent('[data-qb-none-q]'), 'bolo <b>de</b> cenoura'); assert.equal(await p.locator('[data-qb-none]').isVisible(), true);
      await p.keyboard.press('Enter'); assert.equal(await aberta(p), true); assert.ok(p.url().endsWith('/unidades/'));
      await p.click('[data-qb-reset]'); assert.equal(await foco(p), 'search'); assert.equal(await p.inputValue('[data-qb-go]'), ''); assert.equal(await p.locator('.qb-go-list a:visible').count(), 8);
      for (const b of await p.$$('[data-qb-ex]')) { await b.click(); assert.ok(await p.locator('.qb-go-list .is-hit').count(), 'todo exemplo encontra algo'); await p.fill('[data-qb-go]', ''); }
      for (const src of await p.$$eval('[data-qb-tela] img', is => is.map(i => i.src))) assert.equal((await p.request.get(src)).status(), 200, src);
      await ctx.close();
    });
    await passo('celular: janela no topo, campo sempre visível, menu preservado', async () => {
      for (const width of [320, 390]) {
        const { ctx, p } = await nova({ viewport: { width, height: 800 }, hasTouch: true, isMobile: true }, '/unidades/');
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem rolagem lateral');
        await p.tap('.qb-menu-btn'); assert.equal(await p.locator('.qb-mobile-nav nav a').count(), 9); assert.equal(await p.locator('.qb-mobile-nav').isVisible(), true);
        await p.tap('[data-qb-open]'); await p.waitForTimeout(260);
        assert.equal(await p.locator('.qb-mobile-nav').isVisible(), false, 'o menu fecha quando a busca abre'); assert.equal(await foco(p), 'search');
        await p.evaluate(() => { const v = window.visualViewport; Object.defineProperty(v, 'height', { value: 464, configurable: true }); v.dispatchEvent(new Event('resize')); });
        const c = await p.evaluate(() => { const r = s => document.querySelector('[data-qb-launch]' + s).getBoundingClientRect(); return { topo: r('').top, base: r('').bottom, larg: r('').width, campo: r(' [data-qb-go]').top, fechar: r(' [data-qb-close]').right }; });
        assert.ok(c.topo === 0 && c.base <= 465 && c.campo < 40 && c.fechar <= width && Math.round(c.larg) === width, JSON.stringify(c));
        await p.tap('[data-qb-close]'); assert.equal(await aberta(p), false); await ctx.close();
      }
    });
    await passo('computador: a imagem ao lado acompanha o item e a altura não muda', async () => {
      const { ctx, p } = await nova({}, '/unidades/'); await p.keyboard.press('Control+k');
      const v = () => p.evaluate(() => ({ h: document.querySelector('[data-qb-launch]').offsetHeight, nome: document.querySelector('[data-view-name]').textContent, img: [...document.querySelectorAll('.qb-launch-view img')].filter(i => i.checkVisibility()).map(i => i.dataset.view).join() }));
      const a = await v(); assert.deepEqual([a.nome, a.img], ['', ''], 'nada escolhido ao abrir');
      await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); assert.equal((await v()).img, '/diceware/');
      await p.keyboard.type('mm para polegadas'); const b = await v(); assert.deepEqual([b.nome, b.img, b.h], ['Milímetros em polegadas', '/unidades/', a.h]);
      await p.fill(campo, 'bolo de cenoura'); assert.equal((await v()).h, a.h); await ctx.close();
    });
    await passo('celular: tema e site da quebec no menu, que fica fixo no topo', async () => {
      const { ctx, p } = await nova({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }, '/unidades/');
      await p.evaluate(() => scrollTo(0, 600)); assert.equal(await p.evaluate(() => Math.round(document.querySelector('.qb-header').getBoundingClientRect().top)), 0);
      await p.tap('.qb-menu-btn'); await p.tap('.qb-mobile-nav [data-qb-theme-set="dark"]'); assert.equal(await p.getAttribute('html', 'data-theme'), 'dark'); assert.equal(await p.locator('.qb-mobile-nav').isVisible(), true);
      await p.keyboard.press('Escape'); assert.equal(await p.locator('.qb-mobile-nav').isVisible(), false); assert.equal(await p.evaluate(() => document.activeElement.className), 'qb-menu-btn'); await ctx.close();
    });
    await passo('movimento: clique tem transição, teclado e movimento reduzido não deslocam', async () => {
      for (const [opts, tecla, desloca] of [[{}, false, true], [{}, true, false], [{ reducedMotion: 'reduce' }, false, false]]) {
        const { ctx, p } = await nova(opts, '/unidades/');
        const t = await p.evaluate(async tecla => {
          if (tecla) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
          else document.querySelector('[data-qb-open]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
          const d = document.querySelector('[data-qb-launch]'), v = []; for (let i = 0; i < 6; i++) { await new Promise(requestAnimationFrame); v.push(getComputedStyle(d).transform); } return v;
        }, tecla);
        assert.equal(t.some(x => x !== 'none'), desloca, JSON.stringify([opts, tecla, t])); await ctx.close();
      }
    });
    await passo('acessibilidade da janela aberta (axe-core, WCAG 2.2 AA)', async () => {
      for (const colorScheme of ['light', 'dark']) for (const viewport of [{ width: 1280, height: 860 }, { width: 390, height: 800 }]) for (const texto of ['', 'pdf', 'bolo de cenoura']) {
        const { ctx, p } = await nova({ colorScheme, viewport, bypassCSP: true }, '/unidades/');
        await p.keyboard.press('Control+k'); await p.keyboard.type(texto); await p.evaluate(AXE);
        const r = await p.evaluate(() => axe.run('[data-qb-launch]', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }));
        assert.deepEqual(r.violations.map(v => v.id + ' ' + v.nodes[0].target), [], `${colorScheme} ${viewport.width} “${texto}”`); await ctx.close();
      }
    });
    await passo('cabeçalho: nada sobreposto entre 320 e 1440 px', async () => {
      const { ctx, p } = await nova({}, '/unidades/');
      for (const w of [320, 360, 390, 600, 768, 860, 861, 960, 1024, 1100, 1101, 1280, 1440]) {
        await p.setViewportSize({ width: w, height: 800 });
        const r = await p.evaluate(() => { const v = [...document.querySelectorAll('.qb-header .qb-container > *')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect()); return { cabe: document.documentElement.scrollWidth <= innerWidth, soltos: v.every((a, i) => !i || a.left >= v[i - 1].right - .5), linha: Math.max(...v.map(a => a.height)) <= 80 }; });
        assert.deepEqual(r, { cabe: true, soltos: true, linha: true }, w + ' px');
      }
      await ctx.close();
    });
  } finally { await browser.close(); server.close(); }
  if (falhas.length) { console.error(`${falhas.length} falha(s)`); process.exit(1); }
  console.log('Busca de ferramentas: tudo certo');
})().catch(e => { console.error(e); process.exit(1); });
