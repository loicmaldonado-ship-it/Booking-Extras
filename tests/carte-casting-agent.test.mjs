// Carte Casting d'un profil envoyé par un agent (08/12/2026) : contact = agent si pas de coordonnées perso, bloc
// agent pour tous les rôles, bande démo et page de l'agence sur la carte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const carte = lire('src/components/casting/casting-entry-manage-card.tsx');

test('les liens de la fiche arrivent avec les profils du casting', () => {
  assert.match(lire('src/lib/casting/data.ts'), /pantalon, figurant_liens\(label, url\)\)/);
});

test('liens sur la carte : http(s) seulement, bande démo d’abord, sans doublon', () => {
  const debut = carte.indexOf('export function liensPourCarte');
  const corps = carte.slice(debut, carte.indexOf('\n}\n', debut) + 3).replace('export function', 'function');
  const js = ts.transpileModule(corps, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const liensPourCarte = new Function(`${js}; return liensPourCarte;`)();
  const r = liensPourCarte([
    { label: 'Page comédien·ne', url: 'https://agence.fr/a' },
    { label: 'Bande démo', url: 'https://vimeo.com/1' },
    { label: 'Autre', url: 'javascript:alert(1)' },
    { label: 'Doublon', url: 'https://agence.fr/a' },
  ]);
  assert.deepEqual(r.map((l) => l.url), ['https://vimeo.com/1', 'https://agence.fr/a']);
  assert.deepEqual(liensPourCarte(undefined), []);
});

test('contact par l’agent, bloc agent dès qu’un agent est connu, liens ouverts dans un nouvel onglet', () => {
  assert.match(carte, /const contactParAgent = !f\?\.telephone && !f\?\.email && !!\(f\?\.agent_telephone \|\| f\?\.agent_email\)/);
  assert.match(carte, /<ContactIcons telephone=\{f\?\.agent_telephone\} email=\{f\?\.agent_email\}/);
  assert.match(carte, /\(showAgent \|\| aUnAgent\) &&/);
  assert.match(carte, /rel="noopener noreferrer"/);
  assert.match(carte, /🌐 Page agence/);
});
