import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const code=ts.transpileModule(readFileSync(new URL('../src/lib/casting-presentiel/portrait.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ex={};new Function('require','exports',code)(()=>({pickPortrait:(photos)=>photos?.find(p=>p.type==='portrait')??null}),ex);
test('Présentiel : photo de la fiche, sinon photo de casting de CE projet seulement', ()=>{
  const entrees=new Set(['e1']);
  assert.equal(ex.portraitPresentiel([{type:'portrait',url:'fiche'},{type:'casting',url:'c',casting_entry_id:'e1'}],'p',entrees),'fiche');
  assert.equal(ex.portraitPresentiel([{type:'casting',url:'autre',casting_entry_id:'e9'},{type:'casting',url:'c',casting_entry_id:'e1'}],'p',entrees),'c');
  assert.equal(ex.portraitPresentiel([{type:'casting',url:'autre',casting_entry_id:'e9'}],'p',entrees),null);
});
