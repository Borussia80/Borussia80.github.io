// Calcula os hashes fora da thread da página, para a tela não travar durante o custo do algoritmo.
// Motor: hash-wasm (MIT) com versão fixa; mapas de importação não valem dentro de workers, por isso a URL completa.
import * as hw from 'https://cdn.jsdelivr.net/npm/hash-wasm@4.13.0/dist/index.esm.min.js';
import * as M from './motor.js?v=1';

self.onmessage = async ({ data: { id, tipo, dados } }) => {
  const t0 = performance.now();
  try {
    const resultado = tipo === 'gerar' ? { hash: await M.gerar(hw, dados) } : await M.conferir(hw, dados);
    self.postMessage({ id, ok: true, resultado, ms: performance.now() - t0 });
  } catch (e) {
    self.postMessage({ id, ok: false, erro: e?.message || String(e) });
  }
};
self.postMessage({ pronto: true });
