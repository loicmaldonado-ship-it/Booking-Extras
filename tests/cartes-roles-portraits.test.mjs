import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const liste = lire('src/components/casting/casting-roles-liste.tsx');

// 30/12/2026, Loïc : « Propose-moi une amélioration de design des cartes pliées dans Casting » → « On garde Portraits »,
// puis « Remets l'animation pour que les portraits s'envolent et quand on clique sur un profil ça nous envoie vers lui ».
test('carte de rôle repliée : une bande de cinq portraits, la dernière case compte le reste', () => {
  assert.match(lire('src/app/casting/page.tsx'), /visages: profils\.slice\(0, 5\)\.map\(\(e\) => \(\{\s+figurantId: e\.figurant_id,/);
  assert.match(liste, /className="visages grid grid-cols-5 gap-1\.5"/);
  assert.match(liste, /it\.visages\.slice\(0, it\.nbProfils > 5 \? 4 : 5\)\.map/);
  assert.match(liste, /\+\{it\.nbProfils - 4\}/);
  // Trois cartes par ligne sur grand écran, pour que les portraits soient lisibles.
  assert.match(liste, /<div ref=\{grille\} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">/);
});

test('un clic sur un portrait emmène à ce profil, sans replier ni déplier la carte par erreur', () => {
  assert.match(
    liste,
    /aria-label=\{`Aller à \$\{v\.nom\}`\}\s+onClick=\{\(e\) => \{\s+e\.stopPropagation\(\);\s+allerAuProfil\(it\.id, v\.figurantId\);/
  );
  // Le portrait est un vrai bouton : atteignable au clavier, nommé pour les lecteurs d'écran.
  assert.match(liste, /<button\s+key=\{v\.figurantId\}\s+type="button"\s+style=\{\{ "--rang": i \} as CSSProperties\}/);
});

test("l'éventail au survol reste : chaque portrait a son rang, le portrait pointé grossit moins qu'un petit rond", () => {
  const css = lire('src/app/globals.css');
  assert.match(css, /\.carte-role \.visages > \*:hover \{ position: relative; z-index: 1; transform: translateY\(-4px\) scale\(var\(--zoom-visage, 1\.45\)\);/);
  assert.match(liste, /"--zoom-visage": 1\.2/);
  assert.match(css, /\.carte-role:hover \.visages > \*, \.carte-role \.visages > \*:hover \{ transform: none; \}/); // mouvement réduit
});

test('la carte dit où en sont les profils, en mots : à traiter, validés, en attente', () => {
  assert.match(lire('src/app/casting/page.tsx'), /aTraiter: profils\.filter\(\(e\) => e\.statut === "envoyé"\)\.length,/);
  assert.match(liste, /🎥 \{it\.compte\.aTraiter\} à traiter/);
  assert.match(liste, /✅ \{it\.compte\.valides\} validé/);
  assert.match(liste, /en attente<\/span>/);
  assert.match(liste, /\{estVisible\(it\) \? "👁️ Visible" : "🙈 Invisible"\}/);
  assert.match(liste, /🤝 \{ouvertAuxAgents\(it\) \? "Agents" : "Sans agents"\}/);
});
