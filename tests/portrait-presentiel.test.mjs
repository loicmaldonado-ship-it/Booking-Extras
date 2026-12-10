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

test('Présentiel : même photo que la carte du Casting (vignette choisie, sinon portrait, sinon photo envoyée pour ce rôle)', ()=>{
  const pick=(photos)=>photos?.find(p=>p.type==='portrait')??null;
  const vig={};
  new Function('require','exports',ts.transpileModule(readFileSync(new URL('../src/lib/casting/vignette.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(()=>({pickPortrait:pick}),vig);
  const ex2={};new Function('require','exports',code)(()=>({pickPortrait:pick,photoCarteCasting:vig.photoCarteCasting}),ex2);
  const photos=[{id:'p1',type:'portrait',url:'fiche'},{id:'p2',type:'autre',url:'choisie'},{id:'p3',type:'casting',url:'role',casting_entry_id:'e1'}];
  const entrees=new Set(['e1']);
  assert.equal(ex2.portraitPresentiel(photos,'p',entrees,{id:'e1',photo_vignette_id:'p2'}),'choisie');
  assert.equal(vig.photoCarteCasting({id:'e1',photo_vignette_id:'p2'},photos,'p'),'choisie');
  assert.equal(ex2.portraitPresentiel(photos,'p',entrees,{id:'e1',photo_vignette_id:null}),'fiche');
  assert.equal(ex2.portraitPresentiel([photos[2]],'p',entrees,{id:'e1',photo_vignette_id:null}),'role');
  assert.equal(vig.photoCarteCasting({id:'e1',photo_vignette_id:null},[photos[2]],'p'),'role');
  const page=readFileSync(new URL('../src/app/casting/page.tsx',import.meta.url),'utf8');
  assert.match(page,/photoCarteCasting\(e, photosByFigurant/);
  const actions=readFileSync(new URL('../src/lib/casting/actions.ts',import.meta.url),'utf8');
  assert.match(actions,/export async function ajouterPhotoCarteCasting/);
  assert.match(actions,/checkProjetAccess\(entry\.projet_id\)\) \?\? \(await checkVisibleFigurants/);
});
