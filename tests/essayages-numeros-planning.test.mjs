// Recette essayages du 05/12/2026 : planning partagé (les personnes sans heure passent en dernier, sans numéro de
// créneau), numéro de costume attribué par la base, lieu qui suit le lieu calibré du projet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');

const code = ts.transpileModule(lire('src/lib/essayages/partage-planning.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const ex = {};
new Function('exports', 'require', code)(ex, () => ({
  comparerNoms: (a, b) => (a?.nom ?? '').localeCompare(b?.nom ?? ''),
}));

const personne = (nom, extra) => ({ id: nom, date: '2026-12-18', heure: null, lieu: null, statut: 'confirmé', notes: null, numero_costume: null, creneau_id: null, figurants: { id: nom, prenom: 'P', nom }, ...extra });

test('planning partagé : par heure, sans heure en dernier et sans numéro de créneau', () => {
  const creneaux = new Map([
    ['c9', { heure_debut: '09:00:00', heure_fin: '10:00:00' }],
    ['c10', { heure_debut: '10:00:00', heure_fin: '11:00:00' }],
  ]);
  const items = ex.buildSlotItems(
    [personne('Zed'), personne('Martin', { creneau_id: 'c10' }), personne('Durand', { creneau_id: 'c9' }), personne('Albert', { creneau_id: 'c10' })],
    creneaux
  );
  assert.deepEqual(items.map((i) => i.row.figurants.nom), ['Durand', 'Albert', 'Martin', 'Zed']);
  assert.deepEqual(items.map((i) => i.slotNumber), [1, 2, 2, 2]);
  assert.deepEqual(items.map((i) => i.showSlotHeader), [true, true, false, true]);
  assert.deepEqual(items.map((i) => i.sansHeure), [false, false, false, true]);
});

test('numéro de costume : attribué par la base sous verrou, plus par lecture puis écriture', () => {
  const sql = lire('supabase/migrations/20261205000004_essayages_numeros.sql');
  assert.match(sql, /pg_advisory_xact_lock/);
  assert.match(sql, /else 'A' end/); // genre « Autre » ou non renseigné : un numéro quand même
  assert.match(sql, /revoke all on function public\.attribuer_numero_costume\(uuid\) from public, anon, authenticated/);
  const actions = lire('src/lib/essayages/actions.ts');
  assert.match(actions, /rpc\("attribuer_numero_costume"/);
  assert.doesNotMatch(actions, /nextNumeroCostume/);
});

test('lieu : un essayage ne recopie plus le lieu du projet, les pages retombent dessus', () => {
  const actions = lire('src/lib/essayages/actions.ts');
  assert.match(actions, /async function lieuPropre/);
  for (const page of ['src/components/partage/contenu-essayages.tsx', 'src/app/partage/essayages/[token]/planning/page.tsx']) {
    const source = lire(page);
    assert.match(source, /e\.lieu \?\? lieuProjet\.nom/);
    assert.doesNotMatch(source, /#\{e\.numero\}/); // le compteur global n'est plus affiché
  }
});

test('liens partagés : jamais le vrai nom d’un projet confidentiel (en-tête, nom du PDF)', () => {
  for (const page of ['src/app/partage/essayages/[token]/planning/page.tsx', 'src/app/partage/essayages/[token]/fiches/page.tsx']) {
    assert.doesNotMatch(lire(page), /projet\.nom\b/);
  }
});

test('essayage créé depuis Bookings : rattaché à la journée d’essayage', () => {
  const actions = lire('src/lib/essayages/actions.ts');
  const creation = actions.slice(actions.indexOf('export async function createEssayage'), actions.indexOf('export async function updateEssayage'));
  assert.match(creation, /journeePour\(/);
  assert.match(creation, /essayage_journee_id: journee\.id/);
});
