import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../src/lib/agents/profils-actions.ts',import.meta.url),'utf8');
test('profils d’un agent : agent du répertoire de l’équipe seulement, visibilité Base Profils, 200 max', ()=>{
  assert.match(src,/from\("agents"\)\.select\("nom, email"\)\.eq\("id", agentId\)\.in\("equipe_id", lecture\)/);
  assert.match(src,/comedienPoolClause\(profile\)/);
  assert.match(src,/limit\(201\)/);
});
