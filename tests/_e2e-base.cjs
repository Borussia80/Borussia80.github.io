// Base comum dos testes de ponta a ponta (Playwright): servidor estático em dist/.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };

/** Sobe um servidor estático em porta livre de 127.0.0.1. Devolve o http.Server já escutando. */
function serve(root = path.join(ROOT, 'dist')) {
  if (!fs.existsSync(path.join(root, '404.html'))) throw Error('Gere dist/ com node tools/build-site.mjs antes dos testes.');
  const server = http.createServer((req, res) => {
    let file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404, { 'Content-Type': TYPES['.html'] }).end(fs.readFileSync(path.join(root, '404.html'))); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(data);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// Captura requisições inclusive workers via contexto; page.on cobre a página.
function monitorRequests(context, base) {
  const external = new Set(), missing = new Set();
  const observe = request => {
    const url = new URL(request.url());
    if (['http:', 'https:'].includes(url.protocol) && url.origin !== new URL(base).origin)
      external.add(url.href);
  };
  context.on('request', observe);
  context.on('page', page => page.on('request', observe));
  context.on('response', response => {
    if (response.status() >= 400 && new URL(response.url()).origin === new URL(base).origin)
      missing.add(response.url());
  });
  return () => {
    require('node:assert/strict').deepEqual([...external], [], 'Requisições externas');
    require('node:assert/strict').deepEqual([...missing], [], 'Recursos locais ausentes');
  };
}
module.exports = { ROOT, TYPES, serve, monitorRequests };
