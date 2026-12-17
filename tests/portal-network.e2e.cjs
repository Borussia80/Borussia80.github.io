// Verifica páginas publicadas, dependências sob demanda e requisições no dist/.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { serve, monitorRequests } = require('./_e2e-base.cjs');
(async () => {
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const check = await monitorRequests(context, base);
    const page = await context.newPage();
    const resp = await page.goto(base + '/');
    assert.equal(resp.status(), 200);
    const routes = await page.locator('a[data-qb-item]').evaluateAll(cards => cards.map(c => new URL(c.href).pathname));
    assert.ok(routes.length > 0);
    for (const route of [...routes, '/dias-uteis/', '/eisenhower/']) {
      assert.equal((await page.goto(base + route)).status(), 200);
      await page.locator('main h1').waitFor();
      if (route === '/diagramas/') {
        for (const example of ['fluxo', 'sequencia', 'estado']) {
          await page.locator('[data-example="'+example+'"]').click();
          await page.waitForFunction(() => document.querySelector('#preview svg') && !document.querySelector('#svg').disabled && document.querySelector('#status').textContent.includes('Prévia atualizada'));
        }
      }
      if (route === '/pdf/') {
        await page.waitForFunction(() => !!window.PDFLib);
        const n = await page.evaluate(async () => {
          const doc = await PDFLib.PDFDocument.create(); doc.addPage();
          const pdf = await import('/assets/vendor/pdfjs-dist-4.10.38/build/pdf.min.mjs');
          pdf.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdfjs-dist-4.10.38/build/pdf.worker.min.mjs';
          const task = await pdf.getDocument({ data: await doc.save(), isEvalSupported: false }).promise;
          const count = task.numPages;
          await task.destroy();
          return count;
        });
        assert.equal(n, 1);
        const bytes = await page.evaluate(async () => {
          const doc = await PDFLib.PDFDocument.create(); doc.addPage();
          return Array.from(await doc.save());
        });
        await page.click('[data-tool="compress"]');
        await page.waitForSelector('#cmpFile:not([disabled])', { state: 'attached' });
        await page.setInputFiles('#cmpFile', { name: 'teste.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
        await page.locator('#cmpRun').click();
        await page.waitForSelector('#cmpResult:not([hidden])', { timeout: 30000 });
      }
      if (route === '/3d/') {
        // Exercita o mapa de importação e todos os carregadores, sem depender de GPU no CI.
        const n = await page.evaluate(async () => {
          const three = await import('three');
          const mods = await Promise.all(['controls/OrbitControls.js','loaders/STLLoader.js','loaders/OBJLoader.js','loaders/PLYLoader.js','loaders/GLTFLoader.js'].map(p => import('three/addons/'+p)));
          return Number(three.REVISION === '170') + mods.length;
        });
        assert.equal(n, 6);
      }
      if (route === '/eisenhower/') await page.waitForSelector('html[data-eis-pronto="1"]');
      if (route === '/dias-uteis/') await page.waitForSelector('html[data-du-pronto="1"]');
    }
    check();
    await context.close();
    console.log('Rede: catálogo, ' + routes.length + ' ferramentas, duas betas e cargas sob demanda; nenhuma violação CSP, requisição externa ou recurso local ausente.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
