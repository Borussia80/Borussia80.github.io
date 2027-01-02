#!/usr/bin/env node
// Injeta a casca compartilhada (head, cabeçalho e rodapé de _partials/) nas páginas HTML.
// Marcadores nas páginas:
//   <!-- qb:head --> … <!-- /qb:head -->
//   <!-- qb:header active="pdf" --> … <!-- /qb:header -->
//   <!-- qb:catalogo --> … <!-- /qb:catalogo -->   (opcional) ferramentas e tarefas de _partials/busca.json
//   <!-- qb:footer --> … <!-- /qb:footer -->
// Uso: node tools/shell.mjs           → reescreve as páginas
//      node tools/shell.mjs --check   → só confere; sai com erro se alguma página estiver fora de sincronia
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const check = process.argv.includes('--check');
const site = JSON.parse(readFileSync(join(root, '_partials/site.json'), 'utf8'));
const part = name => readFileSync(join(root, '_partials', name), 'utf8').trimEnd();
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function fill(tpl, vars) { return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in vars)) throw Error(`variável sem valor: ${k}`); return vars[k]; }); }
// Itens com "menu": "celular" ficam fora do menu do computador, que não cabe mais que sete entre 1100 e 1280 px.
// Aparecem no menu do celular, no rodapé, no catálogo e na busca.
const menu = active => site.nav.map(n => `<a href="${n.href}"${n.id === active ? ' aria-current="page"' : ''}>${esc(n.footer ?? n.label)}</a>`).join('');
function nav(active) { return site.nav.filter(n => n.menu !== 'celular').map(n => `<a href="${n.href}"${n.id === active ? ' aria-current="page"' : ''}>${esc(n.label)}</a>`).join(''); }
const tools = site.nav.filter(n => n.footer).map(n => `<li><a href="${n.href}">${esc(n.footer)}</a></li>`).join('');
const apps = site.apps.map(a => a.href ? `<li><a href="${a.href}" rel="noopener noreferrer">${esc(a.label)}</a></li>` : `<li><span class="qb-soon">${esc(a.label)}</span></li>`).join('');

// Janela de busca: ferramentas e tarefas vêm de _partials/busca.json.
const busca = JSON.parse(readFileSync(join(root, '_partials/busca.json'), 'utf8'));
// Ferramenta aparece com o próprio ícone (apps.svg, nome igual ao da pasta); tarefa, com o ícone da ação.
const folha = readFileSync(join(root, 'assets/quebec/apps.svg'), 'utf8');
for (const f of busca.ferramentas) if (!folha.includes(`id="app-${f.href.replaceAll('/', '')}"`)) throw Error(`ferramenta sem ícone em apps.svg: ${f.href}`);
const app = href => `<svg class="qb-app" aria-hidden="true"><use href="/assets/quebec/apps.svg?v=${site.version}#app-${href.replaceAll('/', '')}"/></svg>`;
const item = (b, tarefa) => `<li${tarefa ? ' hidden' : ''}><a href="${b.href}" ${tarefa ? 'data-qb-task' : 'data-qb-tool'} data-search="${esc(b.termos)}">${tarefa ? `<svg class="qb-i" aria-hidden="true"><use href="/assets/quebec/icons.svg?v=${site.version}#${b.icone}"/></svg>` : app(b.href)}<b>${esc(b.nome)}</b><small>${esc(b.descricao)}</small></a></li>`;
const itens = [...busca.ferramentas.map(b => item(b, false)), ...busca.tarefas.map(b => item(b, true))].join('\n');

// Imagem de cada ferramenta na janela de busca: assets/quebec/telas/<pasta>.webp, 720 x 540.
const telas = busca.ferramentas.map(f => `<img data-view="${f.href}" src="/assets/quebec/telas/${f.href.replaceAll('/', '')}.webp" alt="" width="720" height="540" loading="lazy" hidden>`).join('');

// Catálogo: cada ferramenta com as tarefas que abrem direto.
const pasta = href => href.split('#')[0];
const catalogo = busca.ferramentas.map(f => {
  const ts = busca.tarefas.filter(t => pasta(t.href) === f.href);
  return `<li data-qb-item data-category="${f.categoria}" data-search="${esc(f.termos)}"><a class="cat-nome" href="${f.href}">${app(f.href)}<b>${esc(f.nome)}</b><span>${esc(f.descricao)}</span></a>${ts.length ? `<div class="cat-tarefas">${ts.map(t => `<a href="${t.href}" data-search="${esc(t.termos)}">${esc(t.nome)}</a>`).join('')}</div>` : ''}</li>`;
}).join('\n');

const blocks = {
  catalogo: () => catalogo,
  head: () => fill(part('head.html'), { v: site.version }),
  header: attrs => {
    const active = /active="([^"]*)"/.exec(attrs)?.[1] ?? '';
    if (active && !site.nav.some(n => n.id === active)) throw Error(`active="${active}" não existe em site.json`);
    return fill(part('header.html'), { v: site.version, nav: nav(active), menu: menu(active), busca: itens, telas });
  },
  footer: () => fill(part('footer.html'), { v: site.version, tagline: esc(site.tagline), tools, apps })
};

function pages(dir) {
  return readdirSync(dir).flatMap(name => {
    if (name.startsWith('.') || name.startsWith('_') || name === 'node_modules' || name === 'tools' || name === 'tests' || name === 'assets' || name === 'dist' || name === 'test-results') return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? pages(p) : name.endsWith('.html') ? [p] : [];
  });
}

let stale = 0, missing = 0;
for (const file of pages(root)) {
  const before = readFileSync(file, 'utf8');
  let after = before;
  for (const [name, render] of Object.entries(blocks)) {
    const re = new RegExp(`(<!-- qb:${name}((?: [^>]*?)?) -->)[\\s\\S]*?(<!-- /qb:${name} -->)`, 'g');
    if (!re.test(before)) { if (name === 'catalogo') continue; console.error(`sem marcador qb:${name}: ${relative(root, file)}`); missing++; continue; }
    after = after.replace(re, (_, open, attrs, close) => `${open}\n${render(attrs)}\n${close}`);
  }
  if (after !== before) {
    stale++;
    if (check) console.error(`fora de sincronia: ${relative(root, file)}`);
    else { writeFileSync(file, after); console.log(`atualizado: ${relative(root, file)}`); }
  }
}
if (missing) process.exit(1);
if (check && stale) { console.error('Rode: node tools/shell.mjs'); process.exit(1); }
if (check) console.log('Casca compartilhada em sincronia.');
