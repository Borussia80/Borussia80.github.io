#!/usr/bin/env node
// Pacote estático por lista positiva. Nunca copie a raiz ou diretórios inteiros.
import { readFileSync, readdirSync, lstatSync, mkdirSync, copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateHeaders } from './csp.mjs';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));
export function buildSite(root = projectRoot) {
  root = resolve(root);
  const manifest = JSON.parse(readFileSync(join(root, 'tools/site-public-files.json'), 'utf8'));
  const { files, excludedRootDirectories, excludedRootFiles } = manifest;
  const publishedDirs = new Set(), publishedFiles = new Set();
  const seen = new Set();
  for (const file of files) {
    if (typeof file !== 'string' || !/^[\w.-]+(?:\/[\w.-]+)*$/.test(file) ||
        file.split('/').some(part => part === '.' || part === '..') || seen.has(file))
      throw Error('Caminho inválido ou duplicado na lista de publicação: ' + file);
    seen.add(file);
    const [first] = file.split('/');
    (file.includes('/') ? publishedDirs : publishedFiles).add(first);
  }
  for (const name of [...publishedDirs, ...publishedFiles]) {
    if (excludedRootDirectories.includes(name) || excludedRootFiles.includes(name))
      throw Error('Publicação e exclusão em conflito: ' + name);
  }
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    // Também rejeita links simbólicos na raiz (inclusive dist).
    const listed = entry.isDirectory()
      ? publishedDirs.has(entry.name) || excludedRootDirectories.includes(entry.name)
      : entry.isFile() && (publishedFiles.has(entry.name) || excludedRootFiles.includes(entry.name));
    if (!listed) throw Error('Entrada não classificada na raiz: ' + entry.name);
  }
  // Valide todos os caminhos e seus ancestrais antes de remover a saída anterior.
  for (const file of files) {
    let path = root;
    const parts = file.split('/');
    for (const [i, part] of parts.entries()) {
      path = join(path, part);
      const stat = lstatSync(path);
      if (stat.isSymbolicLink() || (i === parts.length - 1 ? !stat.isFile() : !stat.isDirectory()))
        throw Error('Tipo de arquivo inválido: ' + path);
    }
  }
  // Integridade das dependências versionadas, antes de publicar.
  const vendorHashes = JSON.parse(readFileSync(join(root, 'assets/vendor/SHA256SUMS.json'), 'utf8'));
  const vendorFiles = files.filter(f => f.startsWith('assets/vendor/') &&
    !['assets/vendor/README.md', 'assets/vendor/SHA256SUMS.json'].includes(f));
  if (vendorFiles.length !== Object.keys(vendorHashes).length ||
      vendorFiles.some(f => !/^[a-f0-9]{64}$/.test(vendorHashes[f])))
    throw Error('Dependências vendor e hashes inconsistentes');
  for (const file of vendorFiles) {
    const actual = createHash('sha256').update(readFileSync(join(root, file))).digest('hex');
    if (actual !== vendorHashes[file]) throw Error('Hash SHA-256 inválido: ' + file);
  }
  const headers = generateHeaders(root, files);
  const target = join(root, 'dist');
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target);
  for (const file of files) {
    const output = join(target, file);
    mkdirSync(dirname(output), { recursive: true });
    if (file === '_headers') writeFileSync(output, headers);
    else copyFileSync(join(root, file), output);
  }
  console.log('dist/ gerado: ' + files.length + ' arquivos autorizados.');
  return target;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) buildSite();
