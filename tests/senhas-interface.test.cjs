const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function elemento(valor = '') {
  const classes = new Set();
  return {
    value: valor, textContent: '', innerHTML: '', disabled: false, hidden: false,
    attrs: {}, listeners: {}, children: [],
    classList: {
      add(...c){c.forEach(v=>classes.add(v))},
      remove(...c){c.forEach(v=>classes.delete(v))},
      toggle(c,flag){if(flag===undefined)flag=!classes.has(c);flag?classes.add(c):classes.delete(c)},
      contains(c){return classes.has(c)}
    },
    setAttribute(k,v){this.attrs[k]=v},
    addEventListener(k,fn){this.listeners[k]=fn},
    appendChild(e){this.children.push(e)},
    querySelectorAll(){return Array.from({length:9},()=>elemento())}
  };
}
// RNG controlado APENAS para fixtures determinísticas. O código produtivo permanece Web Crypto.
function fixtureCrypto(quebrada=false) {
  let x=0x12345678;
  return {getRandomValues(a){for(let i=0;i<a.length;i++){x^=x<<13;x^=x>>>17;x^=x<<5;a[i]=quebrada?0:x>>>0}return a}};
}
async function diceware(root='.', quebrada=false) {
  const read=p=>fs.readFileSync(path.join(root,p),'utf8');
  const ids=new Map();
  const el=id=>{if(!ids.has(id))ids.set(id,elemento());return ids.get(id)};
  el('listPreset').value='audit7776'; el('wordSlider').value='4';
  const sep=elemento();sep.dataset={sep:'-'};
  const ctx=vm.createContext({crypto:fixtureCrypto(quebrada),document:{
    getElementById:el,createElement:()=>elemento(),querySelectorAll:()=>[sep]
  },setTimeout:fn=>{fn();return 1}});
  ctx.window=ctx;
  for(const p of ['diceware/wordlists.js','lib/entropia-markov.js','lib/senhas-core.js']) {
    if(fs.existsSync(path.join(root,p)))vm.runInContext(read(p),ctx);
  }
  const script=fs.existsSync(path.join(root,'diceware/app.js')) ? read('diceware/app.js') :
    read('diceware/index.html').match(/<script>\s*\/\/ Listas locais:[\s\S]*?<\/script>/)[0].replace(/^<script>|<\/script>$/g,'');
  vm.runInContext(script,ctx);
  assert.equal(el('listSizeInfo').textContent,'7.776');
  for(const id of ['reqUpper','reqNumber','reqSpecial'])el(id).checked=true;
  sep.listeners.click();
  await el('genBtn').listeners.click();
  if(quebrada){
    assert.match(el('status').textContent,/reprovada/);
    assert.equal(el('copyBtn').disabled,true);
    assert.equal(el('genBtn').disabled,false);
    return null;
  }
  assert.equal(el('entropy').textContent,(4*Math.log2(7776)).toFixed(1));
  assert.equal(el('copyBtn').disabled,false);
  const pass=el('passText').textContent;
  assert.equal(pass.split('-').length,4);
  assert.match(pass,/[A-Z]/);assert.match(pass,/\d/);assert.match(pass,/[!#$%&*+.:;?@]/);
  el('discreetMode').listeners.change({target:{checked:true}});
  assert.equal(el('passText').attrs['aria-hidden'],'true');
  el('listPreset').value='audit1296';el('listPreset').listeners.change();
  assert.equal(el('listSizeInfo').textContent,'1.296');
  await el('wordlistFile').listeners.change({target:{files:[{name:'fixture.txt',text:async()=> ' Alfa\nBETA\nalfa\ngama'}]}});
  assert.equal(el('listSizeInfo').textContent,'3');
  assert.equal(el('listPreset').value,'custom');
  await el('genBtn').listeners.click();
  assert.equal(el('entropy').textContent,(4*Math.log2(3)).toFixed(1));
  return {pass,custom:el('passText').textContent,health:el('entropyHealth').textContent};
}
async function main(){
  const res=await diceware();
  await diceware('.',true);
  // Opcional: comparar comportamento com checkout anterior, sem imprimir senhas.
  if(process.env.SENHAS_BASELINE)assert.deepEqual(res,await diceware(process.env.SENHAS_BASELINE));
  console.log('Diceware: integração DOM simulado, listas, composição, modo discreto e falha de fonte: OK');
}
module.exports=main;
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
