// Hash de senha — página fina: interface quebec e cálculo no worker (hash-wasm, MIT; PBKDF2 pela Web Crypto).
import * as M from './motor.js?v=1';

const $ = id => document.getElementById(id);
const DESC = {
  argon2id: 'Vencedor da Password Hashing Competition e primeira escolha do OWASP. Custa memória e CPU, o que encarece ataques com GPU.',
  scrypt: 'Também custa memória. Boa alternativa quando não há Argon2id. Com N = 2^17 e r = 8 usa 128 MiB.',
  bcrypt: 'Antigo e muito suportado. Usa só os primeiros 72 bytes da senha e salt fixo de 128 bits.',
  pbkdf2: 'Aceito pelo FIPS 140 e nativo nos navegadores, mas não custa memória. Use 600.000 iterações ou mais.'
};
const CAMPOS = {
  argon2id: { m: 'a-m', t: 'a-t', p: 'a-p', len: 'a-len' },
  scrypt: { ln: 's-ln', r: 's-r', p: 's-p', len: 's-len' },
  bcrypt: { custo: 'b-custo' },
  pbkdf2: { i: 'k-i', len: 'k-len' }
};
const KEY = 'qb-hash-senha';
let alg = 'argon2id', ultimo = null;

// ---------- Worker: um cálculo por vez; um pedido novo cancela o anterior ----------
let worker, seq = 0, pendente = null;
function novoWorker() {
  worker = new Worker(new URL('./worker.js?v=1', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.pronto || !pendente || data.id !== pendente.id) return;
    const p = pendente; pendente = null;
    data.ok ? p.resolve(data) : p.reject(new Error(data.erro));
  };
  worker.onerror = e => {
    e.preventDefault();
    const p = pendente; pendente = null; worker.terminate(); worker = null;
    p?.reject(new Error('Não foi possível carregar o motor de hash. Confira a conexão e recarregue a página.'));
  };
}
function calcular(tipo, dados) {
  if (pendente) { worker.terminate(); worker = null; pendente.reject(new Error('cancelado')); pendente = null; }
  if (!worker) novoWorker();
  return new Promise((resolve, reject) => {
    pendente = { id: ++seq, resolve, reject };
    worker.postMessage({ id: seq, tipo, dados });
  });
}

// ---------- Parâmetros ----------
function lerParams(a = alg) {
  const p = {};
  for (const [k, id] of Object.entries(CAMPOS[a])) {
    const v = $(id).value.trim();
    p[k] = v === '' ? NaN : Number(v);
  }
  if (a === 'argon2id') p.m = p.m * 1024; // a tela usa MiB; o algoritmo, KiB
  return p;
}
function escreverParams(a, p) {
  for (const [k, id] of Object.entries(CAMPOS[a])) $(id).value = a === 'argon2id' && k === 'm' ? p.m / 1024 : p[k];
}
function salvar() {
  try {
    const params = Object.fromEntries(Object.keys(CAMPOS).map(a => [a, lerParams(a)]));
    localStorage.setItem(KEY, JSON.stringify({ alg, salt: $('salt-bytes').value, params }));
  } catch {}
}
function restaurarSalvo() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  for (const a of Object.keys(CAMPOS)) {
    const salvo = s.params?.[a];
    let p = M.ALGORITMOS[a].padrao;
    if (salvo) { try { p = M.validar(a, { ...salvo }); } catch {} }
    escreverParams(a, p);
  }
  if (['8', '16', '32'].includes(s.salt)) $('salt-bytes').value = s.salt;
  if (M.ALGORITMOS[s.alg]) alg = s.alg;
}

function atualizar() {
  for (const b of document.querySelectorAll('#algoritmos [data-alg]')) b.setAttribute('aria-pressed', String(b.dataset.alg === alg));
  for (const d of document.querySelectorAll('[data-para]')) d.hidden = d.dataset.para !== alg;
  $('alg-desc').querySelector('span').textContent = DESC[alg];
  const bcrypt = alg === 'bcrypt';
  $('salt-bytes').disabled = bcrypt; $('salt-ajuda').hidden = !bcrypt;
  const p = lerParams();
  let erro = '';
  try { M.validar(alg, p); } catch (e) { erro = e.message; }
  const av = erro ? [erro] : M.avisos(alg, p);
  $('avisos').hidden = !av.length;
  $('avisos').classList.toggle('is-erro', !!erro);
  $('avisos').querySelector('span').textContent = av.join(' ');
  $('param-resumo').textContent = erro ? 'parâmetro inválido'
    : av.length ? `${M.resumo(alg, p)} · abaixo do OWASP`
    : iguaisPadrao(p) ? `padrão OWASP · ${M.resumo(alg, p)}` : M.resumo(alg, p);
  $('pepper-resumo').textContent = $('pepper').value ? 'com pepper' : 'sem pepper';
  salvar();
}
const iguaisPadrao = p => Object.entries(M.ALGORITMOS[alg].padrao).every(([k, v]) => p[k] === v);

// ---------- Gerar ----------
async function gerar(e) {
  e.preventDefault();
  const senha = $('senha').value, pepper = $('pepper').value, st = $('status-gerar');
  if (!senha) { QB.status(st, 'Digite a senha que vai virar hash.', 'error'); $('senha').focus(); return; }
  const p = lerParams();
  try { M.validar(alg, p); } catch (err) { $('parametros').open = true; QB.status(st, err.message, 'error'); return; }
  const corte = alg === 'bcrypt' && !pepper && M.bytesSenha(senha) > 72 ? ' Atenção: o bcrypt usou só os primeiros 72 bytes desta senha; use pepper ou Argon2id.' : '';
  const salt = M.novoSalt(alg === 'bcrypt' ? 16 : Number($('salt-bytes').value));
  const botao = $('gerar');
  botao.disabled = true; botao.setAttribute('aria-busy', 'true');
  QB.status(st, `Calculando ${M.ALGORITMOS[alg].nome}…`);
  try {
    const { resultado, ms } = await calcular('gerar', { alg, senha, pepper, salt, p });
    ultimo = resultado.hash;
    $('hash').textContent = ultimo;
    $('r-alg').textContent = M.ALGORITMOS[alg].nome;
    $('r-param').textContent = M.resumo(alg, p);
    $('r-salt').textContent = `${M.hex(salt)} (${salt.length * 8} bits)`;
    $('r-pepper').textContent = pepper ? (alg === 'argon2id' ? 'sim, como secret' : 'sim, HMAC-SHA384') : 'não';
    $('r-tempo').textContent = `${Math.round(ms).toLocaleString('pt-BR')} ms`;
    $('resultado').hidden = false;
    const lento = ms > 2000 ? ' Levou mais de 2 s: num servidor com muitos logins, considere um custo menor dentro do mínimo OWASP.' : '';
    QB.status(st, `Hash gerado em ${Math.round(ms).toLocaleString('pt-BR')} ms.${lento}${corte}`, corte ? 'error' : 'ok');
  } catch (err) {
    if (err.message !== 'cancelado') QB.status(st, err.message, 'error');
  } finally { botao.disabled = false; botao.removeAttribute('aria-busy'); }
}

// ---------- Conferir ----------
function detectar() {
  const v = $('c-hash').value.trim(), el = $('c-detectado');
  if (!v) { el.textContent = 'Aceita Argon2id, scrypt e PBKDF2-SHA256 no formato PHC, e bcrypt ($2a$, $2b$, $2y$).'; el.classList.remove('is-erro'); return; }
  try {
    const info = M.ler(v);
    el.textContent = `Detectado: ${M.ALGORITMOS[info.alg].nome}, ${M.resumo(info.alg, info.p)}.`;
    el.classList.remove('is-erro');
  } catch (e) { el.textContent = e.message; el.classList.add('is-erro'); }
}
async function conferir(e) {
  e.preventDefault();
  const st = $('status-conferir'), hash = $('c-hash').value.trim();
  if (!$('c-senha').value) { QB.status(st, 'Digite a senha.', 'error'); $('c-senha').focus(); return; }
  if (!hash) { QB.status(st, 'Cole o hash que quer conferir.', 'error'); $('c-hash').focus(); return; }
  try { M.ler(hash); } catch (err) { QB.status(st, err.message, 'error'); $('c-hash').focus(); return; }
  const botao = $('conferir');
  botao.disabled = true; botao.setAttribute('aria-busy', 'true');
  QB.status(st, 'Conferindo…');
  try {
    const { resultado: r, ms } = await calcular('conferir', { senha: $('c-senha').value, pepper: $('c-pepper').value, hash });
    const t = `${Math.round(ms).toLocaleString('pt-BR')} ms`;
    if (r.ok) QB.status(st, `Confere: a senha corresponde a este hash (${t}).`, 'ok');
    else QB.status(st, `Não confere. Verifique a senha${$('c-pepper').value ? ' e o pepper' : ' e, se o hash foi gerado com pepper, informe-o'} (${t}).`, 'error');
  } catch (err) {
    if (err.message !== 'cancelado') QB.status(st, err.message, 'error');
  } finally { botao.disabled = false; botao.removeAttribute('aria-busy'); }
}

// ---------- Eventos ----------
$('algoritmos').addEventListener('click', e => {
  const b = e.target.closest('[data-alg]');
  if (b) { alg = b.dataset.alg; atualizar(); }
});
$('parametros').addEventListener('input', atualizar);
$('restaurar').addEventListener('click', () => { escreverParams(alg, M.ALGORITMOS[alg].padrao); $('salt-bytes').value = '16'; atualizar(); QB.status($('status-gerar'), `Parâmetros de ${M.ALGORITMOS[alg].nome} de volta ao padrão OWASP.`); });
$('pepper').addEventListener('input', atualizar);
$('novo-pepper').addEventListener('click', () => {
  $('pepper').value = M.novoPepper(); atualizar();
  QB.status($('status-gerar'), 'Pepper de 256 bits gerado. Guarde-o fora do banco: sem ele, nenhum hash feito com ele confere.');
});
for (const b of document.querySelectorAll('.hs-mostrar')) b.addEventListener('click', () => {
  const alvo = $(b.dataset.alvo), ver = alvo.type === 'password';
  alvo.type = ver ? 'text' : 'password';
  b.setAttribute('aria-pressed', String(ver));
  b.querySelector('span').textContent = ver ? 'Ocultar' : 'Mostrar';
});
$('gerar-form').addEventListener('submit', gerar);
$('conferir-form').addEventListener('submit', conferir);
$('copiar').addEventListener('click', () => ultimo && QB.copy($('copiar'), ultimo, { done: 'Copiado' }));
$('levar').addEventListener('click', () => {
  if (!ultimo) return;
  $('c-hash').value = ultimo; $('c-pepper').value = $('pepper').value; detectar();
  QB.status($('status-conferir'), 'Hash e pepper copiados para cá. Digite a senha para conferir.');
  $('c-senha').focus();
});
$('c-hash').addEventListener('input', detectar);

restaurarSalvo();
atualizar();
document.documentElement.dataset.hsPronto = '1';
