// Teste de saúde da fonte aleatória pelo modelo de Markov de dois estados ("teste do polígono").
// Compartilhado entre /senhas/ e /diceware/. Script clássico (sem import/export): expõe globalThis.QBEntropia.
//
// Base: D. Johnston, "Online Testing Entropy and Entropy Tests with a Two State Markov Model",
// SPACE 2024, LNCS 15351, Springer, https://doi.org/10.1007/978-3-031-80408-3_8
// e a dedução exata da fronteira em https://github.com/dj-on-github/polygonoht (domínio público).
//
// Em um bloco de n bits (N = n − 1 pares), x = count1/N e y = count11/N. Pelo modelo:
//   P11 = y/x,  P00 = (1 − 2x + y)/(1 − x),  P01 = (x − y)/(1 − x),  P10 = 1 − y/x
//   H∞ = −log2 max(P11, P00, √(P01·P10))   (min-entropia por bit, assintótica)
// O bloco passa se H∞ ≥ limiar. Com limiar 0,5 isso equivale às desigualdades inteiras do paper
// (AB, BC, DC e o arco 2(count1 − count11)² ≤ count1·(N − count1)), avaliadas aqui sem aproximação.
//
// Limite: os bytes vêm de crypto.getRandomValues, que já é saída de um gerador criptográfico.
// O teste pega falhas grosseiras (fonte travada, enviesada ou com bits correlacionados),
// mas não prova que a senha é imprevisível. É uma verificação de saúde, não uma certificação.
(function (raiz) {
  'use strict';

  const BLOCO_BYTES = 288;      // 2304 bits, o tamanho de bloco usado por Johnston
  const LIMIAR_PADRAO = 0.5;    // bits de min-entropia por bit
  const TENTATIVAS_PADRAO = 3;  // blocos reprovados seguidos antes de desistir

  /** Avalia um bloco de bytes. Bits lidos do mais significativo para o menos significativo. */
  function avaliarBloco(bytes, limiar = LIMIAR_PADRAO) {
    const n = bytes.length * 8;
    if (n < 2) throw new RangeError('Bloco curto demais para o teste.');
    const N = n - 1;
    let c1 = 0, c11 = 0, anterior = -1, i = 0;
    for (let k = 0; k < bytes.length; k++) {
      const b = bytes[k];
      for (let s = 7; s >= 0; s--, i++) {
        const bit = (b >> s) & 1;
        if (i < N && bit) c1++;
        if (anterior === 1 && bit === 1) c11++;
        anterior = bit;
      }
    }
    const x = c1 / N, y = c11 / N;
    let p11 = NaN, p00 = NaN, p01 = NaN, p10 = NaN, maxP = 1;
    if (x > 0 && x < 1) {
      p11 = y / x; p10 = 1 - p11;
      p00 = (1 - 2 * x + y) / (1 - x); p01 = (x - y) / (1 - x);
      maxP = Math.max(p11, p00, Math.sqrt(Math.max(0, p01 * p10)));
    }
    const hMin = maxP >= 1 ? 0 : Math.max(0, -Math.log2(maxP));
    return { bits: n, pares: N, count1: c1, count11: c11, media: x, p11, p00, p01, p10, hMin, limiar, aprovado: hMin >= limiar };
  }

  class FalhaEntropia extends Error {
    constructor(resultado) {
      super('A fonte aleatória do navegador foi reprovada no teste de saúde.');
      this.name = 'FalhaEntropia';
      this.resultado = resultado;
    }
  }

  /**
   * Fonte que só entrega bits de blocos aprovados no teste.
   * Cada bloco de 2304 bits vem de crypto.getRandomValues, é testado e, se aprovado,
   * seus bytes são consumidos 4 a 4 como Uint32. Bloco reprovado é descartado inteiro.
   */
  function criarFonteTestada(opcoes = {}) {
    const cripto = opcoes.crypto || raiz.crypto;
    const limiar = opcoes.limiar ?? LIMIAR_PADRAO;
    const blocoBytes = opcoes.blocoBytes ?? BLOCO_BYTES;
    const tentativas = opcoes.tentativas ?? TENTATIVAS_PADRAO;
    const aoTestar = opcoes.aoTestar || null;
    if (!cripto || typeof cripto.getRandomValues !== 'function') throw new TypeError('Fonte criptográfica indisponível.');
    if (blocoBytes % 4) throw new RangeError('O bloco precisa ter tamanho múltiplo de 4 bytes.');

    let pool = null, pos = 0;
    const estado = { blocos: 0, reprovados: 0, ultimo: null };

    function novoBloco() {
      let resultado = null;
      for (let t = 0; t < tentativas; t++) {
        const bloco = new Uint8Array(blocoBytes);
        cripto.getRandomValues(bloco);
        resultado = avaliarBloco(bloco, limiar);
        estado.blocos++;
        estado.ultimo = resultado;
        if (aoTestar) aoTestar(resultado, estado);
        if (resultado.aprovado) { pool = bloco; pos = 0; return; }
        estado.reprovados++;
        bloco.fill(0);
      }
      pool = null;
      throw new FalhaEntropia(resultado);
    }

    function uint32() {
      if (!pool || pos >= pool.length) novoBloco();
      const v = ((pool[pos] << 24) | (pool[pos + 1] << 16) | (pool[pos + 2] << 8) | pool[pos + 3]) >>> 0;
      pool.fill(0, pos, pos + 4);
      pos += 4;
      return v;
    }

    /** Inteiro uniforme em [0, max), com rejeição para não enviesar. */
    function inteiro(max) {
      if (!Number.isInteger(max) || max < 1 || max > 0x100000000) throw new RangeError('max inválido');
      const limite = 0x100000000 - (0x100000000 % max);
      let v;
      do { v = uint32(); } while (v >= limite);
      return v % max;
    }

    /** Descarta o que sobrou do bloco atual (os próximos bits vêm de um bloco novo e testado). */
    function descartar() { if (pool) pool.fill(0); pool = null; pos = 0; }

    return { uint32, inteiro, descartar, estado };
  }

  /** Texto curto para a interface, em português. */
  function descrever(resultado) {
    if (!resultado) return '';
    const h = resultado.hMin.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const lim = resultado.limiar.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
    return resultado.aprovado
      ? `Teste de saúde da fonte: aprovado. Min-entropia estimada de ${h} bit por bit (mínimo ${lim}) em ${resultado.bits} bits.`
      : `Teste de saúde da fonte: reprovado. Min-entropia estimada de ${h} bit por bit (mínimo ${lim}) em ${resultado.bits} bits.`;
  }

  raiz.QBEntropia = { avaliarBloco, criarFonteTestada, descrever, FalhaEntropia, BLOCO_BYTES, LIMIAR_PADRAO };
})(typeof globalThis !== 'undefined' ? globalThis : this);
