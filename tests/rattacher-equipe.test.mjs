import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const actions=readFileSync(new URL('../src/lib/admin/actions.ts',import.meta.url),'utf8');
test('rattacher une cheffe à mon équipe : propriétaire seulement, cheffe non propriétaire, clé de l’équipe du propriétaire',()=>{
  const corps=actions.slice(actions.indexOf('export async function rattacherAMonEquipe'));
  assert.match(corps,/await requireOwner\(\)/);
  assert.match(corps,/cible\.role !== "chef" \|\| cible\.is_owner/);
  assert.match(corps,/comedien_pool_id: rattacher \? equipe : null/);
  assert.match(corps,/moi\.comedienPoolId \?\? moi\.id/);
  const bouton=readFileSync(new URL('../src/components/admin/rattacher-equipe-button.tsx',import.meta.url),'utf8');
  assert.match(bouton,/confirm\(/);
});
