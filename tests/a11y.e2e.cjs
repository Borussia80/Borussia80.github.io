// Auditoria automática de acessibilidade (axe-core, WCAG 2.1 A/AA) das ferramentas cobertas.
// Uso: npm install --no-save --no-package-lock axe-core@4.14.1 && node tests/a11y.e2e.cjs
// O axe-core (MPL-2.0) só roda aqui, no teste; não é publicado no site.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { serve, monitorRequests } = require('./_e2e-base.cjs');

const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const EXEMPLO_EIS = JSON.stringify({ versao: 1, tarefas: [
  { titulo: 'Fechar proposta', quadrante: 1, prazo: '2020-01-10' }, { titulo: 'Planejar treinamento', quadrante: 2 },
  { titulo: 'Responder e-mails', quadrante: 3, concluida: true }, { titulo: 'Organizar downloads', quadrante: 4 }] });

// Usa a fonte Web Crypto real do Chromium; não registra valores gerados.
async function verificarSenhas(p) {
  const tipos = ['lower','upper','digits','symbols'];
  const alfabetos = ['abcdefghijklmnopqrstuvwxyz','ABCDEFGHIJKLMNOPQRSTUVWXYZ','0123456789','!@#$%&*+-=?_'];
  for (const tamanho of [8,24,64]) {
    await p.locator('#length').fill(String(tamanho));
    for (const [i,tipo] of tipos.entries()) {
      for (const t of tipos) await p.locator('input[name="'+t+'"]').setChecked(t===tipo);
      await p.click('#password-form button[type=submit]');
      const valor = await p.locator('#password').inputValue();
      assert.ok(valor.length===tamanho && [...valor].every(c=>alfabetos[i].includes(c)), 'Composição ou comprimento de senha incorreto');
      assert.ok((await p.locator('#entropy-health').innerText()).includes('Teste de saúde da fonte: aprovado'), 'Teste de saúde não aprovado');
    }
  }
  for (const t of tipos) await p.locator('input[name="'+t+'"]').check();
  await p.click('#password-form button[type=submit]');
  await p.click('#reveal');
  assert.equal(await p.locator('#password').getAttribute('type'),'text');
  await p.click('#reveal');
  assert.equal(await p.locator('#password').getAttribute('type'),'password');
  await p.context().grantPermissions(['clipboard-read','clipboard-write']);
  const valor = await p.locator('#password').inputValue();
  await p.click('#copy');
  await p.waitForFunction(()=>document.querySelector('#status').textContent==='Senha copiada.');
  assert.ok((await p.evaluate(()=>navigator.clipboard.readText()))===valor,'Cópia de senha incorreta');
  await p.evaluate(()=>navigator.clipboard.writeText(''));
}
async function gerarDiceware(p, tamanhoLista, comRequisitos) {
  await p.locator('#listPreset').selectOption(tamanhoLista===7776?'audit7776':'audit1296');
  for (const id of ['reqUpper','reqNumber','reqSpecial']) await p.locator('#'+id).setChecked(comRequisitos);
  await p.click('#genBtn');
  await p.waitForFunction(()=>!document.querySelector('#genBtn').disabled && !document.querySelector('#copyBtn').disabled, undefined,{timeout:20000});
  assert.ok((await p.locator('#entropyHealth').innerText()).includes('Teste de saúde da fonte: aprovado'),'Teste de saúde Diceware não aprovado');
  // O indicador está em um <details> fechado: ler o valor do DOM, não o texto renderizado.
  // Não abrir o painel apenas para medir bits: o teste preserva o estado da interface.
  const bits = await p.locator('#entropy').textContent();
  assert.equal(bits,(4*Math.log2(tamanhoLista)).toFixed(1));
  const frase=await p.locator('#passText').innerText();
  assert.ok(frase.split(' ').length===4,'Quantidade de palavras incorreta');
  if(comRequisitos)assert.ok(/[A-Z]/.test(frase)&&/\d/.test(frase)&&/[!#$%&*+.:;?@]/.test(frase),'Requisitos de composição não atendidos');
  return bits;
}
async function verificarDiceware(p) {
  await p.click('#optionsPanel summary');
  await p.locator('#wordSlider').press('Home');
  assert.equal(await p.locator('#wordSlider').inputValue(),'4');
  const sem=await gerarDiceware(p,7776,false);
  const com=await gerarDiceware(p,7776,true);
  assert.equal(com,sem,'Requisitos não devem alterar entropia');
  await gerarDiceware(p,1296,true);
  await p.locator('#discreetMode').check();
  assert.equal(await p.locator('#passText').getAttribute('aria-hidden'),'true');
}

const PAGINAS = [
  { nome: 'dias-uteis', url: '/dias-uteis/?uf=BA&ano=2026', pronto: 'html[data-du-pronto="1"]',
    estados: [async p => {}, async p => { await p.click('#opcoes summary'); }] },
  { nome: 'eisenhower', url: '/eisenhower/', pronto: 'html[data-eis-pronto="1"]', init: EXEMPLO_EIS,
    estados: [async p => {}, async p => { await p.locator('#q2-l .eis-item').focus(); await p.keyboard.press('Enter'); },
      async p => { await p.click('#limpar'); }] },
  { nome: 'senhas', url: '/senhas/', pronto: '#password-form',
    estados: [async p => {}, verificarSenhas] },
  { nome: 'diceware', url: '/diceware/', pronto: '#genBtn',
    estados: [async p => {}, async p => { await p.click('#optionsPanel summary'); }, verificarDiceware] }
];

(async () => {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const falhas = [];
  let verificacoes = 0;
  try {
    for (const pg of PAGINAS) for (const tema of ['light', 'dark']) for (const w of [1280, 375]) for (const [i, estado] of pg.estados.entries()) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: tema });
      const checkRequests = await monitorRequests(ctx, base);
      if (pg.init) await ctx.addInitScript(s => { localStorage.setItem('qb.eisenhower.v1', s); }, pg.init);
      const page = await ctx.newPage();
      await page.goto(base + pg.url);
      await page.waitForSelector(pg.pronto);
      await estado(page);
      // Injeção do instrumento de teste via DevTools, não por um script HTML inline.
      // CSP permanece ativa para o aplicativo e os eventos são monitorados.
      await page.evaluate(AXE);
      const r = await page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] }));
      verificacoes++;
      for (const v of r.violations) for (const n of v.nodes) falhas.push(`${pg.nome} ${tema} ${w}px estado ${i}: [${v.id}] ${v.help} → ${n.target.join(' ')} ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`);
      checkRequests();
      await ctx.close();
    }
    if (falhas.length) { console.error([...new Set(falhas)].join('\n')); }
    assert.equal(falhas.length, 0, `${falhas.length} violações de acessibilidade`);
    console.log(`Acessibilidade (axe-core, WCAG 2.1 AA): ${verificacoes} verificações em ${PAGINAS.length} ferramentas, 2 temas, 2 larguras: sem violações`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
