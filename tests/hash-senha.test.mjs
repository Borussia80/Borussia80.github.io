// Núcleo da ferramenta Hash de senha contra vetores conhecidos e contra o node:crypto.
// Uso: npm install --no-save --no-package-lock hash-wasm@4.13.0 && node tests/hash-senha.test.mjs
//      (ou HASH_WASM=<caminho do index.esm.js> para usar outra cópia do pacote)
import assert from 'node:assert/strict';
import { pbkdf2Sync, scryptSync } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import * as M from '../hash-senha/motor.js';

const hw = await import(process.env.HASH_WASM ? pathToFileURL(process.env.HASH_WASM).href : 'hash-wasm');
const salt = Uint8Array.from({ length: 16 }, (_, i) => i * 7 + 1);
const rapido = { argon2id: { m: 1024, t: 1, p: 1, len: 32 }, scrypt: { ln: 10, r: 8, p: 1, len: 32 }, bcrypt: { custo: 4 }, pbkdf2: { i: 1000, len: 32 } };

// 1. Vetor da implementação de referência do Argon2 (phc-winner-argon2, src/test.c).
{
  const ref = '$argon2id$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$CTFhFdXPJO1aFaMaO6Mm5c8y7cJHAph8ArZWb2GRPPc';
  const h = await M.gerar(hw, { alg: 'argon2id', senha: 'password', salt: new TextEncoder().encode('somesalt'), p: { m: 65536, t: 2, p: 1, len: 32 } });
  assert.equal(h, ref);
  assert.equal((await M.conferir(hw, { senha: 'password', hash: ref })).ok, true);
  assert.equal((await M.conferir(hw, { senha: 'Password', hash: ref })).ok, false);
  assert.deepEqual(M.ler(ref).p, { m: 65536, t: 2, p: 1, len: 32 });
}

// 2. Vetor do bcrypt do OpenBSD ("U*U", custo 5), também com os prefixos $2b$ e $2y$.
{
  const ref = '$2a$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW';
  for (const v of [ref, ref.replace('$2a$', '$2b$'), ref.replace('$2a$', '$2y$')]) {
    assert.equal((await M.conferir(hw, { senha: 'U*U', hash: v })).ok, true, v);
    assert.equal((await M.conferir(hw, { senha: 'U*V', hash: v })).ok, false, v);
  }
}

// 3. PBKDF2 e scrypt batem com o node:crypto (OpenSSL).
{
  const h = await M.gerar(hw, { alg: 'pbkdf2', senha: 'correto cavalo bateria', salt, p: { i: 600000, len: 32 } });
  const esperado = pbkdf2Sync('correto cavalo bateria', salt, 600000, 32, 'sha256');
  assert.equal(h, `$pbkdf2-sha256$i=600000,l=32$${M.b64(salt)}$${M.b64(esperado)}`);
  const s = await M.gerar(hw, { alg: 'scrypt', senha: 'ação', salt, p: { ln: 14, r: 8, p: 1, len: 32 } });
  const esperadoS = scryptSync('ação', salt, 32, { N: 2 ** 14, r: 8, p: 1 });
  assert.equal(s, `$scrypt$ln=14,r=8,p=1$${M.b64(salt)}$${M.b64(esperadoS)}`);
  assert.equal((await M.conferir(hw, { senha: 'ação', hash: s })).ok, true);
}

// 4. Ida e volta em todos os algoritmos, com e sem pepper; pepper errado ou ausente não confere.
for (const alg of Object.keys(rapido)) {
  for (const pepper of ['', 'pimenta-secreta']) {
    const h = await M.gerar(hw, { alg, senha: 'S3nh@ çãõ 🙂', pepper, salt, p: rapido[alg] });
    assert.equal(M.ler(h).alg, alg);
    if (alg === 'bcrypt') assert.match(h, /^\$2b\$04\$/);
    assert.equal((await M.conferir(hw, { senha: 'S3nh@ çãõ 🙂', pepper, hash: h })).ok, true, `${alg} ${pepper}`);
    assert.equal((await M.conferir(hw, { senha: 'S3nh@ çãõ 🙂', pepper: pepper ? 'outra' : 'x', hash: h })).ok, false, `${alg} pepper trocado`);
    assert.equal((await M.conferir(hw, { senha: 'S3nh@ çãõ 🙃', pepper, hash: h })).ok, false, `${alg} senha trocada`);
  }
}

// 5. Pepper por pré-hash: base64(HMAC-SHA384) = 64 caracteres, dentro dos 72 bytes do bcrypt.
assert.equal((await M.preparar('x'.repeat(500), 'p')).length, 64);
assert.equal(M.bytesSenha('ação'), 6);

// 6. Salt: tamanho pedido, valores diferentes a cada chamada; bcrypt recusa salt fora de 16 bytes.
assert.equal(M.novoSalt(32).length, 32);
assert.notEqual(M.hex(M.novoSalt()), M.hex(M.novoSalt()));
await assert.rejects(M.gerar(hw, { alg: 'bcrypt', senha: 'a', salt: M.novoSalt(8), p: { custo: 4 } }), /16 bytes/);
assert.equal(M.deB64(M.novoPepper()).length, 32);

// 7. Avisos OWASP e validação de faixa.
for (const alg of Object.keys(M.ALGORITMOS)) assert.deepEqual(M.avisos(alg, M.ALGORITMOS[alg].padrao), [], `padrão de ${alg} atende o OWASP`);
assert.deepEqual(M.avisos('argon2id', { m: 47104, t: 1, p: 1 }), []);
assert.equal(M.avisos('argon2id', { m: 19456, t: 1, p: 1 }).length, 1);
assert.deepEqual(M.avisos('scrypt', { ln: 16, r: 8, p: 2 }), []);
assert.equal(M.avisos('scrypt', { ln: 17, r: 4, p: 1 }).length, 1);
assert.equal(M.avisos('bcrypt', { custo: 9 }).length, 1);
assert.equal(M.avisos('pbkdf2', { i: 599999 }).length, 1);
assert.throws(() => M.validar('pbkdf2', { i: 1.5, len: 32 }), /inteiro/);
assert.throws(() => M.validar('argon2id', { m: 1024, t: 1, p: 4, len: 8 }), /len/);

// 8. Leitura de hashes inválidos ou fora do escopo.
assert.throws(() => M.ler('abc'), /Formato não reconhecido/);
assert.throws(() => M.ler('$argon2i$v=19$m=4096,t=3,p=1$c2FsdHNhbHQ$aGFzaA'), /só Argon2id/);
assert.throws(() => M.ler('$2b$12$curto'), /incompleto/);
assert.throws(() => M.ler('$sha512$x$y$z'), /não é aceito/);
await assert.rejects(M.conferir(hw, { senha: 'a', hash: '$pbkdf2-sha256$i=99999999,l=32$c2FsdA$aGFzaA' }), /fora da faixa/);

console.log('Hash de senha: vetores Argon2id e bcrypt, PBKDF2 e scrypt iguais ao OpenSSL, pepper, salt e avisos OWASP: OK');
