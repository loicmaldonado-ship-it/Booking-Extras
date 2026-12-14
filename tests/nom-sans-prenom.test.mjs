// Prénom saisi deux fois : « Affoue » + « Affoue Kouassi » s'affichait « Affoue AFFOUE KOUASSI » (14/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL('../' + chemin, import.meta.url), 'utf8');
const js = ts.transpileModule(lire('src/lib/noms.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const ex = {};
new Function('require', 'exports', js)((n) => { throw new Error('require ' + n); }, ex);
const { nomSansPrenom } = ex;

test('le nom commence par le prénom : on propose le reste', () => {
  assert.equal(nomSansPrenom('Affoue', 'Affoue Kouassi'), 'Kouassi');
  assert.equal(nomSansPrenom('affoue', 'AFFOUE KOUASSI'), 'KOUASSI');
  assert.equal(nomSansPrenom('  Affoue ', '  Affoue   Kouassi  '), 'Kouassi');
});
test('accents et majuscules ignorés, prénom composé compris', () => {
  assert.equal(nomSansPrenom('Éléa', 'ELEA GRAVES'), 'GRAVES');
  assert.equal(nomSansPrenom('Jean-Marc', 'jean-marc Dupont'), 'Dupont');
  assert.equal(nomSansPrenom('Marie Claire', 'Marie Claire Le Gall'), 'Le Gall');
});
test('« Nom Prénom » dans le champ nom : on propose le début', () => {
  assert.equal(nomSansPrenom('Affoue', 'Kouassi Affoue'), 'Kouassi');
});
test('rien à proposer : nom normal, nom égal au prénom, simple ressemblance', () => {
  assert.equal(nomSansPrenom('Affoue', 'Kouassi'), null);
  assert.equal(nomSansPrenom('Martin', 'Martin'), null);
  assert.equal(nomSansPrenom('Paul', 'Paulin Durand'), null);
  assert.equal(nomSansPrenom('Jean', 'Jean-Baptiste'), null);
  assert.equal(nomSansPrenom('', 'Kouassi'), null);
  assert.equal(nomSansPrenom(null, undefined), null);
});
test('les formulaires d’inscription disent « Nom de famille » et guident le remplissage automatique', () => {
  const inscription = lire('src/components/candidatures/postuler-form.tsx');
  assert.match(inscription, /name="prenom" required autoComplete="given-name"/);
  assert.match(inscription, /<ChampNomFamille autoComplete="family-name"/);
  assert.match(lire('src/components/figurants/figurant-form.tsx'), /<ChampNomFamille defaultValue=\{figurant\?\.nom\}/);
  const sansCompte = lire('src/components/casting/postuler-casting-sans-compte.tsx');
  assert.match(sansCompte, /Nom de famille \*/);
  assert.match(sansCompte, /<SaisieNomFamille required autoComplete="family-name"/);
  const champ = lire('src/components/ui/champ-nom-famille.tsx');
  assert.match(champ, /label="Nom de famille"/);
  assert.match(champ, /name="nom"/);
});
