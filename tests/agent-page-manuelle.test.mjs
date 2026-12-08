// Profils d'agent : page saisie à la main quand l'agent s'est trompé de lien (08/12/2026, demande de Loïc), et ✕ qui
// retire aussi la copie de la photo sur la fiche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const charger = (chemin) => {
  const code = ts.transpileModule(lire(chemin), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const lib = {};
  new Function('require', 'exports', code)(() => ({}), lib);
  return lib;
};

test('lien saisi : protocole ajouté, seulement http(s)', () => {
  const { lienPropre } = charger('../src/lib/casting/lien-page.ts');
  assert.equal(lienPropre('agence.fr/omar-sy'), 'https://agence.fr/omar-sy');
  assert.equal(lienPropre('  '), null);
  assert.equal(lienPropre('javascript:alert(1)'), 'invalide');
  assert.equal(lienPropre('pasunsite'), 'invalide');
});

test('suivi des photos recopiées : ancien format (chemin seul) et nouveau (chemin#id)', () => {
  const src = lire('../src/lib/casting/agents-fiche.ts');
  const debut = src.indexOf('export function cheminsSurFiche');
  const fin = src.indexOf('export async function recopierPhotosSurFiche');
  const code = ts.transpileModule(src.slice(debut, fin), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const lib = {};
  new Function('exports', code)(lib);
  const liste = ['p/a/1.jpg', 'p/a/2.jpg#photo-2'];
  assert.deepEqual([...lib.cheminsSurFiche(liste)], ['p/a/1.jpg', 'p/a/2.jpg']);
  assert.equal(lib.idPhotoSurFiche(liste, 'p/a/2.jpg'), 'photo-2');
  assert.equal(lib.idPhotoSurFiche(liste, 'p/a/1.jpg'), null);
  assert.equal(lib.idPhotoSurFiche(null, 'x'), null);
});

test('corriger le lien : accès vérifié, lien enregistré seulement si la page est confirmée', () => {
  const src = lire('../src/lib/casting/agents-actions.ts');
  const fn = src.slice(src.indexOf('export async function corrigerLienPage'), src.indexOf('export type ResultatPhotosAgent'));
  assert.match(fn, /checkProjetAccess\(p\.projet_id\)/);
  assert.match(fn, /lienPropre\(/);
  assert.match(fn, /res\.apercu && \(res\.apercu\.nomVerifie \|\| forcer\) \? await enregistrerLienPage/);
  // Le lien de la fiche est remplacé, pas ajouté en double.
  assert.match(fn, /update\(\{ url: lien, label: "Page comédien·ne" \}\)\.eq\("id", ancien\.id\)/);
  // Déjà retenu·e (dans le Casting) : l'import marche aussi.
  assert.match(src, /p\.statut === "en_attente" \|\| \(p\.statut === "acceptee" && !!p\.entry_id\)/);
  assert.match(src, /\.update\(\{ photos \}\)\.eq\("id", p\.id\)\.neq\("statut", "refusee"\)/);
});

test('✕ sur une photo de proposition : la copie sur la fiche part aussi', () => {
  const src = lire('../src/lib/casting/agents-actions.ts');
  const fn = src.slice(src.indexOf('export async function retirerPhotoProposition'));
  assert.match(fn, /idPhotoSurFiche\(p\.photos_sur_fiche, chemin\)/);
  assert.match(fn, /from\("figurant_photos"\)\.delete\(\)\.eq\("id", idFiche\)/);
  assert.match(fn, /storage\.from\("figurant-photos"\)\.remove/);
});

test('boîte des agents : bouton de saisie sur les propositions en attente et retenues', () => {
  const src = lire('../src/components/casting/boite-reception-agents.tsx');
  assert.match(src, /<LienPageManuel p=\{p\} \/>/);
  assert.match(src, /p\.statut === "acceptee" && p\.dansLeCasting && <LienPageManuel p=\{p\} \/>/);
  assert.match(src, /corrigerLienPage\(p\.id, lien, forcer\)/);
});
