// Casting : déplacer ou ajouter plusieurs profils sélectionnés dans d'autres rôles du projet (11/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

test('l\'action vérifie le projet, les rôles visés et ne touche pas aux profils déjà présents', () => {
  const code = lire('../src/lib/casting/actions.ts');
  const corps = code.split('export async function deplacerOuAjouterCastingEntries(')[1]?.split('\nexport async function ')[0];
  assert.ok(corps, 'action manquante');
  assert.match(corps, /if \(action === "deplacer" && roles\.length !== 1\) return \{ error:/);
  assert.match(corps, /if \(entries\.some\(\(e\) => e\.projet_id !== projetId\)\) return \{ error:/);
  assert.match(corps, /const accessError = await checkProjetAccess\(projetId\);\n  if \(accessError\) return \{ error: accessError \};/);
  assert.match(corps, /cibles\.some\(\(r\) => r\.projet_id !== projetId\)/);
  assert.match(corps, /dejaLa\.has\(`\$\{cible\}\|\$\{e\.figurant_id\}`\)/);
  assert.match(corps, /\.eq\("role_id", e\.role_id\)/, 'déplacement conditionné au rôle d\'origine');
  assert.match(corps, /await createCastingEntry\(r\.id, projetId, e\.figurant_id/, 'ajout par le même chemin que la Base Profils');
});

test('la barre de sélection du casting propose « Déplacer / Ajouter »', () => {
  const section = (lire('../src/components/casting/casting-role-section.tsx') + lire('../src/components/casting/actions-selection-role.tsx'));
  assert.match(section, /onClick=\{\(\) => setFenetre\("roles"\)\}>\s*↪ Déplacer \/ Ajouter/);
  assert.match(section, /<AutresRolesSelection\s+projetId=\{projetId\}\s+roleActuelId=\{role\.id\}/);
});
