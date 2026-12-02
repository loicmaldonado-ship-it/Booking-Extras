// Rangement des profils d'un rôle par statut (À traiter, Incomplet, Complet…), du plus urgent au plus avancé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const charger = (chemin, mocks = {}) => {
  const js = ts.transpileModule(readFileSync(new URL(chemin, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const ex = {};
  new Function('require', 'exports', js)((n) => { assert.ok(n in mocks, 'require ' + n); return mocks[n]; }, ex);
  return ex;
};
const bookingsTypes = charger('../src/lib/bookings/types.ts');
const castingTypes = charger('../src/lib/casting/types.ts', {
  '@/lib/bookings/types': bookingsTypes,
  '@/lib/format-date': { formatDateShort: (d) => d, formatDateLong: (d) => d },
});
const { grouperParStatut, ORDRE_AVANCEMENT } = charger('../src/lib/casting/rangement.ts', { './types': castingTypes });
const plain = (x) => JSON.parse(JSON.stringify(x));
const e = (id, statut) => ({ id, statut });

test('un groupe par statut présent, du plus urgent au plus avancé, avec le libellé du casting', () => {
  const groupes = plain(grouperParStatut([e('a', 'valide'), e('b', 'proposé'), e('c', 'envoyé'), e('d', 'attente_validation'), e('e', 'confirmé')]));
  assert.deepEqual(groupes.map((g) => g.label), ['À traiter', 'Incomplet', 'Complet', 'Validé', 'CONFIRMÉ']);
  assert.deepEqual(groupes.map((g) => g.statut), ['envoyé', 'proposé', 'attente_validation', 'valide', 'confirmé']);
});

test('l\'ordre reçu (alphabétique) est conservé à l\'intérieur d\'un groupe ; aucun profil perdu ni dupliqué', () => {
  const entrees = [e('a', 'proposé'), e('b', 'envoyé'), e('c', 'proposé'), e('d', 'envoyé'), e('f', 'proposé')];
  const groupes = plain(grouperParStatut(entrees));
  assert.deepEqual(groupes.find((g) => g.statut === 'proposé').entries.map((x) => x.id), ['a', 'c', 'f']);
  assert.deepEqual(groupes.find((g) => g.statut === 'envoyé').entries.map((x) => x.id), ['b', 'd']);
  assert.deepEqual(groupes.flatMap((g) => g.entries.map((x) => x.id)).sort(), ['a', 'b', 'c', 'd', 'f']);
});

test('les groupes vides n\'existent pas ; un rôle sans profil n\'a aucun groupe', () => {
  assert.deepEqual(plain(grouperParStatut([])), []);
  assert.equal(grouperParStatut([e('a', 'valide')]).length, 1);
});

test('un statut inconnu va en fin de liste au lieu de disparaître', () => {
  const groupes = plain(grouperParStatut([e('a', 'statut_futur'), e('b', 'valide')]));
  assert.deepEqual(groupes.map((g) => g.statut), ['valide', 'statut_futur']);
  assert.equal(groupes[1].entries[0].id, 'a');
});

test('tous les statuts des bookings ont une place dans l\'ordre d\'avancement', () => {
  const tous = bookingsTypes.STATUTS.map((s) => s.value);
  assert.deepEqual(plain(tous).filter((s) => !ORDRE_AVANCEMENT.includes(s)), []);
  assert.equal(new Set(ORDRE_AVANCEMENT).size, ORDRE_AVANCEMENT.length, 'pas de doublon');
});

test('avec « tous les statuts » : les 13 statuts ont leur groupe, vides compris, dans l\'ordre d\'avancement', () => {
  const groupes = plain(grouperParStatut([e('a', 'valide'), e('b', 'envoyé')], { tousLesStatuts: true }));
  assert.deepEqual(groupes.map((g) => g.statut), ORDRE_AVANCEMENT);
  assert.deepEqual(groupes.filter((g) => g.entries.length).map((g) => g.statut), ['envoyé', 'valide']);
  assert.equal(groupes.find((g) => g.statut === 'a_relancer').entries.length, 0);
  assert.equal(groupes.find((g) => g.statut === 'a_relancer').label, 'À relancer');
  // Sans l'option : seulement les statuts présents (comportement d'avant).
  assert.equal(grouperParStatut([e('a', 'valide')]).length, 1);
  // Un rôle vide montre quand même tous les statuts ; aucun profil perdu avec un statut inconnu.
  assert.equal(grouperParStatut([], { tousLesStatuts: true }).length, ORDRE_AVANCEMENT.length);
  assert.equal(grouperParStatut([e('x', 'statut_futur')], { tousLesStatuts: true }).at(-1).entries[0].id, 'x');
});
