// Ferramentas PDF: nada que a pessoa montou e ainda não baixou se perde sem aviso.
// Uso: node tools/build-site.mjs && node tests/pdf-trabalho.e2e.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { serve, monitorRequests } = require('./_e2e-base.cjs');

(async () => {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const falhas = [];
  const passo = async (nome, hash, fn) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block', acceptDownloads: true });
    try {
      const conferir = await monitorRequests(ctx, base), p = await ctx.newPage(); p.setDefaultTimeout(8000);
      const avisos = []; let aceitar = false;
      p.on('dialog', d => { avisos.push([d.type(), d.message()]); return aceitar ? d.accept() : d.dismiss(); });
      await p.goto(base + '/pdf/' + hash); await p.waitForFunction(() => window.PDFLib && document.querySelector('#status, #cmpStatus'));
      const pdf = async (n, name = 'a.pdf') => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(await p.evaluate(async n => { const d = await PDFLib.PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage([200, 200]).drawText('pagina ' + i); return [...await d.save()]; }, n)) });
      const t = {
        p, pdf, avisos, aceitar: v => { aceitar = v; },
        abrir: async (n, total = n) => { await p.setInputFiles('#files', await pdf(n)); await p.waitForFunction(x => document.querySelectorAll('#pages .page').length === x && !document.querySelector('#clear').disabled, total); },
        baixar: async id => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(id)]); await p.waitForFunction(() => !document.querySelector('#clear').disabled); return d.suggestedFilename(); },
        marcar: async (...ns) => { for (const n of ns) await p.click(`#pages .page:nth-child(${n}) input[type=checkbox]`); },
        // Tenta sair pelo menu, recusando o aviso. Devolve a frase, ou '' se saiu sem perguntar.
        sair: async () => { avisos.length = 0; aceitar = false; await p.click('.qb-nav a[href="/senhas/"]'); await p.waitForTimeout(250); const ficou = new URL(p.url()).pathname === '/pdf/'; assert.equal(ficou, avisos.length === 1, JSON.stringify(avisos)); return ficou ? avisos[0][1] : ''; },
        livre: async () => { assert.equal(await t.sair(), '', 'deveria sair sem perguntar'); await p.waitForURL('**/senhas/'); }
      };
      await fn(t); conferir(); console.log('ok     ' + nome);
    } catch (e) { falhas.push(nome); console.log('FALHOU ' + nome + '\n         ' + e.message.split('\n').slice(0, 8).join('\n         ')); }
    await ctx.close();
  };
  const NAO_BAIXADAS = /ainda não foram baixadas/, MUDOU = /mudanças que não entraram/;
  try {
    await passo('sem arquivo, sai sem perguntar', '#merge', t => t.livre());
    await passo('unir: pergunta antes de baixar, libera depois, volta a perguntar se algo mudar', '#merge', async t => {
      await t.abrir(3); assert.match(await t.sair(), NAO_BAIXADAS); assert.equal(await t.p.locator('#pages .page').count(), 3);
      await t.baixar('#exportAll');
      await t.p.click('#pages .page:nth-child(1) [title="Mover para a direita"]'); assert.match(await t.sair(), MUDOU);
      await t.p.click('#pages .page:nth-child(2) [title="Mover para a esquerda"]'); // de volta à ordem baixada
      await t.p.click('#pages .page:nth-child(1) [title="Girar 90 graus"]'); await t.baixar('#exportAll');
      for (let i = 0; i < 3; i++) await t.p.click('#pages .page:nth-child(1) [title="Girar 90 graus"]'); assert.match(await t.sair(), MUDOU, 'desfazer o giro também é mudança');
      await t.p.click('#pages .page:nth-child(1) [title="Girar 90 graus"]'); await t.livre();
    });
    await passo('unir: arquivo novo depois de baixar volta a proteger', '#merge', async t => { await t.abrir(2); await t.baixar('#exportAll'); await t.abrir(1, 3); assert.match(await t.sair(), NAO_BAIXADAS); });
    await passo('extrair: libera só a seleção baixada', '#extract', async t => {
      await t.abrir(5); await t.marcar(1, 2); await t.baixar('#exportSelected');
      await t.marcar(4); assert.match(await t.sair(), MUDOU, 'página marcada depois não foi baixada');
      await t.marcar(4); await t.p.click('#pages .page:nth-child(5) [title="Girar 90 graus"]'); assert.match(await t.sair(), MUDOU, 'página girada ficou fora do arquivo');
      await t.marcar(1, 2, 5); await t.baixar('#exportSelected'); await t.livre();
    });
    await passo('PDF para imagem: baixar a página ativa não libera as marcadas', '#pdfToPng', async t => {
      await t.abrir(3); await t.marcar(2, 3); await t.p.selectOption('#imageScope', 'active'); await t.baixar('#exportImages');
      assert.match(await t.sair(), MUDOU);
      await t.p.selectOption('#imageScope', 'selected'); await t.baixar('#exportImages'); await t.livre();
    });
    await passo('dividir: outro intervalo volta a proteger', '#split', async t => {
      await t.abrir(4); await t.p.fill('#splitRanges', '1-2'); await t.baixar('#exportSplit');
      await t.p.fill('#splitRanges', '1-2, 3-4'); assert.match(await t.sair(), MUDOU);
      await t.p.fill('#splitRanges', '1-2'); await t.p.click('#pages .page:nth-child(4) [title="Girar 90 graus"]'); assert.match(await t.sair(), MUDOU, 'giro fora do intervalo');
      await t.p.fill('#splitRanges', '1-2,3-4'); await t.baixar('#exportSplit'); await t.livre();
    });
    await passo('numerar e anotar: opção ou texto alterado volta a proteger', '#number', async t => {
      await t.abrir(2); await t.baixar('#exportAll'); await t.p.fill('#numberStart', '5'); assert.match(await t.sair(), MUDOU);
      t.aceitar(true); await t.p.goto(base + '/pdf/#edit'); await t.p.reload(); await t.p.waitForFunction(() => window.PDFLib);
      await t.abrir(2); await t.p.fill('#annotation', 'Aprovado'); await t.baixar('#exportAll'); await t.p.fill('#annotation', 'Revisar'); assert.match(await t.sair(), MUDOU);
    });
    await passo('mudança feita durante a geração não conta como baixada', '#edit', async t => {
      await t.abrir(1); await t.p.fill('#annotation', 'um');
      await Promise.all([t.p.waitForEvent('download'), t.p.evaluate(() => { document.querySelector('#exportAll').click(); const a = document.querySelector('#annotation'); a.value = 'dois'; a.dispatchEvent(new Event('input', { bubbles: true })); })]);
      await t.p.waitForFunction(() => !document.querySelector('#clear').disabled); assert.match(await t.sair(), MUDOU);
    });
    await passo('perguntar ao PDF: nada a perder', '#read', async t => { await t.abrir(1); await t.livre(); });
    await passo('trocar de operação: recusar mantém tudo, aceitar troca', '#merge', async t => {
      await t.abrir(2); await t.p.keyboard.press('Control+k'); await t.p.keyboard.type('girar pdf'); await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(250);
      assert.equal(t.avisos.at(-1)[0], 'confirm'); assert.equal(await t.p.locator('#pages .page').count(), 2); assert.ok(t.p.url().endsWith('#merge'), 'o endereço acompanha a operação aberta: ' + t.p.url());
      t.aceitar(true); await t.p.keyboard.press('Control+k'); await t.p.keyboard.type('girar pdf'); await t.p.keyboard.press('Enter'); await t.p.waitForFunction(() => document.querySelector('#workflowTitle').textContent === 'Girar PDF'); assert.equal(await t.p.locator('#pages .page').count(), 0);
    });
    await passo('busca, atualizar e outra aba', '#merge', async t => {
      await t.abrir(1); await t.p.keyboard.press('Control+k'); await t.p.keyboard.type('conversor'); await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(250);
      assert.equal(t.avisos.length, 1); assert.equal(await t.p.evaluate(() => document.querySelector('[data-qb-launch]').open), false, 'a janela fecha e o trabalho reaparece');
      t.avisos.length = 0; await t.p.evaluate(() => location.reload()); await t.p.waitForTimeout(400); assert.equal(t.avisos[0]?.[0], 'beforeunload'); assert.equal(await t.p.locator('#pages .page').count(), 1);
      t.avisos.length = 0; const [outra] = await Promise.all([t.p.context().waitForEvent('page'), t.p.click('.qb-nav a[href="/senhas/"]', { modifiers: ['Control'] })]); await outra.close(); assert.equal(t.avisos.length, 0, 'outra aba não perde nada');
      t.aceitar(true); await t.p.click('.qb-nav a[href="/senhas/"]'); await t.p.waitForURL('**/senhas/'); assert.equal(t.avisos.length, 1, 'uma pergunta só, não duas');
    });
    await passo('comprimir: arquivo escolhido ainda não é trabalho', '#compress', async t => { await t.p.setInputFiles('#cmpFile', await t.pdf(1)); await t.p.waitForSelector('#cmpFiles:not([hidden])'); await t.livre(); });
    await passo('comprimir: protege durante a compressão', '#compress', async t => {
      await t.p.route('**/compress-worker.js*', async r => { await new Promise(s => setTimeout(s, 4000)); await r.continue().catch(() => {}); });
      await t.p.setInputFiles('#cmpFile', await t.pdf(2)); await t.p.click('#cmpRun'); assert.match(await t.sair(), /compressão ainda não terminou/);
      await t.p.click('#cmpBack'); assert.match(t.avisos.at(-1)[1], /compressão ainda não terminou/); assert.equal(await t.p.locator('#compressor').isVisible(), true);
      await t.p.click('#cmpCancel'); await t.p.waitForSelector('#cmpCancel', { state: 'hidden' }); await t.livre();
    });
    await passo('comprimir: protege o resultado até baixar', '#compress', async t => {
      const gordo = await t.p.evaluate(async () => { const d = await PDFLib.PDFDocument.create(); for (let i = 0; i < 4; i++) { const g = d.addPage([400, 400]); for (let y = 0; y < 60; y++) g.drawText('texto repetido que comprime bem '.repeat(3), { x: 5, y: y * 6, size: 5 }); } return [...await d.save({ useObjectStreams: false })]; });
      // Conteúdo sem compressão, para garantir redução.
      const solto = await t.p.evaluate(async b => { const d = await PDFLib.PDFDocument.load(new Uint8Array(b)); const x = d.context; for (const [ref, o] of x.enumerateIndirectObjects()) if (o instanceof PDFLib.PDFRawStream) { const r = PDFLib.decodePDFRawStream(o).decode(); x.assign(ref, x.stream(r)); } return [...await d.save({ useObjectStreams: false })]; }, gordo);
      await t.p.setInputFiles('#cmpFile', { name: 'g.pdf', mimeType: 'application/pdf', buffer: Buffer.from(solto) }); await t.p.click('#cmpRun'); await t.p.waitForSelector('#cmpResult:not([hidden])');
      assert.equal(await t.p.textContent('#cmpResultTitle'), 'PDF comprimido'); assert.match(await t.sair(), /comprimido ainda não foi baixado/);
      await t.p.keyboard.press('Control+k'); await t.p.keyboard.type('juntar'); await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(250); assert.match(t.avisos.at(-1)[1], /comprimido ainda não foi baixado/); assert.equal(await t.p.locator('#cmpResult').isVisible(), true); assert.ok(t.p.url().endsWith('#compress'));
      await Promise.all([t.p.waitForEvent('download'), t.p.click('#cmpDownload')]); await t.livre();
    });
    await passo('comprimir: sem redução, não há o que proteger', '#compress', async t => {
      await t.p.setInputFiles('#cmpFile', await t.pdf(1)); await t.p.click('#cmpRun'); await t.p.waitForSelector('#cmpResult:not([hidden])');
      if (await t.p.textContent('#cmpResultTitle') === 'Nenhuma redução obtida') await t.livre(); else assert.match(await t.sair(), /ainda não foi baixado/);
    });
  } finally { await browser.close(); server.close(); }
  if (falhas.length) { console.error(`${falhas.length} falha(s)`); process.exit(1); }
  console.log('Trabalho no PDF: tudo certo');
})().catch(e => { console.error(e); process.exit(1); });
