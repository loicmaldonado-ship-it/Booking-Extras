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
      if(t==='agents')return{select(){return this;},in(c,v){assert.deepEqual(v,['equipe-loic'],'seulement le répertoire de l’équipe qui envoie');return this;},ilike:async(c,v)=>{assert.equal(v,'agent@example.test');return{data:assistants,error:null};}};
      throw Error(t);}})},
    '@/lib/projets/email':{getProjetEmailCredentials:async()=>({credentials:{}})},
    '@/lib/figurants/sensibles':{contactsReserves:async()=>new Map(),voitProfilsSensibles:async()=>false},
  '@/lib/email/reponse':require('../src/lib/email/reponse.ts'),'@/lib/noms':{nomComplet:(p)=>`${p.prenom??''} ${p.nom??''}`.trim()},
    '@/lib/agents/equipe':{equipeAgents:async()=>({profile:{id:'staff'},lecture:['equipe-loic'],ecriture:'equipe-loic'})},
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

function actionsAssistant({equipe={lecture:['equipe-loic'],ecriture:'equipe-loic'},existants=[{id:'a1'}]}={}){
  const ecritures=[];
  const chaine=(table)=>{const q={table,ops:[]};const p=new Proxy(q,{get(c,n){if(n==='then'){ecritures.push(q);const lecture=q.ops.some(([o])=>o==='select');return(ok)=>Promise.resolve({data:lecture?existants:null,error:null}).then(ok);}if(n==='maybeSingle')return async()=>{ecritures.push(q);return{data:{assistant_nom:'Lou',assistant_email:'lou@example.test',assistant_telephone:null},error:null};};return(...a)=>{q.ops.push([n,...a]);return p;};}});return p;};
  const code=ts.transpileModule(readFileSync(new URL('../src/lib/agents/assistant-actions.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const ex={};new Function('require','exports',code)(n=>({'next/cache':{revalidatePath(){}},'@/lib/supabase/admin':{createAdminClient:()=>({from:chaine})},'./equipe':{equipeAgents:async()=>({profile:equipe.ecriture?{id:'x'}:null,...equipe})}})[n],ex);
  return {ex,ecritures};
}
const equipesTouchees=(ecritures)=>ecritures.flatMap(q=>q.ops.filter(([o,c])=>(o==='in'||o==='eq')&&c==='equipe_id').flatMap(([,,v])=>[].concat(v)));

test('assistant·e : toute l’équipe (Jodie comprise) lit et enregistre, uniquement dans le répertoire de son équipe', async()=>{
  const m=actionsAssistant();
  assert.equal((await m.ex.lireAssistantAgent('Agent@Example.test')).assistant.email,'lou@example.test');
  assert.deepEqual(await m.ex.enregistrerAssistantAgent({email:'agent@example.test'},{nom:'Lou',email:' Lou@Example.test ',telephone:''}),{});
  const maj=m.ecritures.find(q=>q.ops.some(([o])=>o==='update'));
  assert.equal(maj.ops.find(([o])=>o==='update')[1].assistant_email,'lou@example.test');
  assert.ok(equipesTouchees(m.ecritures).length>=3);
  assert.ok(equipesTouchees(m.ecritures).every(e=>e==='equipe-loic'));
  const nouveau=actionsAssistant({existants:[]});
  await nouveau.ex.enregistrerAssistantAgent({email:'agent@example.test',nom:'Agent X'},{nom:'Lou',email:'lou@example.test',telephone:null});
  const ins=nouveau.ecritures.find(q=>q.ops.some(([o])=>o==='insert')).ops.find(([o])=>o==='insert')[1];
  assert.equal(ins.nom,'Agent X');assert.equal(ins.equipe_id,'equipe-loic');
  const sansEquipe=actionsAssistant({equipe:{lecture:[],ecriture:null}});
  assert.ok((await sansEquipe.ex.enregistrerAssistantAgent({email:'agent@example.test'},{nom:'x',email:'x@example.test',telephone:null})).error);
  assert.ok((await sansEquipe.ex.lireAssistantAgent('agent@example.test')).error);
  assert.deepEqual(sansEquipe.ecritures,[]);
  assert.match((await m.ex.enregistrerAssistantAgent({email:'agent@example.test'},{nom:'',email:'pas-un-mail',telephone:null})).error,/invalide/);
  assert.match((await m.ex.enregistrerAssistantAgent({email:'agent@example.test'},{nom:'',email:'agent@example.test',telephone:null})).error,/email de l'agent/);
});

test('répertoire par équipe : migration, plus d’accès direct du navigateur, un seul endroit (Casting → Agents)', ()=>{
  const mig=readFileSync(new URL('../supabase/migrations/20261209000006_agents_par_equipe.sql',import.meta.url),'utf8');
  assert.match(mig,/alter table public\.agents alter column equipe_id set not null;/);
  assert.match(mig,/drop policy if exists "authenticated full access" on public\.agents;/);
  assert.match(mig,/revoke all on public\.agents from anon, authenticated;/);
  const actions=readFileSync(new URL('../src/lib/agents/actions.ts',import.meta.url),'utf8');
  for(const fn of ['searchAgents','listAgents','createAgent','updateAgent','deleteAgent']){
    const corps=actions.slice(actions.indexOf(`export async function ${fn}`)).split('export async function')[1];
    assert.match(corps,/equipeAgents\(\)/,fn);
    assert.match(corps,/equipe_id/,fn);
  }
  assert.match(readFileSync(new URL('../src/app/admin/agents/page.tsx',import.meta.url),'utf8'),/redirect\("\/casting\/agents"\)/);
  assert.match(readFileSync(new URL('../src/app/casting/agents/page.tsx',import.meta.url),'utf8'),/<RepertoireAgents agents=\{repertoire\} peutModifier peutSupprimer=\{isOwner\(profile\) \|\| profile\?\.role === "chef"\} \/>/);
  const casting=readFileSync(new URL('../src/lib/casting/agents-actions.ts',import.meta.url),'utf8');
  assert.equal((casting.match(/from\("agents"\)/g)??[]).length,(casting.match(/from\("agents"\)[^;]*equipe_id|from\("agents"\)\.update\(\{ \.\.\.completer/g)??[]).length,'chaque accès au répertoire depuis le Casting est limité à l’équipe');
});
