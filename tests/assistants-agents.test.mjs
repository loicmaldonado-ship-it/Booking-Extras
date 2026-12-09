// Assistant·e d'agent en copie des mails du Casting ; agent et assistant·e jamais en copie d'un envoi Booking
// (comédien·ne en figuration, silhouette, doublure) — 09/12/2026.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function charger(mocks){
  const code=ts.transpileModule(readFileSync(new URL('../src/lib/candidats/messaging.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const ex={};new Function('require','exports',code)(n=>n in mocks?mocks[n]:require(n),ex);return ex.recordFigurantMessage;
}
function montage({person={id:'p',email:'awa@example.test',agent_email:'Agent@Example.test'},assistants=[{assistant_email:'Assistante@Example.test'}]}={}){
  const mails=[];
  const q=(data)=>({select(){return this;},eq(){return this;},maybeSingle:async()=>({data,error:null})});
  const send=charger({
    'server-only':{},
    '@/lib/auth/session':{getCurrentProfile:async()=>({id:'staff'}),checkProjetAccess:async()=>null},
    '@/lib/supabase/server':{createServerSupabaseClient:async()=>({from:()=>q(person)})},
    '@/lib/supabase/admin':{createAdminClient:()=>({from(t){
      if(t==='figurant_messages')return{insert:async()=>({error:null})};
      if(t==='bookings')return q({projet_id:'projet',figurant_id:'p'});
      if(t==='agents')return{select(){return this;},ilike:async(c,v)=>{assert.equal(v,'agent@example.test');return{data:assistants,error:null};}};
      throw Error(t);}})},
    '@/lib/projets/email':{getProjetEmailCredentials:async()=>({credentials:{}})},
    '@/lib/push/send':{sendPushToFigurant:async()=>{}},
    '@/lib/email/send':{sendEmail:async(to,s,c,cr,o)=>{mails.push({to,cc:o?.cc});return{};}},
  });
  return {send,mails};
}
const base={figurantId:'p',projetId:'projet',corps:'Texte du casting',subject:'Casting'};

test('Casting : l’assistant·e de l’agent est en copie avec l’agent', async()=>{
  const m=montage();
  assert.deepEqual(await m.send({...base,categorie:'casting',email:'awa@example.test',cc:'agent@example.test'}),{});
  assert.deepEqual(m.mails,[{to:'awa@example.test',cc:'agent@example.test, assistante@example.test'}]);
});

test('Casting sans contact direct : mail à l’agent, assistant·e en copie ; sans assistant·e, rien de plus', async()=>{
  const m=montage({person:{id:'p',email:null,agent_email:'agent@example.test'}});
  await m.send({...base,categorie:'casting',email:null,cc:'agent@example.test'});
  assert.deepEqual(m.mails,[{to:'agent@example.test',cc:'assistante@example.test'}]);
  const sans=montage({assistants:[]});
  await sans.send({...base,categorie:'casting',email:'awa@example.test',cc:'agent@example.test'});
  assert.deepEqual(sans.mails,[{to:'awa@example.test',cc:'agent@example.test'}]);
});

test('Booking (figuration, silhouette, doublure), essayage, tenue… : jamais d’agent en copie, même forcé', async()=>{
  for(const categorie of ['convocation','booking','covoiturage','essayage','libre']){
    const m=montage();
    const res=await m.send({...base,categorie,email:'awa@example.test',cc:'agent@example.test'});
    assert.match(res.error,/l'agent n'est en copie que des mails du Casting/);
    assert.deepEqual(m.mails,[]);
    const seul=montage();
    assert.ok((await seul.send({...base,categorie,email:'agent@example.test'})).error,'l’agent ne peut pas non plus être le destinataire');
    const ok=montage();
    assert.deepEqual(await ok.send({...base,categorie,email:'awa@example.test'}),{});
    assert.deepEqual(ok.mails,[{to:'awa@example.test',cc:undefined}]);
  }
});

test('aucun écran Booking ne lit l’adresse de l’agent', ()=>{
  const {execSync}=require('node:child_process');
  const fichiers=execSync('grep -rlE "agent_email|agentEmail" src || true',{encoding:'utf8'}).split('\n').filter(Boolean);
  assert.deepEqual(fichiers.filter(f=>/bookings|essayages|tenues|messages\/|textos/.test(f)),[]);
});

function actionsAssistant({profil={id:'mathieu',accesComplet:true},existants=[{id:'a1'}]}={}){
  const ecritures=[];
  const chaine=(table)=>{const q={table,ops:[]};const p=new Proxy(q,{get(c,n){if(n==='then'){ecritures.push(q);const lecture=q.ops.some(([o])=>o==='select');return(ok)=>Promise.resolve({data:lecture?existants:null,error:null}).then(ok);}if(n==='maybeSingle')return async()=>({data:{assistant_nom:'Lou',assistant_email:'lou@example.test',assistant_telephone:null},error:null});return(...a)=>{q.ops.push([n,...a]);return p;};}});return p;};
  const code=ts.transpileModule(readFileSync(new URL('../src/lib/agents/assistant-actions.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const ex={};new Function('require','exports',code)(n=>({'next/cache':{revalidatePath(){}},'@/lib/supabase/admin':{createAdminClient:()=>({from:chaine})},'@/lib/auth/session':{getCurrentProfile:async()=>profil},'@/lib/auth/owner':{aAccesComplet:(p)=>!!(p?.isOwner||p?.accesComplet)}})[n],ex);
  return {ex,ecritures};
}

test('accès complet (pas seulement le propriétaire) enregistre l’assistant·e ; autre équipe ou sans compte : refusé', async()=>{
  const autreEquipe=actionsAssistant({profil:{id:'cheffe-b'}});
  assert.match((await autreEquipe.ex.enregistrerAssistantAgent({email:'agent@example.test'},{nom:'x',email:'x@example.test',telephone:null})).error,/accès complet/);
  assert.deepEqual(autreEquipe.ecritures,[]);
  assert.ok((await autreEquipe.ex.lireAssistantAgent('agent@example.test')).assistant,'la lecture reste ouverte');
  const m=actionsAssistant();
  assert.equal((await m.ex.lireAssistantAgent('Agent@Example.test')).assistant.email,'lou@example.test');
  assert.deepEqual(await m.ex.enregistrerAssistantAgent({email:'agent@example.test'},{nom:'Lou',email:' Lou@Example.test ',telephone:''}),{});
  const maj=m.ecritures.find(q=>q.ops.some(([o])=>o==='update'));
  assert.deepEqual(maj.ops.find(([o])=>o==='update')[1].assistant_email,'lou@example.test');
  const nouveau=actionsAssistant({existants:[]});
  await nouveau.ex.enregistrerAssistantAgent({email:'agent@example.test',nom:'Agent X'},{nom:'Lou',email:'lou@example.test',telephone:null});
  assert.equal(nouveau.ecritures.find(q=>q.ops.some(([o])=>o==='insert')).ops.find(([o])=>o==='insert')[1].nom,'Agent X');
  const anonyme=actionsAssistant({profil:null});
  assert.ok((await anonyme.ex.enregistrerAssistantAgent({email:'agent@example.test'},{nom:'x',email:'x@example.test',telephone:null})).error);
  assert.deepEqual(anonyme.ecritures,[]);
  assert.match((await m.ex.enregistrerAssistantAgent({email:'agent@example.test'},{nom:'',email:'pas-un-mail',telephone:null})).error,/invalide/);
  assert.match((await m.ex.enregistrerAssistantAgent({email:'agent@example.test'},{nom:'',email:'agent@example.test',telephone:null})).error,/email de l'agent/);
});

test('répertoire : lecture pour tous, modification en accès complet, suppression au propriétaire ; site web nettoyé ; un seul endroit (Casting → Agents)', ()=>{
  const actions=readFileSync(new URL('../src/lib/agents/actions.ts',import.meta.url),'utf8');
  for(const fn of ['listAgents','createAgent','updateAgent']){
    const corps=actions.slice(actions.indexOf(`export async function ${fn}`)).split('export async function')[1];
    assert.match(corps,fn==='listAgents'?/staffAccessError\(\)/:/editionAccessError\(\)/,fn);
  }
  const suppr=actions.slice(actions.indexOf('export async function deleteAgent'));
  assert.match(suppr,/ownerAccessError\(\)/);
  const code=ts.transpileModule(actions,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const inserts=[];
  const ex={};new Function('require','exports',code)(n=>({'next/cache':{revalidatePath(){}},'@/lib/auth/session':{getCurrentProfile:async()=>({id:'mathieu',accesComplet:true})},'@/lib/auth/owner':{isOwner:()=>false,aAccesComplet:(p)=>!!p?.accesComplet},'@/lib/supabase/admin':{createAdminClient:()=>({from:()=>({insert:async(v)=>{inserts.push(v);return{error:null};}})})}})[n],ex);
  return (async()=>{
    for(const [brut,attendu] of [['agence.fr','https://agence.fr/'],['http://x.fr/a','http://x.fr/a'],['javascript:alert(1)',null],['pas un site',null]]){
      const fd=new FormData();fd.set('nom','A');fd.set('site_web',brut);fd.set('email','AG@Ex.test');
      assert.deepEqual(await ex.createAgent(undefined,fd),{success:true});
      assert.equal(inserts.at(-1).site_web,attendu,brut);
      assert.equal(inserts.at(-1).email,'ag@ex.test');
    }
    assert.match(readFileSync(new URL('../src/app/admin/agents/page.tsx',import.meta.url),'utf8'),/redirect\("\/casting\/agents"\)/);
    assert.match(readFileSync(new URL('../src/app/casting/agents/page.tsx',import.meta.url),'utf8'),/<RepertoireAgents agents=\{repertoire\} peutModifier=\{aAccesComplet\(profile\)\} peutSupprimer=\{isOwner\(profile\)\} \/>/);
  })();
});
