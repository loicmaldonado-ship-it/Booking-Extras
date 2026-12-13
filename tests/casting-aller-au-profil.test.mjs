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

// 13/12/2026 : une deuxième notification cliquée alors qu'on est déjà dans le Casting ne menait nulle part (la liste
// retenait seulement « déjà fait »). Elle retient maintenant qui a été ciblé.
test('arrivée par une notification : une autre personne ciblée ensuite est bien ouverte, la même ne rejoue pas', () => {
  const liste = lire('src/components/casting/casting-roles-liste.tsx');
  assert.match(liste, /const cibleFaite = useRef<string \| null>\(null\);/);
  assert.match(liste, /const cleCible = profilCible \? `\$\{profilCible\.roleId\}:\$\{profilCible\.figurantId\}` : null;/);
  assert.match(liste, /if \(!profilCible \|\| !cleCible \|\| cibleFaite\.current === cleCible\) return;\s+cibleFaite\.current = cleCible;/);
});

// 13/12/2026, Loïc : « Tu pourrais ajouter sur les cartes des profils leur rôle ? Quand y'a beaucoup, le rôle est en
// haut, on voit plus l'info » et « fixer le haut quand c'est déplié pour qu'on puisse rapidement replier ».
test('rôle déplié : son nom sur chaque carte de profil, barre collée en haut, repli qui ramène à la carte', () => {
  const carte = lire('src/components/casting/casting-entry-manage-card.tsx');
  assert.match(carte, /\{roleNom && \(\s+<span className="break-words text-sm font-semibold text-text" title="Le rôle pour lequel ce profil est proposé">\s+🎭 \{roleNom\}/);
  assert.match(lire('src/components/casting/casting-role-section.tsx'), /roleNom=\{role\.nom\}/);
  const liste = lire('src/components/casting/casting-roles-liste.tsx');
  // La barre reste en haut de l'écran, sur un fond plein (les cartes ne se lisent pas au travers).
  assert.match(liste, /className="barre-role-ouvert sticky top-0 z-20 [^"]*\bbg-ink\b[^"]*"/);
  assert.match(liste, /🎭 \{nomAffiche\(it\)\}/);
  assert.match(liste, /\{ouverts\.size > 1 && \(\s+<button type="button" className=\{boutonClair\} onClick=\{toutReplier\}>\s+▲ Tout replier \(\{ouverts\.size\}\)/);
  // Replier ramène à la carte du rôle ; ouvrir garde le défilement vers le rôle déplié.
  assert.match(liste, /if \(!ouverts\.has\(id\)\) aDefiler\.current = id;\s+else aRetrouver\.current = id;/);
  assert.match(liste, /document\.getElementById\(`role-carte-\$\{replie\}`\)\?\.scrollIntoView\(\{ block: "center" \}\);/);
  assert.match(liste, /id=\{`role-carte-\$\{it\.id\}`\}/);
  assert.match(lire('src/app/aide/page.tsx'), /<UI>▲ Tout replier<\/UI>/);
});
