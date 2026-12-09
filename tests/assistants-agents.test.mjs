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
