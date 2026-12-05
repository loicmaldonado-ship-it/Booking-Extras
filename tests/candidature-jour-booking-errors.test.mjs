import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = readFileSync(new URL('../src/lib/candidatures/jours.ts', import.meta.url),'utf8');
const compiled = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function fixture(failure, candidates, partenaires = new Map()) {
  const writes=[], refresh=[], inserts=[];
  const db={from(table){let op='select', columns=''; const q={
    select(c){columns=c;return this}, eq(){return this},in(){return this},
    upsert(){op='upsert';writes.push(table);return this},insert(rows){op='insert';writes.push(table);inserts.push({table,rows});return this},update(){op='update';writes.push(table);return this},
    maybeSingle(){return Promise.resolve({data:{annonce_id:'annonce',date:'2026-11-01',annonces:{projet_id:'projet'}},error:null})},
    then(ok,bad){let key=table==='bookings' && op==='select' ? columns : table+':'+op;
      const error=key===failure?{message:'database unavailable'}:null;
      let data=table==='candidatures'?(candidates ?? [{id:'candidate',figurant_id:'person',annonce_id:'annonce'}]):[];
      return Promise.resolve({data:error?null:data,error}).then(ok,bad)
    }};return q}};
  const exports={};runInNewContext(compiled,{exports,require(name){if(name==='@/lib/supabase/admin')return{createAdminClient:()=>db};if(name==='@/lib/auth/session')return{checkProjetAccess:async()=>null};if(name==='next/cache')return{revalidatePath:p=>refresh.push(p)};if(name==='./partenaires-booking')return{partenairesDesCandidatures:async()=>{if(failure==='partenaires')throw new Error('offline');return partenaires}};return {}}});
  return {action:exports.envoyerCandidaturesDansJour,writes,refresh,inserts};
}
for (const failure of ['figurant_id','candidature_id','journees:upsert']) {
  test(`booking aborts on ${failure} failure`,async()=>{
    const f=fixture(failure);const result=await f.action('date',['candidate'],'','cachet');
    assert.ok(result.error);assert.equal(f.writes.includes('bookings'),false);assert.equal(f.refresh.length,0);
  });
}
test('successful booking preserves normal result',async()=>{
  const f=fixture(null);const result=await f.action('date',['candidate'],'','cachet');
  assert.equal(result.ok,1);assert.equal(result.error,undefined);assert.ok(f.writes.includes('bookings'));
});

test('profile failure reports bookings already created and refreshes affected views',async()=>{
  const f=fixture('figurants:update');const result=await f.action('date',['candidate'],'','cachet');
  assert.equal(result.ok,1);assert.match(result.error,/booking.*créé/i);
  assert.ok(f.refresh.includes('/bookings/planning'));
});

test('failed candidate lookup is reported as an error, not an empty selection',async()=>{
  const f=fixture('candidatures:select');const result=await f.action('date',['candidate'],'','cachet');
  assert.match(result.error,/impossible/i);assert.equal(f.writes.length,0);
});

test('a selection containing a missing or foreign candidate is never partially booked',async()=>{
  for (const rows of [[{id:'candidate',figurant_id:'person',annonce_id:'annonce'}], [{id:'candidate',figurant_id:'person',annonce_id:'annonce'}, {id:'other',figurant_id:'person2',annonce_id:'foreign'}]]) {
    const f=fixture(null,rows);const result=await f.action('date',['candidate','other'],'','cachet');
    assert.ok(result.error);assert.equal(f.writes.length,0);
  }
});
test('oversized selections are rejected instead of silently truncated',async()=>{
  const f=fixture(null);const result=await f.action('date',Array.from({length:301},(_,i)=>String(i)),'','cachet');
  assert.ok(result.error);assert.equal(f.writes.length,0);
});

test('couple : le ou la partenaire est booké·e avec la candidature, sans candidature rattachée',async()=>{
  const f=fixture(null,undefined,new Map([['candidate','partner']]));const result=await f.action('date',['candidate'],'','cachet');
  assert.equal(result.ok,2);assert.equal(result.error,undefined);
  const rows=f.inserts.find((i)=>i.table==='bookings').rows;
  assert.deepEqual(rows.map((r)=>[r.figurant_id,r.candidature_id]),[['person','candidate'],['partner',null]]);
});

test('couple : partenaires illisibles = aucun booking',async()=>{
  const f=fixture('partenaires');const result=await f.action('date',['candidate'],'','cachet');
  assert.match(result.error,/partenaires/i);assert.equal(f.writes.includes('bookings'),false);
});
