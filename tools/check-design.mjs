#!/usr/bin/env node
// Guarda as regras do DESIGN.md: tamanho de texto só pela escala e cor só por token.
// Uso: node tools/check-design.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
// Exceções conscientes: [arquivo, trecho, motivo].
const LIVRE = [
  ['dias-uteis/style.css', '.uf-sigla', 'sigla dentro do mapa, em unidades do SVG'],
  ['pdf/style.css', '#FFFFFF', 'papel: branco nos dois temas'],
  ['assets/quebec/bundle.css', '::backdrop', 'véu atrás da janela']
];
const files = (function walk(dir) {
  return readdirSync(dir).flatMap(n => {
    if (n.startsWith('.') || ['node_modules', 'tools', 'tests', 'vendor', 'dist'].includes(n)) return [];
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(css|html)$/.test(n) ? [p] : [];
  });
})(root);

const erros = [];
for (const f of files) {
  const nome = relative(root, f), texto = readFileSync(f, 'utf8');
  if (nome === 'assets/quebec/tokens.css') {
    const n = new Set([...texto.matchAll(/--size-(\w+):/g)].map(m => m[1])).size;
    if (n !== 8) erros.push(`${nome}: a escala tem ${n} tamanhos; o DESIGN.md prevê 8`);
    continue;
  }
  const css = f.endsWith('.css') ? texto : [...texto.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  css.split('\n').forEach(linha => {
    if (linha.includes('@font-face') || LIVRE.some(([a, t]) => a === nome && linha.includes(t))) return;
    for (const d of linha.replace(/\/\*.*?\*\//g, '').matchAll(/(?:^|[;{\s])(font|font-size|color|background|background-color|border(?:-\w+)*|fill|stroke|outline)\s*:\s*([^;}]+)/g)) {
      const [, prop, valor] = d;
      if (/^font/.test(prop) && !/^(inherit|unset)/.test(valor) && /\d(px|rem|em|vw)/.test(valor.replace(/\/[\w.()%-]+/, '').replace(/var\([^)]*\)/g, ''))) erros.push(`${nome}: tamanho fora da escala → ${prop}: ${valor.trim()}`);
      if (/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i.test(valor) && !/^font/.test(prop)) erros.push(`${nome}: cor fora dos tokens → ${prop}: ${valor.trim()}`);
    }
  });
}
if (erros.length) { console.error(erros.join('\n') + '\nVeja DESIGN.md.'); process.exit(1); }
console.log('Design OK: textos na escala e cores nos tokens.');
