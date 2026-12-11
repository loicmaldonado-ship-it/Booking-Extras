import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('notification d’envoi de casting : lien direct vers la carte du profil (projet basculé si accessible)', () => {
  // La règle est écrite une fois (fenêtre d'équipe et cloche la partagent).
  assert.match(lire('src/lib/notifications/actions.ts'), /lien: lienNotification\(n\)/);
  const n = lire('src/lib/equipe-fil/activite.ts');
  assert.match(n, /n\.type === "casting" && n\.lien === "\/casting" && n\.figurant_id/);
  assert.match(n, /\/casting\/aller\?profil=\$\{n\.figurant_id\}/);
  const r = lire('src/app/casting/aller/route.ts');
  assert.match(r, /accessibles === null \|\| accessibles\.includes\(projet\)/);
  assert.match(r, /\/casting\?profil=\$\{profil\}/);
});

test('Casting : recherche d’un nom → boutons « → Prénom NOM · rôle » qui ouvrent le rôle et descendent à la carte', () => {
  const l = lire('src/components/casting/casting-roles-liste.tsx');
  assert.match(l, /function allerAuProfil\(roleId: string, figurantId: string\)/);
  assert.match(l, /→ \{p\.nom\} · \{p\.roleNom\}/);
  const s = lire('src/components/casting/casting-role-section.tsx');
  assert.match(s, /id=\{`profil-\$\{role\.id\}-\$\{entry\.figurant_id\}`\}/);
  const p = lire('src/app/casting/page.tsx');
  assert.match(p, /profil\?: string/);
  assert.match(p, /profilCible=\{entreeCiblee \?/);
});
