// Somente importmaps declarados e revisados podem receber hash. Não autoriza
// automaticamente novos scripts inline; alterações exigem revisão do código.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
export const SECURITY_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; worker-src 'self'; manifest-src 'self'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
const approved = {
  '3d/index.html': { imports: {
    three: '/assets/vendor/three-0.170.0/build/three.module.min.js',
    'three/addons/': '/assets/vendor/three-0.170.0/examples/jsm/'
  }},
  'eisenhower/index.html': { imports: {
    sortablejs: '/assets/vendor/sortablejs-1.15.7/modular/sortable.core.esm.js'
  }}
};
export function generateHeaders(root, files) {
  const hashes = [], encountered = new Set();
  for (const name of files.filter(f => f.endsWith('.html'))) {
    // HTML normaliza CRLF/CR em LF antes de avaliar o conteúdo inline.
    const html = readFileSync(join(root, name), 'utf8').replace(/\r\n?/g, '\n');
    for (const [, attrs, contents] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
      if (/\bsrc\s*=\s*["'][^"']+["']/i.test(attrs)) {
        const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(attrs)[1];
        if (!/^(?!\/\/)(?![a-z][a-z0-9+.-]*:)[\w./-]+(?:\?[^\s"']+)?$/i.test(src) || contents.trim())
          throw Error('Script externo ou conteúdo indevido: ' + name);
        continue;
      }
      if (!/^\s*type\s*=\s*["']importmap["']\s*$/i.test(attrs) || !approved[name] || encountered.has(name))
        throw Error('Script inline sem autorização: ' + name);
      if (JSON.stringify(JSON.parse(contents)) !== JSON.stringify(approved[name]))
        throw Error('Importmap alterado sem revisão da lista: ' + name);
      encountered.add(name);
      hashes.push("'sha256-" + createHash('sha256').update(contents).digest('base64') + "'");
    }
  }
  for (const name of Object.keys(approved)) if (!encountered.has(name)) throw Error('Importmap ausente: ' + name);
  const template = readFileSync(join(root, '_headers'), 'utf8');
  const output = template.replaceAll('{{IMPORTMAP_HASHES}}', hashes.join(' ')).replaceAll('{{SECURITY_CSP}}', SECURITY_CSP);
  if (/\{\{\w+\}\}/.test(output) || output.split('\n').some(line => line.length > 2000))
    throw Error('Template _headers inválido');
  return output;
}
