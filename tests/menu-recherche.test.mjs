import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('menus déroulants : champ de recherche au-delà de 10 choix, Entrée prend le premier résultat', () => {
  const m = lire('src/components/ui/menu-choix.tsx');
  assert.match(m, /const SEUIL_RECHERCHE = 10;/);
  assert.match(m, /options\.length > SEUIL_RECHERCHE/);
  assert.match(m, /type="search"/);
  assert.match(m, /e\.key === "Enter"[\s\S]{0,160}\.click\(\)/);
});

test('↪ Déplacer / Ajouter : recherche dans les rôles, les rôles cochés restent visibles', () => {
  const a = lire('src/components/casting/autres-roles-selection.tsx');
  assert.match(a, /!q \|\| choisis\.includes\(r\.id\) \|\| simplifier\(r\.nom\)\.includes\(q\)/);
  assert.match(a, /rolesVisibles\.map/);
});
