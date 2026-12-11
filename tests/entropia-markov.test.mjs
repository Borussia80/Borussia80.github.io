// Testes do teste de saúde da fonte (lib/entropia-markov.js): modelo de Markov de dois estados / teste do polígono.
// Uso: node tests/entropia-markov.test.mjs
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import '../lib/entropia-markov.js';

const E = globalThis.QBEntropia;
const bloco = (f) => Uint8Array.from({ length: E.BLOCO_BYTES }, (_, i) => f(i));

// Fontes quebradas: travada em 0, travada em 1, alternando 0101…, muito enviesada.
assert.equal(E.avaliarBloco(bloco(() => 0x00)).aprovado, false, 'tudo zero');
assert.equal(E.avaliarBloco(bloco(() => 0xff)).aprovado, false, 'tudo um');
const alt = E.avaliarBloco(bloco(() => 0x55));
assert.equal(alt.aprovado, false, 'alternado'); assert.ok(alt.hMin < 0.01);
assert.equal(E.avaliarBloco(bloco((i) => (i % 8 ? 0x00 : 0x01))).aprovado, false, 'quase tudo zero');

// Gerador de Markov com P01 e P10 conhecidos: a estimativa deve ficar perto da entropia teórica.
function markov(p01, p10, rnd) {
  const out = new Uint8Array(E.BLOCO_BYTES * 16); let bit = 0;
  for (let k = 0; k < out.length; k++) {
    let v = 0;
    for (let s = 0; s < 8; s++) { const u = rnd(); bit = bit ? (u < p10 ? 0 : 1) : (u < p01 ? 1 : 0); v = (v << 1) | bit; }
    out[k] = v;
  }
  return out;
}
let semente = 12345;
const rnd = () => ((semente = (semente * 1103515245 + 12345) >>> 0) / 2 ** 32);
const teorico = (p01, p10) => -Math.log2(Math.max(1 - p10, 1 - p01, Math.sqrt(p01 * p10)));
for (const [p01, p10] of [[0.5, 0.5], [0.2, 0.2], [0.9, 0.9], [0.3, 0.6]]) {
  const r = E.avaliarBloco(markov(p01, p10, rnd));
  assert.ok(Math.abs(r.hMin - teorico(p01, p10)) < 0.05, `H estimada ${r.hMin} vs teórica ${teorico(p01, p10)}`);
}
// Fonte correlacionada (P01 = P10 = 0,1, H ≈ 0,15) é reprovada; fonte com H ≈ 0,74 passa.
assert.equal(E.avaliarBloco(markov(0.1, 0.1, rnd).subarray(0, E.BLOCO_BYTES)).aprovado, false);
assert.equal(E.avaliarBloco(markov(0.4, 0.4, rnd).subarray(0, E.BLOCO_BYTES)).aprovado, true);

// Equivalência com a forma inteira do paper em H = 0,5: arco 2(c1 − c11)² ≤ c1(N − c1) e as retas AB, BC, DC.
for (let t = 0; t < 2000; t++) {
  const r = E.avaliarBloco(markov(rnd(), rnd(), rnd).subarray(0, E.BLOCO_BYTES));
  const N = r.pares, c1 = r.count1, c11 = r.count11, p = Math.SQRT1_2;
  const inteiro = 2 * (c1 - c11) ** 2 <= c1 * (N - c1) && c11 <= p * c1 && c11 <= (2 - p) * c1 - (1 - p) * N && c11 >= 2 * c1 - N;
  const perto = Math.abs(r.hMin - 0.5) < 1e-9;
  if (!perto && c1 > 0 && c1 < N) assert.equal(r.aprovado, inteiro, `c1=${c1} c11=${c11}`);
}

// Dados bons de crypto.getRandomValues: nenhuma reprovação em 5000 blocos.
for (let t = 0; t < 5000; t++) {
  const b = new Uint8Array(E.BLOCO_BYTES); webcrypto.getRandomValues(b);
  assert.ok(E.avaliarBloco(b).aprovado);
}

// Fonte testada: uniformidade básica e uso só de blocos aprovados.
const fonte = E.criarFonteTestada({ crypto: webcrypto });
const contagem = new Array(6).fill(0);
for (let i = 0; i < 60000; i++) contagem[fonte.inteiro(6)]++;
for (const c of contagem) assert.ok(Math.abs(c - 10000) < 500, `contagem ${c}`);
assert.equal(fonte.estado.reprovados, 0);

// Fonte quebrada: descarta os blocos e lança FalhaEntropia, sem devolver número.
const quebrada = { getRandomValues: (a) => a.fill(0) };
const fq = E.criarFonteTestada({ crypto: quebrada });
assert.throws(() => fq.inteiro(10), E.FalhaEntropia);
assert.equal(fq.estado.reprovados, 3);

// Fonte que falha uma vez e depois volta: o bloco ruim é descartado e o próximo é usado.
let primeira = true;
const intermitente = { getRandomValues: (a) => (primeira ? (primeira = false, a.fill(0)) : webcrypto.getRandomValues(a)) };
const fi = E.criarFonteTestada({ crypto: intermitente });
fi.inteiro(100);
assert.equal(fi.estado.reprovados, 1); assert.equal(fi.estado.blocos, 2);

assert.match(E.descrever(E.avaliarBloco(bloco(() => 0))), /reprovado/);
console.log('Teste de entropia (modelo de Markov / polígono): OK');
