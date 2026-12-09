import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const load=path=>ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const code=load('../src/lib/agents/actions.ts');
const upsertCode=load('../src/lib/agents/upsert.ts');
function harness({reads=[],writeError=null,updated=[{id:'existing'}],actor={isOwner:true}}={}){
 const writes=[],revalidates=[],equipes=[];let clients=0;
 const db={from(table){assert.equal(table,'agents');let op='read';const q={
  select(){return q;},ilike(){return q;},eq(k,v){if(k==='equipe_id')equipes.push(v);return q;},in(k,v){if(k==='equipe_id')equipes.push(...v);return q;},limit(){return q;},
  maybeSingle:async()=>reads.shift()??{data:null,error:null},
  insert(value){op='insert';writes.push({op,value});return q;},
  update(value){op='update';writes.push({op,value});return q;},
  delete(){op='delete';writes.push({op});return q;},
  then(resolve,reject){return Promise.resolve({data:op==='update'||op==='delete'?updated:null,error:writeError}).then(resolve,reject);}
 };return q;}};
 const mocks={'server-only':{},'next/cache':{revalidatePath:path=>revalidates.push(path)},'@/lib/supabase/admin':{createAdminClient:()=>{clients++;return db;}},'@/lib/auth/session':{getCurrentProfile:async()=>actor},'@/lib/auth/owner':{isOwner:p=>!!p?.isOwner},'./equipe':{equipeAgents:async()=>actor?{profile:actor,lecture:['equipe-a'],ecriture:'equipe-a'}:{profile:null,lecture:[],ecriture:null}}};
 const actions={};const req=name=>{assert.ok(name in mocks,name);return mocks[name];};new Function('require','exports',code)(req,actions);new Function('require','exports',upsertCode)(req,actions);
 return {actions,writes,revalidates,equipes,clients:()=>clients};
}
const value={nom:'Fixture',email:'fixture@example.test'};
test('agent email lookup failure cannot fall through into an insert',async()=>{
 const h=harness({reads:[{data:null,error:{message:'read refused'}}]});assert.ok((await h.actions.upsertAgent(value)).error);assert.equal(h.writes.length,0);
});
test('agent name lookup failure aborts rather than creating another ambiguous record',async()=>{
 const h=harness({reads:[{data:null,error:null},{data:null,error:{message:'multiple matches'}}]});assert.ok((await h.actions.upsertAgent(value)).error);assert.equal(h.writes.length,0);
});
test('agent insert failure is returned to the caller',async()=>{
 const h=harness({writeError:{message:'insert refused'}});assert.ok((await h.actions.upsertAgent(value)).error);assert.deepEqual(h.writes.map(x=>x.op),['insert']);
});
test('agent update failure and disappearing row never report a completed save',async()=>{
 for(const extra of [{writeError:{message:'update refused'}},{updated:[]}]){
  const h=harness({reads:[{data:{id:'existing'},error:null}],...extra});assert.ok((await h.actions.upsertAgent(value)).error);assert.deepEqual(h.writes.map(x=>x.op),['update']);
 }
});
test('agent deletion failure does not report success or refresh the list',async()=>{
 const h=harness({writeError:{message:'delete refused'}});const r=await h.actions.deleteAgent('fixture');assert.ok(r.error);assert.notEqual(r.success,true);assert.equal(h.revalidates.length,0);
});
test('normal agent save and deletion preserve success behavior',async()=>{
 const h=harness();assert.deepEqual(await h.actions.upsertAgent(value),{});assert.equal((await h.actions.deleteAgent('fixture')).success,true);assert.deepEqual(h.revalidates,['/casting/agents']);
});
test('anonymous save and non-chef delete are rejected before privileged access',async()=>{
 const anonymous=harness({actor:null});assert.ok((await anonymous.actions.upsertAgent(value)).error);assert.equal(anonymous.clients(),0);
 const staff=harness({actor:{isOwner:false}});assert.ok((await staff.actions.deleteAgent('fixture')).error);assert.equal(staff.clients(),0);
});
test('upsertAgent is no longer a Server Action callable from the browser (BUG-02)',()=>{
 const actionsSource=readFileSync(new URL('../src/lib/agents/actions.ts',import.meta.url),'utf8');
 assert.doesNotMatch(actionsSource,/export\s+async\s+function\s+upsertAgent/);
 const upsertSource=readFileSync(new URL('../src/lib/agents/upsert.ts',import.meta.url),'utf8');
 assert.match(upsertSource,/^import "server-only";/);
 assert.doesNotMatch(upsertSource,/^["']use server["'];?\s*$/m);
 const figurants=readFileSync(new URL('../src/lib/figurants/actions.ts',import.meta.url),'utf8');
 assert.match(figurants,/from "@\/lib\/agents\/upsert"/);
});

test('répertoire par équipe : chaque lecture et écriture est limitée à l’équipe, les ajouts y sont rangés',async()=>{
 const h=harness();await h.actions.upsertAgent(value);
 assert.equal(h.writes[0].value.equipe_id,'equipe-a');
 assert.ok(h.equipes.length>=2&&h.equipes.every(e=>e==='equipe-a'));
 const fd=new FormData();fd.set('nom','Agent');fd.set('email','A@B.fr');
 const c=harness();assert.deepEqual(await c.actions.createAgent(undefined,fd),{success:true});assert.equal(c.writes[0].value.equipe_id,'equipe-a');assert.equal(c.writes[0].value.email,'a@b.fr');
 const u=harness();await u.actions.updateAgent('x',fd);assert.deepEqual(u.equipes,['equipe-a']);
 const autre=harness({updated:[]});assert.match((await autre.actions.updateAgent('agent-autre-equipe',fd)).error,/introuvable dans ton répertoire/);
 const assistante=harness({actor:{isOwner:false,role:'assistant'}});assert.ok((await assistante.actions.deleteAgent('x')).error);
 const cheffe=harness({actor:{isOwner:false,role:'chef'}});assert.equal((await cheffe.actions.deleteAgent('x')).success,true);assert.deepEqual(cheffe.equipes,['equipe-a']);
});
