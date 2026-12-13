// Rouvrir l'envoi d'un profil dont le lien répondrait « Déjà envoyé » : qui est rouvert, qui est refusé, et quel statut.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const js = ts.transpileModule(readFileSync(new URL('../src/lib/casting/rouvrir-envoi.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const ex = {};
new Function('require', 'exports', js)((n) => { throw new Error('require ' + n); }, ex);
const { decisionReouverture } = ex;
const plain = (x) => JSON.parse(JSON.stringify(x));
const d = (submitted_at, statut) => plain(decisionReouverture({ submitted_at, statut }));
const ENVOYE = '2026-11-20T10:00:00Z';

test('selftape déjà transmise, statut « À traiter » : rouvert et repasse en Incomplet', () => {
  assert.deepEqual(d(ENVOYE, 'envoyé'), { action: 'rouvrir', statut: 'proposé' });
});
test('transmis et « Complet » : rouvert, repasse en Incomplet (le dépôt serait fermé sinon)', () => {
  assert.deepEqual(d(ENVOYE, 'attente_validation'), { action: 'rouvrir', statut: 'proposé' });
});
test('transmis avec un autre statut (à relancer, à rappeler…) : rouvert, statut conservé', () => {
  for (const s of ['a_relancer', 'doit_rappeler', 'a_rappeler', 'attente_reponse_booking', 'proposé', 'a_rebooker', 'a_annuler'])
    assert.deepEqual(d(ENVOYE, s), { action: 'rouvrir', statut: null }, s);
});
// 13/12/2026 (Loïc) : le statut ne ferme plus le dépôt. Plus aucun statut n'empêche donc de rouvrir un envoi.
test('validé, confirmé, indisponible, annulé, déjà transmis : rouverts, statut conservé', () => {
  for (const s of ['valide', 'confirmé', 'indisponible', 'annulé']) assert.deepEqual(d(ENVOYE, s), { action: 'rouvrir', statut: null }, s);
});
test('rien transmis : le lien est ouvert quel que soit le statut, rien à faire', () => {
  for (const s of ['proposé', 'envoyé', 'a_relancer', 'doit_rappeler', 'attente_validation', 'valide', 'confirmé', 'indisponible', 'annulé'])
    assert.deepEqual(d(null, s), { action: 'rien' }, s);
});
test('le site, le stockage et l’enregistrement ne regardent plus le statut', () => {
  const lire = (chemin) => readFileSync(new URL('../' + chemin, import.meta.url), 'utf8');
  assert.match(lire('src/lib/casting/upload-paths.ts'), /return !!entry\.submitted_at;/);
  const migration = lire('supabase/migrations/20261213000002_depot_casting_sans_statut.sql');
  assert.match(migration, /create or replace function public\.enforce_public_casting_storage_state\(\)/);
  assert.match(migration, /if not found or casting\.submitted_at is not null then/);
  assert.match(migration, /create or replace function public\.finaliser_casting_atomique\(/);
  assert.match(migration, /if entry\.submitted_at is not null then raise exception/);
  assert.doesNotMatch(migration.replace(/^--.*$/gm, ''), /statut in ?\(/);
  // La date limite du rôle, elle, ferme toujours le dépôt, aux trois endroits.
  assert.match(migration, /deadline<\(now\(\) at time zone 'UTC'\)::date/);
  assert.match(migration, /role\.date_limite_envoi<\(now\(\) at time zone 'UTC'\)::date/);
  assert.equal(lire('src/lib/casting/upload-actions.ts').split('if (deadlinePassed(entry.casting_roles)) return').length - 1, 2);
});
