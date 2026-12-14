// Présentiel : « 📄 Textes du jour » — les textes des rôles vus sur la journée, le rôle en page de titre (14/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL('../' + chemin, import.meta.url), 'utf8');
const js = ts.transpileModule(lire('src/lib/casting-presentiel/textes-du-jour.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const ex = {};
new Function('require', 'exports', js)((n) => { throw new Error('require ' + n); }, ex);
const { textesDuJour, nomDocumentTextes, nomDeFichierSur, nomsUniques, texteImprimable, pagesDuSommaire } = ex;

const roles = [
  { id: 'r2', nom: 'Rôle 10', pdf_storage_path: 'r2/a.pdf' },
  { id: 'r1', nom: 'Rôle 2', pdf_storage_path: 'r1/a.pdf' },
  { id: 'r3', nom: 'Le voisin', pdf_storage_path: null },
  { id: 'r4', nom: 'Jamais vu', pdf_storage_path: 'r4/a.pdf' },
];

test('seuls les rôles vus ce jour-là sont listés, par ordre alphabétique (2 avant 10)', () => {
  const t = textesDuJour(roles, [
    { role_id: 'r2', nom: 'Ana ALPHA', heure: null },
    { role_id: 'r1', nom: 'Bob BETA', heure: '10:00' },
    { role_id: 'r3', nom: 'Cléo GAMMA', heure: null },
    { role_id: null, nom: 'Sans RÔLE', heure: null },
  ]);
  assert.deepEqual(t.map((x) => x.role), ['Le voisin', 'Rôle 2', 'Rôle 10']);
  assert.deepEqual(t.map((x) => x.aUnTexte), [false, true, true]);
});

test('les profils d’un rôle sont dans l’ordre de passage, sans créneau à la fin', () => {
  const [t] = textesDuJour(roles, [
    { role_id: 'r1', nom: 'Ana ALPHA', heure: null },
    { role_id: 'r1', nom: 'Bob BETA', heure: '14:30' },
    { role_id: 'r1', nom: 'Cléo GAMMA', heure: '09:00' },
    { role_id: 'r1', nom: 'Dan DELTA', heure: null },
  ]);
  assert.deepEqual(t.profils.map((p) => p.nom), ['Cléo GAMMA', 'Bob BETA', 'Ana ALPHA', 'Dan DELTA']);
});

test('noms de fichiers : au nom du rôle, sans signe interdit, jamais deux fois le même', () => {
  const t = textesDuJour(
    [{ id: 'a', nom: 'Flic 1 / nuit', pdf_storage_path: 'a/x.pdf' }, { id: 'b', nom: 'Flic 1 : nuit', pdf_storage_path: 'b/x.pdf' }],
    [{ role_id: 'a', nom: 'A', heure: null }, { role_id: 'b', nom: 'B', heure: null }]
  );
  assert.deepEqual(t.map((x) => x.nomFichier), ['Texte - Flic 1 nuit.pdf', 'Texte - Flic 1 nuit (2).pdf']);
  assert.equal(nomDeFichierSur('  ...  '), 'fichier');
  assert.deepEqual(nomsUniques(['a.pdf', 'A.pdf', 'b']), ['a.pdf', 'A (2).pdf', 'b']);
  assert.equal(nomDocumentTextes('2026-12-14'), 'Textes du 14-12-2026.pdf');
});

test('page de titre : accents français gardés, le reste simplifié ou retiré', () => {
  assert.equal(texteImprimable('Éléa « la sœur » d’Agnès'), "Éléa « la soeur » d'Agnès");
  assert.equal(texteImprimable('🎬 Rôle – Łukasz…'), 'Rôle - Lukasz...');
  assert.equal(texteImprimable('Мария'), '');
});

test('sommaire : chaque rôle commence après la couverture et les pages du précédent', () => {
  assert.deepEqual(
    pagesDuSommaire([{ role: 'A', nbPages: 3 }, { role: 'B', nbPages: null }, { role: 'C', nbPages: 1 }, { role: 'D', nbPages: 0 }]),
    [{ role: 'A', page: 2 }, { role: 'B', page: null }, { role: 'C', page: 6 }, { role: 'D', page: 8 }]
  );
});

test('la journée propose le bouton, et le document se fabrique avec les bibliothèques déjà en place', () => {
  assert.match(lire('src/components/casting-presentiel/journee-contenu.tsx'), /<TextesDuJour/);
  const pdf = lire('src/lib/casting-presentiel/textes-pdf.ts');
  assert.match(pdf, /import\("jspdf"\)/);
  assert.match(pdf, /import\("pdfjs-dist"\)/);
  // Les textes passent par l'adresse protégée du rôle, jamais par une adresse publique du stockage.
  assert.match(lire('src/components/casting-presentiel/textes-du-jour.tsx'), /\/casting\/roles\/\$\{roleId\}\/pdf/);
});
