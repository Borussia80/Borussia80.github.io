(() => {
  'use strict';
  const form = document.getElementById('password-form');
  const length = document.getElementById('length');
  const output = document.getElementById('password');
  const reveal = document.getElementById('reveal');
  const copy = document.getElementById('copy');
  const status = document.getElementById('status');
  const revealLabel = (reveal.querySelector && reveal.querySelector('[data-qb-label]')) || reveal;
  const core = globalThis.SenhasCore;
  const sets = core && core.classes;
  const cryptoSource = globalThis.crypto;
  const health = document.getElementById('entropy-health');
  const E = globalThis.QBEntropia;
  // Cada bloco de 2304 bits passa pelo teste do polígono (lib/entropia-markov.js) antes de virar senha.
  let source = null;
  function message(value, error = false) {
    status.textContent = value;
    status.classList.toggle('is-error', error);
  }
  if (!cryptoSource || typeof cryptoSource.getRandomValues !== 'function' || !E || !core) {
    form.querySelector('button[type=submit]').disabled = true;
    message('Este navegador não oferece geração criptográfica de números aleatórios.', true);
    return;
  }
  source = E.criarFonteTestada({ crypto: cryptoSource });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const size = Number(length.value);
    const selected = Object.entries(sets).filter(([name]) => form.elements[name].checked).map(([, chars]) => chars);
    if (!Number.isInteger(size) || size < 8 || size > 64) { message('Escolha de 8 a 64 caracteres.', true); return; }
    if (!selected.length) { message('Marque ao menos um tipo de caractere.', true); return; }
    const before = source.estado.blocos;
    let result;
    try {
      result = core.gerarSenha(size, selected, source);
    } catch (error) {
      if (!(error instanceof E.FalhaEntropia)) throw error;
      output.value = '';
      reveal.disabled = copy.disabled = true;
      if (health) health.textContent = E.descrever(error.resultado);
      message('A fonte aleatória do navegador foi reprovada no teste de saúde. Nenhuma senha foi gerada.', true);
      return;
    }
    output.value = result;
    if (health) {
      const { blocos, reprovados, ultimo } = source.estado;
      const used = blocos - before;
      health.textContent = E.descrever(ultimo) + (used > 1 ? ` Blocos testados nesta senha: ${used}.` : '') + (reprovados ? ` Blocos descartados desde que a página abriu: ${reprovados}.` : '');
    }
    output.type = 'password';
    revealLabel.textContent = 'Mostrar';
    reveal.setAttribute('aria-pressed', 'false');
    reveal.disabled = copy.disabled = false;
    message('Senha gerada neste dispositivo.');
  });
  reveal.addEventListener('click', () => {
    const visible = output.type === 'password';
    output.type = visible ? 'text' : 'password';
    revealLabel.textContent = visible ? 'Ocultar' : 'Mostrar';
    reveal.setAttribute('aria-pressed', String(visible));
  });
  copy.addEventListener('click', async () => {
    try {
      if (globalThis.QB && QB.copy) { if (!(await QB.copy(copy, output.value))) throw Error('copy'); }
      else await navigator.clipboard.writeText(output.value);
      message('Senha copiada.');
    } catch {
      message('Não foi possível copiar automaticamente. Selecione a senha e copie pelo navegador.', true);
      output.type = 'text'; output.focus(); output.select();
    }
  });
})();
