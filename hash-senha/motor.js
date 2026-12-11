// Hash de senha — núcleo sem DOM (roda no worker e no Node).
// Argon2id, scrypt e bcrypt vêm do hash-wasm (MIT), recebido como `hw`; PBKDF2 usa a Web Crypto nativa.
// Saídas no formato PHC ($alg$params$salt$hash, Base64 sem "="), o mesmo lido por libsodium, passlib, Rust e Go.

export const ALGORITMOS = {
  argon2id: {
    nome: 'Argon2id', padrao: { m: 19456, t: 2, p: 1, len: 32 },
    limites: { m: [1024, 262144], t: [1, 10], p: [1, 4], len: [16, 64] }
  },
  scrypt: {
    nome: 'scrypt', padrao: { ln: 17, r: 8, p: 1, len: 32 },
    limites: { ln: [10, 18], r: [1, 16], p: [1, 10], len: [16, 64] }
  },
  bcrypt: {
    nome: 'bcrypt', padrao: { custo: 12 },
    limites: { custo: [4, 16] }
  },
  pbkdf2: {
    nome: 'PBKDF2-HMAC-SHA256', padrao: { i: 600000, len: 32 },
    limites: { i: [1000, 10000000], len: [16, 64] }
  }
};

// Mínimos do OWASP Password Storage Cheat Sheet (pares de custo equivalentes).
const ARGON2_MIN = [[47104, 1], [19456, 2], [12288, 3], [9216, 4], [7168, 5]];
const SCRYPT_MIN = [[17, 1], [16, 2], [15, 3], [14, 5], [13, 10]];

/** Avisos (texto) quando os parâmetros ficam abaixo do mínimo OWASP. Lista vazia = ok. */
export function avisos(alg, p) {
  const a = [];
  if (alg === 'argon2id' && !ARGON2_MIN.some(([m, t]) => p.m >= m && p.t >= t))
    a.push('Abaixo do mínimo OWASP para Argon2id (19 MiB com 2 iterações, ou 46 MiB com 1).');
  if (alg === 'scrypt' && !(p.r >= 8 && SCRYPT_MIN.some(([ln, pp]) => p.ln >= ln && p.p >= pp)))
    a.push('Abaixo do mínimo OWASP para scrypt (N = 2^17, r = 8, p = 1).');
  if (alg === 'bcrypt' && p.custo < 10) a.push('Abaixo do mínimo OWASP para bcrypt (custo 10).');
  if (alg === 'pbkdf2' && p.i < 600000) a.push('Abaixo do mínimo OWASP para PBKDF2-HMAC-SHA256 (600.000 iterações).');
  return a;
}

/** Confere tipo e faixa de cada parâmetro. Lança Error com mensagem para a pessoa. */
export function validar(alg, p) {
  const def = ALGORITMOS[alg];
  if (!def) throw new Error('Algoritmo desconhecido.');
  for (const [k, [min, max]] of Object.entries(def.limites)) {
    const v = p[k];
    if (!Number.isInteger(v) || v < min || v > max) throw new Error(`O parâmetro "${k}" deve ser um número inteiro entre ${min.toLocaleString('pt-BR')} e ${max.toLocaleString('pt-BR')}.`);
  }
  if (alg === 'argon2id' && p.m < 8 * p.p) throw new Error('A memória do Argon2id deve ter pelo menos 8 KiB por grau de paralelismo.');
  return p;
}

// ---------- Base64 do PHC: alfabeto padrão, sem "=" ----------
export function b64(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=+$/, '');
}
export function deB64(txt) {
  if (typeof txt !== 'string' || !/^[A-Za-z0-9+/]+$/.test(txt)) throw new Error('O hash tem um trecho em Base64 inválido.');
  const s = atob(txt + '='.repeat((4 - txt.length % 4) % 4));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}
export const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const utf8 = t => new TextEncoder().encode(t);

/** Tamanho da senha em bytes UTF-8 (o bcrypt ignora o que passar de 72). */
export const bytesSenha = senha => utf8(senha).length;

/** Salt aleatório da fonte criptográfica do navegador (crypto.getRandomValues). */
export function novoSalt(n = 16, cripto = globalThis.crypto) {
  return cripto.getRandomValues(new Uint8Array(n));
}

/** Pepper aleatório de 32 bytes, em Base64, para guardar fora do banco. */
export function novoPepper(cripto = globalThis.crypto) {
  return b64(cripto.getRandomValues(new Uint8Array(32)));
}

/**
 * Pepper por pré-hash (OWASP): base64(HMAC-SHA384(chave = pepper, dado = senha)).
 * São 64 caracteres ASCII, abaixo do limite de 72 bytes do bcrypt. Sem pepper, devolve a senha em UTF-8.
 */
export async function preparar(senha, pepper, cripto = globalThis.crypto) {
  if (!pepper) return utf8(senha);
  const k = await cripto.subtle.importKey('raw', utf8(pepper), { name: 'HMAC', hash: 'SHA-384' }, false, ['sign']);
  const mac = new Uint8Array(await cripto.subtle.sign('HMAC', k, utf8(senha)));
  return utf8(btoa(String.fromCharCode(...mac)));
}

async function pbkdf2(dado, salt, i, len, cripto) {
  const k = await cripto.subtle.importKey('raw', dado, 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await cripto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: i }, k, len * 8));
}

/**
 * Gera o hash. `p` = parâmetros do algoritmo; `salt` = Uint8Array (o bcrypt exige 16 bytes).
 * O Argon2id recebe o pepper no campo "secret" do próprio algoritmo (RFC 9106); os outros, por pré-hash HMAC.
 */
export async function gerar(hw, { alg, senha, pepper = '', salt, p }, cripto = globalThis.crypto) {
  validar(alg, p);
  if (alg === 'argon2id') {
    return hw.argon2id({ password: utf8(senha), salt, secret: pepper ? utf8(pepper) : undefined,
      iterations: p.t, memorySize: p.m, parallelism: p.p, hashLength: p.len, outputType: 'encoded' });
  }
  const dado = await preparar(senha, pepper, cripto);
  if (alg === 'bcrypt') {
    if (salt.length !== 16) throw new Error('O bcrypt usa salt de exatamente 16 bytes (128 bits).');
    // O hash-wasm escreve $2a$; com a senha limitada a 72 bytes o cálculo é idêntico ao $2b$, o prefixo atual do OpenBSD.
    const h = await hw.bcrypt({ password: dado.slice(0, 72), salt, costFactor: p.custo, outputType: 'encoded' });
    return h.replace(/^\$2a\$/, '$2b$');
  }
  if (alg === 'scrypt') {
    const h = await hw.scrypt({ password: dado, salt, costFactor: 2 ** p.ln, blockSize: p.r, parallelism: p.p, hashLength: p.len, outputType: 'binary' });
    return `$scrypt$ln=${p.ln},r=${p.r},p=${p.p}$${b64(salt)}$${b64(h)}`;
  }
  const h = await pbkdf2(dado, salt, p.i, p.len, cripto);
  return `$pbkdf2-sha256$i=${p.i},l=${p.len}$${b64(salt)}$${b64(h)}`;
}

/** Lê um hash PHC ou bcrypt e devolve { alg, p, salt, hash } (no bcrypt, salt e hash ficam com a biblioteca). */
export function ler(texto) {
  const h = String(texto).trim();
  let m;
  if ((m = h.match(/^\$2[abxy]\$(\d\d)\$[./A-Za-z0-9]{53}$/))) return { alg: 'bcrypt', p: { custo: +m[1] } };
  if (/^\$2/.test(h)) throw new Error('Hash bcrypt incompleto: ele tem 60 caracteres e começa por $2b$, $2a$ ou $2y$.');
  const partes = h.split('$');
  if (partes[0] !== '' || partes.length < 5) throw new Error('Formato não reconhecido. Cole o hash inteiro, começando por "$".');
  const [, id, ...resto] = partes;
  const kv = s => Object.fromEntries((s || '').split(',').map(x => x.split('=')).map(([k, v]) => [k, Number(v)]));
  if (id === 'argon2id') {
    const [ver, params, salt, hash] = resto;
    if (ver !== 'v=19' || !hash) throw new Error('Argon2id: só a versão 19 (0x13) é aceita.');
    const q = kv(params), bin = deB64(hash);
    return { alg: 'argon2id', p: { m: q.m, t: q.t, p: q.p, len: bin.length }, salt: deB64(salt), hash: bin };
  }
  if (id === 'scrypt' || id === 'pbkdf2-sha256') {
    const [params, salt, hash] = resto;
    const q = kv(params), bin = deB64(hash);
    const p = id === 'scrypt' ? { ln: q.ln, r: q.r, p: q.p, len: bin.length } : { i: q.i, len: bin.length };
    return { alg: id === 'scrypt' ? 'scrypt' : 'pbkdf2', p, salt: deB64(salt), hash: bin };
  }
  if (/^argon2(i|d)$/.test(id)) throw new Error(`Este hash é ${id}; a ferramenta confere só Argon2id.`);
  throw new Error(`O algoritmo "${id}" não é aceito aqui. Use Argon2id, scrypt, bcrypt ou PBKDF2-SHA256.`);
}

const iguais = (a, b) => a.length === b.length && a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0;

/** Confere a senha contra o hash. Devolve { ok, alg, p }. */
export async function conferir(hw, { senha, pepper = '', hash }, cripto = globalThis.crypto) {
  const info = ler(hash);
  const { alg, p } = info;
  const h = String(hash).trim();
  let ok;
  if (alg !== 'bcrypt') {
    // Não deixa um hash colado travar o navegador com custo exagerado.
    for (const [k, [min, max]] of Object.entries(ALGORITMOS[alg].limites))
      if (!(p[k] >= min && p[k] <= max)) throw new Error(`O parâmetro "${k}" do hash está fora da faixa aceita aqui (${min.toLocaleString('pt-BR')} a ${max.toLocaleString('pt-BR')}).`);
  } else if (p.custo > 16) throw new Error('Custo de bcrypt acima de 16 não é conferido aqui.');
  if (alg === 'argon2id') ok = await hw.argon2Verify({ password: utf8(senha), hash: h, secret: pepper ? utf8(pepper) : undefined });
  else if (alg === 'bcrypt') {
    const dado = (await preparar(senha, pepper, cripto)).slice(0, 72);
    ok = await hw.bcryptVerify({ password: dado, hash: h.replace(/^\$2[xy]\$/, '$2b$') });
  } else {
    const dado = await preparar(senha, pepper, cripto);
    const calc = alg === 'scrypt'
      ? await hw.scrypt({ password: dado, salt: info.salt, costFactor: 2 ** p.ln, blockSize: p.r, parallelism: p.p, hashLength: p.len, outputType: 'binary' })
      : await pbkdf2(dado, info.salt, p.i, p.len, cripto);
    ok = iguais(calc, info.hash);
  }
  return { ok, alg, p };
}

/** Texto curto dos parâmetros, para a tela. */
export function resumo(alg, p) {
  const n = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  if (alg === 'argon2id') return `${n(p.m / 1024)} MiB · ${p.t} iteraç${p.t === 1 ? 'ão' : 'ões'} · paralelismo ${p.p}`;
  if (alg === 'scrypt') return `N = 2^${p.ln} · r = ${p.r} · p = ${p.p} (${n(128 * 2 ** p.ln * p.r / 1048576)} MiB)`;
  if (alg === 'bcrypt') return `custo ${p.custo} (2^${p.custo} rodadas)`;
  return `${n(p.i)} iterações`;
}
