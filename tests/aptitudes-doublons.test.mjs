// Fautes de frappe dans les langues, sports, aptitudes (11/12/2026) : correction à la saisie + fusion des doublons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const transpiler = (src) =>
  ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const lib = {};
new Function('require', 'exports', transpiler(lire('../src/lib/figurants/aptitudes.ts')))(() => ({}), lib);
const champ = (cle) => lib.CHAMPS_APTITUDES.find((c) => c.cle === cle);

test('une faute de frappe prend l\'orthographe connue, sans rapprocher deux mots différents', () => {
  const sports = lib.vocabulaireAptitude(champ('sports').suggestions, [{ valeur: 'Fitness', nombre: 12 }, { valeur: 'Padel', nombre: 4 }]);
  assert.equal(lib.valeurProche('fitnesss', sports), 'Fitness');
  assert.equal(lib.valeurProche('Fitnes', sports), 'Fitness');
  assert.equal(lib.valeurProche('tenis', sports), 'Tennis');
  assert.equal(lib.valeurProche('Escalde', sports), 'Escalade');
  assert.equal(lib.valeurProche('Gold', sports), null, 'mots courts : pas de correction');
  assert.equal(lib.valeurProche('Parkour', sports), null);
  const aptitudes = champ('aptitudes').suggestions;
  assert.equal(lib.valeurProche('Permis C', aptitudes), null, 'Permis C n\'est pas une faute pour Permis B');
  assert.equal(lib.valeurProche('Permi B', aptitudes), 'Permis B');
  for (const c of lib.CHAMPS_APTITUDES) {
    for (const s of c.suggestions) assert.equal(lib.valeurProche(s, c.suggestions.filter((x) => x !== s)), null, `${s} confondu`);
  }
});

test('une faute répandue ne devient jamais une orthographe proposée', () => {
  const langues = lib.vocabulaireAptitude(champ('langues').suggestions, [
    { valeur: 'Français', nombre: 40 },
    { valeur: 'Fancais', nombre: 5 },
    { valeur: 'Tamoul', nombre: 2 },
  ]);
  assert.ok(langues.includes('Français'));
  assert.ok(!langues.includes('Fancais'));
  assert.ok(!langues.includes('Tamoul'), 'moins de 3 profils : pas proposée');
  assert.deepEqual(lib.normaliserAptitudes(['fancais', 'anglai', 'ANGLAIS', 'Tamoul'], langues), ['Français', 'Anglais', 'Tamoul']);
});

test('doublons : variantes regroupées sous l\'orthographe des suggestions ou la plus utilisée', () => {
  const groupes = lib.doublonsAptitude(champ('langues').suggestions, [
    { valeur: 'Français', nombre: 40 },
    { valeur: 'francais', nombre: 6 },
    { valeur: 'Fancais', nombre: 2 },
    { valeur: 'Anglais', nombre: 80 },
    { valeur: 'Wolof', nombre: 5 },
    { valeur: 'italien', nombre: 3 },
  ]);
  assert.deepEqual(groupes, [
    { proposee: 'Français', valeurs: [{ valeur: 'Français', nombre: 40 }, { valeur: 'francais', nombre: 6 }, { valeur: 'Fancais', nombre: 2 }] },
    { proposee: 'Italien', valeurs: [{ valeur: 'italien', nombre: 3 }] },
  ]);
});

test('fusion : variantes remplacées à leur place, sans doublon, autres valeurs intactes', () => {
  assert.deepEqual(lib.remplacerAptitude(['Wolof', 'Fancais', 'Anglais', 'Français'], ['Fancais'], 'Français'), ['Wolof', 'Français', 'Anglais']);
  assert.deepEqual(lib.remplacerAptitude(['Tenis'], ['Tenis'], 'Tennis'), ['Tennis']);
  assert.equal(lib.remplacerAptitude(['Anglais'], ['Fancais'], 'Français'), null);
});

test('fusion réservée aux comptes à accès complet, panneau visible seulement pour eux', () => {
  const action = lire('../src/lib/figurants/aptitudes-fusion.ts');
  assert.match(action, /^"use server";/);
  assert.match(action, /if \(!aAccesComplet\(profile\)\) return \{ error:/);
  assert.match(action, /if \(!CHAMPS_APTITUDES\.some\(\(c\) => c\.cle === cle\)\) return/);
  const page = lire('../src/app/figurants/page.tsx');
  assert.match(page, /\{libreService && \(\s*<AptitudesDoublonsPanel/);
  const vocab = lire('../src/lib/figurants/aptitudes-vocabulaire.ts');
  assert.match(vocab, /\.slice\(c\.suggestions\.length\)/, 'seules les valeurs courantes, sans nombre de profils');
});
