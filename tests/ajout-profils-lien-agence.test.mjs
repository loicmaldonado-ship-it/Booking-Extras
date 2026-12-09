import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../src/lib/casting/agents-actions.ts',import.meta.url),'utf8');
const corps=src.slice(src.indexOf('export async function ajouterProfilsParLiens'));
test('ajout par liens : accès au projet vérifié, agent et rôle du même projet, 10 liens max, page lue par lirePage', ()=>{
  assert.match(corps,/checkProjetAccess\(projetId\)/);
  assert.match(corps,/from\("casting_agents"\)\.select\("id"\)\.eq\("id", lienAgentId\)\.eq\("projet_id", projetId\)/);
  assert.match(corps,/from\("casting_roles"\)\.select\("id"\)\.eq\("id", roleId\)\.eq\("projet_id", projetId\)/);
  assert.match(corps,/liens\.length > 10/);
  assert.match(corps,/await lirePage\(lien\)/);
});
