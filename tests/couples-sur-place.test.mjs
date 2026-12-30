import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// 28/12/2026, demande de Loïc : « qu'on voie le partenaire sans que ça nous envoie sur une autre page », et qu'un
// couple se voie « ensemble et séparément » une fois envoyé en booking.
test('couple : le ou la partenaire s\'ouvre dans une fenêtre, sans quitter la page', () => {
  const bouton = lire('src/components/figurants/bouton-partenaire.tsx');
  assert.match(bouton, /<PreviewModal items=\{liste\} index=\{0\}/);
  assert.match(bouton, /aria-haspopup="dialog"/);
  // Le texte dit qui c'est : jamais la seule image ou la seule couleur.
  assert.match(bouton, /👫 En couple avec/);
  assert.doesNotMatch(bouton, /href=/);
  assert.match(lire('src/components/figurants/figurant-preview-modal.tsx'), /export function PreviewModal\(/);
  // Candidatures : plus de lien qui ouvre la fiche dans un autre onglet.
  const table = lire('src/components/candidatures/candidatures-table.tsx');
  assert.match(table, /s\.partenaire && \(\s*<BoutonPartenaire/);
  assert.doesNotMatch(table, /href=\{`\/figurants\/\$\{s\.partenaire\.id\}`\}/);
  const page = lire('src/app/candidatures/[id]/page.tsx');
  assert.match(page, /<BoutonPartenaire\s+taille="grand"/);
  assert.doesNotMatch(page, /href=\{`\/figurants\/\$\{partenaire\.id\}`\}/);
});

test('couple en booking : chaque carte porte l\'autre, les deux restent côte à côte', () => {
  const page = lire('src/app/bookings/documents/page.tsx');
  // 30/12/2026 : candidatures à deux ET couples posés par l'équipe, lus ensemble.
  assert.match(page, /couplesDuProjet\(projet_id\)/);
  assert.match(lire('src/lib/bookings/couples.ts'), /Promise\.all\(\[partenairesDuProjet\(projetId\), couplesManuelsDuProjet\(projetId\)\]\)/);
  assert.match(page, /b\.partenaire = \{ id: p\.id, prenom: p\.prenom, nom: p\.nomFamille, ville: p\.ville, portraitUrl:/);
  const table = lire('src/components/bookings/bookings-table.tsx');
  assert.match(table, /export function rapprocherCouples</);
  // Liste et trombinoscope ; dans le trombinoscope, après le tri alphabétique.
  assert.match(table, /rows: rapprocherCouples\(g\.rows\)/);
  assert.match(table, /rapprocherCouples\(\[\.\.\.group\.rows\]\.sort\(\(a, b\) => comparerNoms\(a\.figurants, b\.figurants\)\)\)/);
  // Partenaire absent·e de la journée : dit en toutes lettres.
  assert.match(table, /Pas dans cette journée/);
  // Avec son booking du jour quand il ou elle est dans la journée.
  assert.match(table, /partenaire=\{ligne \? itemDeLaLigne\(ligne\) : r\.partenaire\}/);
});
