// Listas locais: audit7776/audit1296 auditadas (ver AUDITORIA-LISTAS.md).
const DEFAULT_LIST = 'audit7776';
// Avisos em linguagem simples; o detalhe técnico (selo da auditoria) fica em "Como funciona".
const LIST_NOTICES = {
  audit7776: '✓ Lista auditada: 7.776 palavras sem acento, sem palavras parecidas entre si.',
  audit1296: '✓ Lista auditada de 1.296 palavras curtas (4–7 letras). Cada palavra vale menos, então use pelo menos 8 palavras.'
};
let activeListId = DEFAULT_LIST;
let activeListName = '';
let lastPresetId = DEFAULT_LIST;


// ─── Estado da wordlist (recalculado a cada carga) ───
let WORDS = [], N = 0, bitsPerWord = 0, DICE_COUNT = 5;

// Normaliza, remove duplicatas e recalcula toda a matemática derivada.
function loadWordlist(raw){
  const clean = SenhasCore.normalizarLista(raw);
  if(clean.length < 2){ return false; }

  WORDS = clean;
  const dados = SenhasCore.dadosLista(WORDS);
  N = dados.tamanho;
  bitsPerWord = dados.bitsPorPalavra;
  DICE_COUNT = dados.quantidadeDados;

  document.title = 'Diceware | quebec';
  document.getElementById('listSizeInfo').textContent = N.toLocaleString('pt-BR');
  document.getElementById('bitsPerWordInfo').textContent = bitsPerWord.toFixed(2);
  document.getElementById('recommendedWords').textContent = Math.ceil(77 / bitsPerWord);
  document.getElementById('diceInfo').textContent = DICE_COUNT;
  document.getElementById('rejectInfo').textContent =
    (100 * (1 - N / Math.pow(6, DICE_COUNT))).toFixed(1) + '%';

  initDice();
  return true;
}

// Rola os dados e converte o resultado em índice da lista.
// Códigos que caem fora da lista são rejeitados e rolados novamente,
// preservando a distribuição uniforme.
function rollWord(){
  return SenhasCore.rolarPalavra(WORDS, DICE_COUNT, FONTE);
}

// ─── RNG: bits de crypto.getRandomValues testados em blocos de 2304 bits ───
// Cada bloco passa pelo teste do polígono (modelo de Markov de dois estados, ../lib/entropia-markov.js)
// antes de ser usado; bloco reprovado é descartado. Inteiro uniforme em [0, max) com rejeição.
const FONTE = QBEntropia.criarFonteTestada({ crypto });
// A animação dos dados não precisa da fonte testada: usa crypto direto e não gasta os bits da senha.
const ANIM_BUF = new Uint8Array(1);
function animFace(){ do { crypto.getRandomValues(ANIM_BUF); } while (ANIM_BUF[0] >= 252); return ANIM_BUF[0] % 6 + 1; }

const UI = {
  diceRow: document.getElementById('diceRow'),
  status: document.getElementById('status'),
  passBox: document.getElementById('passBox'),
  passText: document.getElementById('passText'),
  genBtn: document.getElementById('genBtn'),
  copyBtn: document.getElementById('copyBtn'),
  wordSlider: document.getElementById('wordSlider'),
  wordValue: document.getElementById('wordValue'),
  entropy: document.getElementById('entropy'),
  health: document.getElementById('entropyHealth'),
  strength: document.getElementById('strength'),
  chars: document.getElementById('chars'),
  wordsStat: document.getElementById('words'),
  reqUpper: document.getElementById('reqUpper'),
  reqNumber: document.getElementById('reqNumber'),
  reqSpecial: document.getElementById('reqSpecial'),
  sepBtns: document.querySelectorAll('.sep-btn')
};
let separator = ' ';

const DOT_PATTERNS = {1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};

function createDice(){
  const d = document.createElement('div');
  d.className = 'dice';
  d.innerHTML = '<div class="dot"></div>'.repeat(9);
  return d;
}
function setDiceValue(dice, val){
  const dots = dice.querySelectorAll('.dot');
  dots.forEach((dot, i)=> dot.classList.toggle('show', DOT_PATTERNS[val].includes(i)));
}
let DICE = [];
function initDice(){
  UI.diceRow.innerHTML = '';
  DICE = Array.from({length: DICE_COUNT}, () => {
    const d = createDice();
    setDiceValue(d, 6);
    UI.diceRow.appendChild(d);
    return d;
  });
}

async function animateRoll(finalFaces){
  DICE.forEach(d => d.classList.add('rolling'));
  for(let s=0; s<9; s++){
    DICE.forEach(d => setDiceValue(d, animFace()));
    await new Promise(r => setTimeout(r, 70));
  }
  DICE.forEach((d, i) => {
    d.classList.remove('rolling');
    setDiceValue(d, finalFaces[i]);
  });
}
// Limiares de força (convenção própria desta ferramenta, não um padrão universal)
const STRENGTH_TIERS = [
  [128, 'Extrema'],
  [100, 'Excelente'],
  [70,  'Forte'],
  [50,  'Razoável'],
  [0,   'Fraca']
];

function updateStats(wordCount, totalChars){
  // Apenas a entropia da seleção aleatória de palavras conta para a força.
  // Bits vindos de requisitos de site são deliberadamente excluídos.
  const wordBits = SenhasCore.entropiaDiceware(wordCount, N);
  UI.entropy.textContent = wordBits.toFixed(1);
  UI.chars.textContent = totalChars;
  UI.wordsStat.textContent = wordCount;
  UI.strength.textContent = STRENGTH_TIERS.find(([min]) => wordBits >= min)[1];
  document.getElementById('strengthLine').hidden = false;
}

// Modificações puramente para compatibilidade com sites que exigem
// regras de composição. Não aumentam a força fundamental da frase-senha
// (NIST SP 800-63B desaconselha exigir essas regras).
function applyRequirements(words){
  return SenhasCore.aplicarRequisitos(words, {
    maiuscula: UI.reqUpper.checked,
    numero: UI.reqNumber.checked,
    simbolo: UI.reqSpecial.checked
  }, FONTE);
}

async function generatePassword(){
  const count = parseInt(UI.wordSlider.value);
  UI.genBtn.disabled = true;
  UI.copyBtn.disabled = true;
  UI.passBox.classList.remove('active');
  UI.passText.innerHTML = '<span class="password-placeholder">Gerando...</span>';
  UI.status.classList.remove('visible');

  const chosen = [];
  const blocosAntes = FONTE.estado.blocos;
  let pass;
  FONTE.descartar();
  try {
  for(let i=0;i<count;i++){
    UI.status.textContent = `Rolando ${DICE_COUNT} dados para a palavra ${i+1}/${count}...`;
    UI.status.classList.add('visible');

    const { word, faces } = rollWord();
    await animateRoll(faces);

    chosen.push(word);

    UI.status.textContent = `Palavra ${i+1}/${count} sorteada ✓`;
    UI.passText.textContent = '•'.repeat(chosen.join(separator).length);
    await new Promise(r=>setTimeout(r,350));
  }

  pass = applyRequirements(chosen).join(separator);
  } catch (erro) {
    if (!(erro instanceof QBEntropia.FalhaEntropia)) throw erro;
    DICE.forEach(d => d.classList.remove('rolling'));
    UI.passText.innerHTML = '<span class="password-placeholder">Nenhuma senha gerada</span>';
    UI.status.textContent = 'A fonte aleatória do navegador foi reprovada no teste de saúde. Nenhuma senha foi gerada.';
    UI.status.classList.add('visible');
    UI.health.textContent = QBEntropia.descrever(erro.resultado);
    UI.genBtn.disabled = false;
    return;
  }
  UI.passText.textContent = pass;
  UI.passBox.classList.add('active');
  UI.status.textContent = 'Senha gerada.';
  updateStats(chosen.length, pass.length);
  const { blocos, reprovados, ultimo } = FONTE.estado;
  const usados = blocos - blocosAntes;
  UI.health.textContent = QBEntropia.descrever(ultimo) + (usados > 1 ? ` Blocos testados nesta senha: ${usados}.` : '') + (reprovados ? ` Blocos descartados desde que a página abriu: ${reprovados}.` : '');
  UI.genBtn.disabled = false;
  UI.copyBtn.disabled = false;
}

UI.wordSlider.addEventListener('input', e=>{ UI.wordValue.textContent = e.target.value; UI.wordSlider.setAttribute('aria-valuenow', e.target.value); });
UI.genBtn.addEventListener('click', generatePassword);
UI.copyBtn.addEventListener('click', ()=>{
  // Botão de copiar do sistema: clipboard com alternativa e estado confirmado (.is-done).
  QB.copy(UI.copyBtn, UI.passText.textContent, { done: 'Copiado', fail: 'Falhou' });
});
UI.sepBtns.forEach(btn=>{
  btn.addEventListener('click', ()=>{
    UI.sepBtns.forEach(b=>{ b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
    separator = btn.dataset.sep;
  });
});

document.getElementById('discreetMode').addEventListener('change', e => {
  const hidden = e.target.checked;
  UI.diceRow.classList.toggle('discreet', hidden);
  UI.passText.classList.toggle('password-hidden', hidden);
  UI.passText.setAttribute('aria-label', hidden ? 'Frase-senha oculta pelo modo discreto' : 'Frase-senha gerada');
  UI.passText.setAttribute('aria-hidden', hidden ? 'true' : 'false');
});

function restoreSelectedList(){
  let id = document.getElementById('listPreset').value;
  if(id === 'custom') { id = lastPresetId; document.getElementById('listPreset').value = id; }
  lastPresetId = id;
  if(!window.DICEWARE_LISTS[id]) { id = DEFAULT_LIST; document.getElementById('listPreset').value = id; lastPresetId = id; }
  const preset = window.DICEWARE_LISTS[id];
  document.getElementById('listNotice').textContent = LIST_NOTICES[id] || '';
  activeListId = id;
  activeListName = preset.name;
  loadWordlist(preset.words);
  const status = document.getElementById('loadStatus');
  status.textContent = '';
  status.classList.remove('is-ok', 'is-error');
  document.getElementById('wordlistFile').value = '';
}
document.getElementById('listPreset').addEventListener('change', restoreSelectedList);
document.getElementById('restoreListBtn').addEventListener('click', restoreSelectedList);

// Importa uma wordlist externa (.txt, uma palavra por linha).
// O arquivo é lido localmente pelo navegador — nada é enviado a servidores.
document.getElementById('wordlistFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  const status = document.getElementById('loadStatus');
  if(!file) return;
  try {
    const text = await file.text();
    const raw = text.split(/[\r\n,;]+/);
    if(loadWordlist(raw)){
      document.getElementById('listPreset').value = 'custom';
      activeListId = 'custom'; activeListName = file.name;
      document.getElementById('listNotice').textContent = '';
      status.textContent = `✓ ${file.name} — ${N.toLocaleString('pt-BR')} palavras únicas`;
      status.classList.add('is-ok');
    } else {
      status.textContent = '✗ arquivo sem palavras válidas';
      status.classList.remove('is-ok'); status.classList.add('is-error');
    }
  } catch {
    status.textContent = '✗ falha ao ler o arquivo';
    status.classList.remove('is-ok'); status.classList.add('is-error');
  }
});

restoreSelectedList();
