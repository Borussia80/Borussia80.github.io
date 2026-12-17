// Base comum dos testes de ponta a ponta (Playwright): servidor estático em dist/.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };

// Subconjunto da sintaxe Pages usado pelo portal: caminhos exatos, splats,
// regras em ordem, concatenação por vírgula e remoção de cabeçalho.
function parseHeaders(source) {
  const rules = [];
  let rule;
  for (const line of source.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      if (!/^\/[\w./*-]*$/.test(line) || (line.match(/\*/g) || []).length > 1)
        throw Error('Regra _headers não suportada nos testes: ' + line);
      const pattern = line.split('*').map(x => x.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')).join('.*');
      rule = { match: new RegExp('^' + pattern + '$'), headers: [] };
      rules.push(rule);
      continue;
    }
    if (!rule) throw Error('Cabeçalho sem regra');
    const value = line.trim();
    if (value.startsWith('! ')) rule.headers.push([value.slice(2).toLowerCase(), null]);
    else {
      const i = value.indexOf(':');
      if (i < 1) throw Error('Cabeçalho inválido: ' + line);
      rule.headers.push([value.slice(0, i).toLowerCase(), value.slice(i + 1).trim()]);
    }
  }
  return pathname => {
    const out = {};
    for (const r of rules) if (r.match.test(pathname)) for (const [key, value] of r.headers) {
      if (value === null) delete out[key];
      else out[key] = out[key] ? out[key] + ', ' + value : value;
    }
    return out;
  };
}

/** Sobe um servidor estático em porta livre de 127.0.0.1. Devolve o http.Server já escutando. */
function serve(root = path.join(ROOT, 'dist')) {
  if (!fs.existsSync(path.join(root, '404.html'))) throw Error('Gere dist/ com node tools/build-site.mjs antes dos testes.');
  const headers = parseHeaders(fs.readFileSync(path.join(root, '_headers'), 'utf8'));
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://x').pathname;
    const security = headers(pathname);
    let file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403).end(); return; }
    // Cloudflare Pages redireciona index.html de diretórios para a URL canônica.
    // Sem esta regra a regressão v17 do Diceware só aparecia depois do deploy.
    if (pathname.endsWith('/index.html') && fs.existsSync(file)) {
      res.writeHead(308, { Location: pathname.slice(0, -'index.html'.length) + new URL(req.url, 'http://x').search }).end();
      return;
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404, { ...security, 'Content-Type': TYPES['.html'] }).end(fs.readFileSync(path.join(root, '404.html'))); return; }
      res.writeHead(200, { ...security, 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(data);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// Captura requisições inclusive workers via contexto; page.on cobre a página.
async function monitorRequests(context, base) {
  const violations = [];
  await context.exposeBinding('__quebecReportCsp', (_, e) => violations.push(e));
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', e => {
      window.__quebecReportCsp({ directive: e.effectiveDirective, blocked: e.blockedURI });
    });
  });
  context.on('console', m => {
    if (/content security policy|content-security-policy/i.test(m.text()) && /violat|refused|block/i.test(m.text())) violations.push(m.text());
  });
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
    require('node:assert/strict').deepEqual(violations, [], 'Violações de CSP');
    require('node:assert/strict').deepEqual([...external], [], 'Requisições externas');
    require('node:assert/strict').deepEqual([...missing], [], 'Recursos locais ausentes');
  };
}
module.exports = { ROOT, TYPES, serve, monitorRequests, parseHeaders };
