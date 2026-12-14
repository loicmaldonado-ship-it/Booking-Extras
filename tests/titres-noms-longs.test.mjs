// 14/12/2026 — vérification d'intégration « passe-complète (320 px) » en échec : « débordement +7px » sur la fiche
// d'un booking et d'un essayage, avec un nom de famille long et large (« PASSEMXMHMNWE ») depuis la police Clash
// Display. Le titre doit pouvoir couper un mot trop long sur téléphone, sans rien changer sur ordinateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');

test('téléphone : un mot trop long dans un titre se coupe au lieu de faire défiler la page de côté', () => {
  const debut = css.indexOf('@media (max-width: 479px) {');
  assert.ok(debut > 0);
  const regle = css.indexOf('h1, h2, h3 { overflow-wrap: anywhere; }');
  assert.ok(regle > debut, 'la règle est dans le bloc téléphone');
  // Rien avant le bloc téléphone : sur ordinateur, les titres gardent « break-word ».
  assert.doesNotMatch(css.slice(0, debut), /overflow-wrap: anywhere/);
  assert.match(css.slice(0, debut), /h1, h2, h3 \{ font-weight: 600; overflow-wrap: break-word; \}/);
});
