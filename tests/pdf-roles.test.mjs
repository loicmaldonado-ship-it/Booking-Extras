// Chargement de plusieurs PDF d'un coup dans les rôles : rapprochement nom de fichier → rôle, et décision de chargement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function charger(path, requires = {}) {
  const js = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  runInNewContext(js, { module, exports: module.exports, require: (n) => requires[n] ?? (() => { throw new Error('require ' + n); })() });
  return module.exports;
}
const importRoles = charger('../src/lib/casting/import-roles.ts');
const lib = charger('../src/lib/casting/pdf-roles.ts', { './import-roles': importRoles });
// Les objets créés dans le contexte du vm n'ont pas le même prototype : on compare des copies JSON.
const plain = (f) => (...a) => JSON.parse(JSON.stringify(f(...a)));
const { cleNom } = lib;
const rapprocherFichier = plain(lib.rapprocherFichier), rapprocherPdf = plain(lib.rapprocherPdf), decider = plain(lib.decider);

const roles = [
  { id: 'r1', nom: 'Le Migrant · Cousin', pdfFilename: null },
  { id: 'r2', nom: 'Le Migrant · Cousine', pdfFilename: 'ancien.pdf' },
  { id: 'r3', nom: 'Inspecteur Léon', pdfFilename: null },
  { id: 'r4', nom: 'Passant', pdfFilename: null },
  { id: 'r5', nom: 'Passant 2', pdfFilename: null },
];

test('la clé de comparaison ignore accents, casse et séparateurs', () => {
  assert.equal(cleNom('Le Migrant · Cousin'), 'le migrant cousin');
  assert.equal(cleNom('LE_MIGRANT - COUSIN'), 'le migrant cousin');
  assert.equal(cleNom('Éléa  d’Été'), 'elea d ete');
});

test('un nom de fichier identique au rôle est reconnu exactement, extension et séparateurs ignorés', () => {
  assert.deepEqual(rapprocherFichier('Le Migrant - Cousin.pdf', roles), { roleId: 'r1', certitude: 'exact' });
  assert.deepEqual(rapprocherFichier('inspecteur leon.PDF', roles), { roleId: 'r3', certitude: 'exact' });
});

test('un numéro ou un mot en plus donne une correspondance approchée, sur des mots entiers', () => {
  assert.deepEqual(rapprocherFichier('12 - Inspecteur Léon (scène 4).pdf', roles), { roleId: 'r3', certitude: 'approchee' });
  // « Cousin » n'est pas lu dans « Cousine » : le fichier va bien au rôle Cousine.
  assert.deepEqual(rapprocherFichier('Le Migrant - Cousine.pdf', roles), { roleId: 'r2', certitude: 'exact' });
});

test('le rôle au nom le plus précis l\'emporte, une égalité reste ambiguë', () => {
  assert.deepEqual(rapprocherFichier('Passant 2 - texte.pdf', roles), { roleId: 'r5', certitude: 'approchee' });
  const jumeaux = [{ id: 'a', nom: 'Garde', pdfFilename: null }, { id: 'b', nom: 'Garde', pdfFilename: null }];
  assert.deepEqual(rapprocherFichier('Garde.pdf', jumeaux), { roleId: null, certitude: 'ambigue' });
});

test('aucun rôle ne ressemble, ou nom trop court : pas de rôle choisi', () => {
  assert.deepEqual(rapprocherFichier('Scénario complet.pdf', roles), { roleId: null, certitude: 'aucune' });
  assert.deepEqual(rapprocherFichier('.pdf', roles), { roleId: null, certitude: 'aucune' });
  assert.deepEqual(rapprocherFichier('A.pdf', [{ id: 'x', nom: 'A', pdfFilename: null }]).certitude, 'exact');
  assert.deepEqual(rapprocherFichier('A propos de tout.pdf', [{ id: 'x', nom: 'A', pdfFilename: null }]), { roleId: null, certitude: 'aucune' });
});

test('rapprocherPdf garde l\'ordre des fichiers', () => {
  const res = rapprocherPdf(['Passant.pdf', 'Inconnu.pdf'], roles);
  assert.equal(res[0].roleId, 'r4');
  assert.equal(res[1].roleId, null);
});

test('décision : un rôle qui a déjà un PDF n\'est remplacé que sur demande', () => {
  const lignes = [{ roleId: 'r1', charger: true }, { roleId: 'r2', charger: true }];
  assert.deepEqual(decider(lignes, roles, false), ['charger', 'deja_un_pdf']);
  assert.deepEqual(decider(lignes, roles, true), ['charger', 'charger']);
});

test('décision : ligne décochée, sans rôle, ou deux fichiers vers le même rôle', () => {
  const lignes = [
    { roleId: 'r3', charger: true },
    { roleId: 'r3', charger: true },
    { roleId: '', charger: true },
    { roleId: 'r4', charger: false },
    { roleId: 'inexistant', charger: true },
  ];
  assert.deepEqual(decider(lignes, roles, false), ['charger', 'doublon', 'pas_de_role', 'ignore', 'pas_de_role']);
});

test('noms de pièces jointes : .pdf garanti, chemins retirés, doublons numérotés', () => {
  const { nomsPiecesUniques } = lib;
  assert.deepEqual(JSON.parse(JSON.stringify(nomsPiecesUniques(['Cousin.pdf', 'cousin.PDF', 'Texte', 'a/b\\c.pdf', '', 'Cousin.pdf']))), [
    'Cousin.pdf', 'cousin (2).pdf', 'Texte.pdf', 'a_b_c.pdf', 'document.pdf', 'Cousin (3).pdf',
  ]);
});
