// Motores puros de Senhas e Diceware. Sem DOM, armazenamento ou rede.
// A fonte injetada deve ser a fonte criptográfica testada de entropia-markov.js.
// A separação é intencional: a UI mantém estado, animação, clipboard e mensagens.
(function (raiz) {
  'use strict';

  const classes = Object.freeze({
    lower: 'abcdefghijklmnopqrstuvwxyz',
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    digits: '0123456789',
    symbols: '!@#$%&*+-=?_'
  });
  const especiais = '!#$%&*+.:;?@';

  // Mantém a distribuição, a ordem dos sorteios e Fisher–Yates do gerador anterior.
  function gerarSenha(tamanho, selecionadas, fonte) {
    if (!Number.isInteger(tamanho) || tamanho < 8 || tamanho > 64 ||
        !Array.isArray(selecionadas) || !selecionadas.length ||
        selecionadas.length > tamanho || selecionadas.some(c => !Object.values(classes).includes(c))) {
      throw new RangeError('Configuração de senha inválida.');
    }
    const pool = selecionadas.join('');
    fonte.descartar();
    const escolher = c => c[fonte.inteiro(c.length)];
    const caracteres = selecionadas.map(escolher);
    while (caracteres.length < tamanho) caracteres.push(escolher(pool));
    for (let i = caracteres.length - 1; i > 0; i--) {
      const j = fonte.inteiro(i + 1);
      [caracteres[i], caracteres[j]] = [caracteres[j], caracteres[i]];
    }
    return caracteres.join('');
  }

  function normalizarLista(raw) {
    return [...new Set(raw.map(w => w.trim().toLowerCase()).filter(Boolean))];
  }

  function dadosLista(palavras) {
    const tamanho = palavras.length;
    if (tamanho < 2) throw new RangeError('Lista curta demais.');
    const bitsPorPalavra = Math.log2(tamanho);
    let quantidadeDados = 0, espaco = 1;
    while (espaco < tamanho) { espaco *= 6; quantidadeDados++; }
    return { tamanho, bitsPorPalavra, quantidadeDados };
  }

  // Um sorteio por vez para preservar a animação existente do Diceware.
  function rolarPalavra(palavras, quantidadeDados, fonte) {
    if (palavras.length < 2 || !Number.isInteger(quantidadeDados) ||
        quantidadeDados < 1 || Math.pow(6, quantidadeDados) < palavras.length) {
      throw new RangeError('Configuração de Diceware inválida.');
    }
    let faces, index;
    do {
      faces = Array.from({ length: quantidadeDados }, () => fonte.inteiro(6) + 1);
      index = faces.reduce((acc, f) => acc * 6 + (f - 1), 0);
    } while (index >= palavras.length);
    return { word: palavras[index], faces };
  }

  // Requisitos de compatibilidade não entram no cálculo de força.
  function aplicarRequisitos(palavras, requisitos, fonte) {
    const w = palavras.slice();
    const pick = () => fonte.inteiro(w.length);
    if (requisitos.maiuscula) {
      const i = pick();
      w[i] = w[i].charAt(0).toUpperCase() + w[i].slice(1);
    }
    if (requisitos.numero) {
      const i = pick();
      w[i] += fonte.inteiro(10);
    }
    if (requisitos.simbolo) {
      const i = pick();
      w[i] += especiais[fonte.inteiro(especiais.length)];
    }
    return w;
  }

  // Entropia teórica da seleção de palavras geradas, não da senha digitada.
  function entropiaDiceware(quantidade, tamanhoLista) {
    return quantidade * Math.log2(tamanhoLista);
  }

  raiz.SenhasCore = Object.freeze({
    classes, gerarSenha, normalizarLista, dadosLista, rolarPalavra,
    aplicarRequisitos, entropiaDiceware
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
