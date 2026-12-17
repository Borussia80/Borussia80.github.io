const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { webcrypto } = require('node:crypto');
const ctx = vm.createContext({crypto:webcrypto});
for (const path of ['lib/entropia-markov.js','lib/senhas-core.js']) vm.runInContext(fs.readFileSync(path,'utf8'), ctx);
const S = ctx.SenhasCore;
const E = ctx.QBEntropia;
const fonte = E.criarFonteTestada({crypto:webcrypto});
const classes = Object.values(S.classes);
for (const len of [8,20,64]) {
  const senha = S.gerarSenha(len, classes, fonte);
  assert.equal(senha.length,len);
  for (const classe of classes) assert.ok([...senha].some(c=>classe.includes(c)));
}
assert.match(S.gerarSenha(8,[S.classes.digits],fonte),/^\d{8}$/);
for (const len of [7,65,8.5]) assert.throws(()=>S.gerarSenha(len,classes,fonte),{name:'RangeError'});
assert.throws(()=>S.gerarSenha(20,[],fonte),{name:'RangeError'});
// Reproduz a sequência de sorteios legada, incluindo descarte e Fisher–Yates.
const chamadas=[];
const zero={descartar(){chamadas.push('descartar')},inteiro(n){chamadas.push(n);return 0}};
assert.equal(S.gerarSenha(8,[S.classes.lower,S.classes.digits],zero),'0aaaaaaa');
assert.deepEqual(chamadas,['descartar',26,10,36,36,36,36,36,36,8,7,6,5,4,3,2]);
const raw=[' AB ','ab','CD',' ', 'ef'];
const list=S.normalizarLista(raw);
assert.deepEqual(Array.from(list),['ab','cd','ef']);
const dados=S.dadosLista(list);
assert.equal(dados.quantidadeDados,1);
assert.equal(dados.bitsPorPalavra,Math.log2(3));
assert.equal(S.dadosLista(Array(7776).fill('a')).quantidadeDados,5);
// Índice 5 rejeitado da lista de 3, índice 1 aceito. Dados retornados à UI.
const seq=[5,1];
const roll=S.rolarPalavra(list,1,{inteiro(n){assert.equal(n,6);return seq.shift()}});
assert.equal(roll.word,'cd');
assert.deepEqual(Array.from(roll.faces),[2]);
const w=['ab','cd'];
assert.deepEqual(Array.from(S.aplicarRequisitos(w,{maiuscula:true,numero:true,simbolo:true},zero)),['Ab0!','cd']);
assert.deepEqual(w,['ab','cd']);
assert.deepEqual(Array.from(S.aplicarRequisitos(w,{},zero)),w);
assert.equal(S.entropiaDiceware(7,7776),7*Math.log2(7776));
assert.equal(S.entropiaDiceware(10,7776),10*Math.log2(7776));
const quebrada=E.criarFonteTestada({crypto:{getRandomValues:a=>a.fill(0)}});
assert.throws(()=>S.gerarSenha(20,classes,quebrada),E.FalhaEntropia);
assert.throws(()=>S.rolarPalavra(list,1,quebrada),E.FalhaEntropia);
console.log('Motor compartilhado Senhas/Diceware: OK');
