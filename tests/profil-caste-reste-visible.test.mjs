import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comedienPoolClause, partieRoleClause, sansPartieRole, voitPartieRole } from '../src/lib/figurants/comedien-privacy.ts';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const A = 'aaaaaaaa-0000-0000-0000-000000000001';
const B = 'bbbbbbbb-0000-0000-0000-000000000002';
const cheffe = (id, plus = {}) => ({ id, comedienPoolId: null, isOwner: false, ...plus });

// 10/12/2026, décision de Loïc : « s'il est figurant au départ il peut rester visible ».
test('base commune : un profil casté par une autre équipe n\'est plus filtré', () => {
  const clause = comedienPoolClause(cheffe(B));
  assert.equal(clause, `est_comedien.eq.false,comedien_pool_id.eq.${B}`);
  assert.doesNotMatch(clause, /equipes_comedien/);
  assert.equal(comedienPoolClause(cheffe(A, { isOwner: true })), null);
});

test('migration : lecture, listes de choix et garde-fou ne regardent plus equipes_comedien', () => {
  const m = lire('supabase/migrations/20261210000006_profil_caste_reste_visible.sql');
  const sql = m.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');
  assert.doesNotMatch(sql, /equipes_comedien/);
  assert.match(sql, /alter policy "figurants read scope" on public\."figurants"/);
  assert.match(sql, /acces_compte AND \(SELECT public\.voit_base_profils\(\)\)\) OR/);
  // Les fiches comédien·nes sans compte restent dans la base privée de leur équipe.
  assert.match(sql, /est_comedien AND \(comedien_pool_id = COALESCE/);
  assert.match(sql, /create or replace function public\.figurant_choisissable/);
  assert.match(sql, /create or replace function public\.figurants_choix/);
  assert.match(sql, /create or replace function public\.refuser_fiche_comedien_doublon/);
  // Appels de fonctions enveloppés dans (SELECT …), comme la migration de vitesse du 09/12.
  assert.doesNotMatch(sql.slice(0, sql.indexOf('create or replace function')), /(?<!SELECT )public\.(is_owner|voit_base_profils|projets_accessibles)\(\)/);
});

test('partie rôle (agent) : visible de l\'équipe qui a casté, du compte propriétaire, ou si personne n\'a casté', () => {
  const casteParA = { est_comedien: false, equipes_comedien: [A] };
  assert.equal(voitPartieRole(casteParA, cheffe(A)), true);
  assert.equal(voitPartieRole(casteParA, cheffe(B)), false);
  assert.equal(voitPartieRole(casteParA, cheffe(B, { isOwner: true })), true);
  // Assistant·e de l'équipe A (même clé d'équipe).
  assert.equal(voitPartieRole(casteParA, cheffe('cccccccc-0000-0000-0000-000000000003', { comedienPoolId: A })), true);
  assert.equal(voitPartieRole({ est_comedien: false, equipes_comedien: null }, cheffe(B)), true);
  assert.equal(voitPartieRole({ est_comedien: false, equipes_comedien: [A, B] }, cheffe(B)), true);
  // Fiche comédien·ne sans compte : déjà privée à son équipe par la lecture.
  assert.equal(voitPartieRole({ est_comedien: true, equipes_comedien: null }, cheffe(B)), true);
  assert.equal(voitPartieRole(casteParA, null), false);
});

test('fiche vue par une autre équipe : sans l\'agent, le reste intact', () => {
  const f = { id: '1', prenom: 'Sacha', telephone: '0600000000', agent_nom: 'X', agent_email: 'x@y.fr', agent_telephone: '01', agent_agence: 'Z' };
  assert.deepEqual(sansPartieRole(f), { id: '1', prenom: 'Sacha', telephone: '0600000000', agent_nom: null, agent_email: null, agent_telephone: null, agent_agence: null });
  assert.equal(f.agent_nom, 'X');
  const page = lire('src/app/figurants/[id]/page.tsx');
  assert.match(page, /const ficheRole = voitPartieRole\(ficheLue, profile\) \? ficheLue : sansPartieRole\(ficheLue\);/);
  assert.match(lire('src/app/figurants/[id]/modifier/page.tsx'), /voitPartieRole\(figurant, profile\) \? figurant : sansPartieRole\(figurant\)/);
  assert.match(lire('src/lib/figurants/edit.ts'), /voitPartieRole\(figurant, profile\) \? figurant : sansPartieRole\(figurant\)/);
});

test('profils d\'un agent : pas ceux qu\'une autre équipe a castés', () => {
  assert.equal(partieRoleClause(cheffe(B)), `comedien_pool_id.eq.${B},and(est_comedien.eq.false,or(equipes_comedien.is.null,equipes_comedien.cs.{${B}}))`);
  assert.equal(partieRoleClause(cheffe(A, { isOwner: true })), null);
});

test('enregistrer une fiche sans le bloc agent ne l\'efface pas ; l\'agent d\'un profil casté ailleurs ne se change pas', () => {
  const a = lire('src/lib/figurants/actions.ts');
  assert.match(a, /if \(!formData\.has\("agent_nom"\) \|\| agentCache\) \{\s*delete sansAgent\.agent_nom;\s*delete sansAgent\.agent_email;\s*delete sansAgent\.agent_telephone;\s*delete sansAgent\.agent_agence;\s*\}/);
  assert.match(a, /if \(!fiche \|\| !voitPartieRole\(fiche, await getCurrentProfile\(\)\)\) return \{ error:/);
});
