import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, mkdirSync, mkdtempSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { buildSite } from '../tools/build-site.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, 'tools/site-public-files.json'), 'utf8'));
const dist = buildSite(root);
const walk = (dir, prefix = '') => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(join(dir, e.name), prefix + e.name + '/') : [prefix + e.name]);
assert.deepEqual(walk(dist).sort(), [...manifest.files].sort(), 'dist deve coincidir exatamente com a lista');
const catalog = readFileSync(join(root, 'index.html'), 'utf8');
const cards = [...catalog.matchAll(/<a class="cat-nome"[^>]*>/gi)];
assert.ok(cards.length > 0, 'catálogo deve ter ferramentas');
for (const [card] of cards) {
  const href = /\bhref=["']([^"']+)["']/i.exec(card)?.[1];
  assert.ok(href && /^\/[\w-]+\/$/.test(href), 'rota interna esperada no catálogo: ' + href);
  assert.ok(existsSync(join(dist, href.slice(1), 'index.html')), 'ferramenta ausente: ' + href);
}
const hrefs = cards.map(([card]) => /\bhref="([^"]+)"/.exec(card)[1]).sort();
const { ferramentas } = JSON.parse(readFileSync(join(root, '_partials/busca.json'), 'utf8'));
assert.deepEqual(hrefs, ferramentas.map(f => f.href).sort(), 'catálogo e busca listam as mesmas ferramentas');
for (const href of hrefs) assert.ok(!/noindex/.test(readFileSync(join(dist, href.slice(1), 'index.html'), 'utf8')), 'ferramenta do catálogo com noindex: ' + href);
for (const name of ['tests', 'tools', '_partials', '.github']) assert.ok(!existsSync(join(dist, name)), name);
for (const name of ['_headers', '404.html']) assert.ok(existsSync(join(dist, name)), name);
assert.match(readFileSync(join(dist, '404.html'), 'utf8'), /Página não encontrada/);
for (const file of manifest.files.filter(f => f.endsWith('.html') && !f.startsWith('assets/'))) {
  assert.match(readFileSync(join(dist, file), 'utf8'), /<span data-qb-year>\d{4}<\/span> quebec · Desenvolvido pela quebec\.com\.br<\/span>/, file + ': crédito institucional');
}
const fixture = mkdtempSync(join(tmpdir(), 'quebec-build-'));
try {
  for (const file of manifest.files) {
    const path = join(fixture, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, (file.startsWith('assets/vendor/') || file.endsWith('.html') || file === '_headers') ? readFileSync(join(root, file)) : file);
  }
  mkdirSync(join(fixture, 'tools'));
  writeFileSync(join(fixture, 'tools/site-public-files.json'), JSON.stringify(manifest));
  mkdirSync(join(fixture, 'nova-pasta'));
  assert.throws(() => buildSite(fixture), /Entrada não classificada na raiz: nova-pasta/);
  rmSync(join(fixture, 'nova-pasta'), { recursive: true });
  writeFileSync(join(fixture, 'assets/nao-publicar.txt'), 'interno');
  buildSite(fixture);
  assert.ok(!existsSync(join(fixture, 'dist/assets/nao-publicar.txt')));
  const html = join(fixture, '404.html');
  const original = readFileSync(html, 'utf8');
  writeFileSync(html, original.replace('</body>', '<script>alert(1)</script></body>'));
  assert.throws(() => buildSite(fixture), /Script inline sem autorização/);
  writeFileSync(html, original);
  const vendor = manifest.files.find(f => f.endsWith('pdf-lib.min.js'));
  writeFileSync(join(fixture, vendor), 'alterado');
  assert.throws(() => buildSite(fixture), /Hash SHA-256 inválido/);
  writeFileSync(join(fixture, vendor), readFileSync(join(root, vendor)));
  rmSync(join(fixture, 'index.html'));
  symlinkSync(join(fixture, '404.html'), join(fixture, 'index.html'));
  assert.throws(() => buildSite(fixture), /Entrada não classificada|Tipo de arquivo inválido/);
} finally { rmSync(fixture, { recursive: true, force: true }); }
console.log('Build validado: catálogo (' + cards.length + '), igual à busca, 404, exclusões, lista positiva e rejeição de links.');
