// Cartes de Candidatures et de Casting plus lisibles (demande de Loïc, 06/12/2026) : grande case de sélection,
// fenêtre d'actions fixée en bas de l'écran dans Candidatures, bouton « 📥 Candidatures » dans le Casting, et accès
// à toutes les photos d'un profil depuis sa carte de casting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(f, 'utf8');
const caseSelection = lire('src/components/ui/case-selection.tsx');
const table = lire('src/components/candidatures/candidatures-table.tsx');
const carteCasting = lire('src/components/casting/casting-entry-manage-card.tsx');
const pageCasting = lire('src/app/casting/page.tsx');
const pageCandidatures = lire('src/app/candidatures/page.tsx');
const aide = lire('src/app/aide/page.tsx');

test('la case de sélection est grande, contrastée et cochée avec un ✓ (pas seulement la couleur)', () => {
  assert.match(caseSelection, /h-10 w-10/);
  assert.match(caseSelection, /border-2 border-text/);
  assert.match(caseSelection, /aria-pressed=\{coche\}/);
  assert.match(caseSelection, /✓/);
});

test('Candidatures et Casting utilisent la même case de sélection', () => {
  assert.match(table, /<CaseSelection/);
  assert.match(carteCasting, /<CaseSelection/);
});

test('Candidatures : les actions sur la sélection sont dans une fenêtre fixée en bas', () => {
  assert.match(table, /aria-label="Actions sur la sélection"/);
  assert.match(table, /fixed inset-x-0 bottom-4/);
});

test('Casting : bouton « 📥 Candidatures » vers les annonces du projet, selon l\'accès', () => {
  assert.match(pageCasting, /hasSectionAccess\(profile, "\/candidatures"\) && \(/);
  assert.match(pageCasting, /\/candidatures\?projet_id=\$\{currentProjetId\}/);
  assert.match(pageCasting, /📥 Candidatures/);
  assert.match(pageCandidatures, /projet_id/);
});

test('Casting : la carte d\'un profil ouvre toutes ses photos', () => {
  assert.match(carteCasting, /<BoutonGalerie/);
  assert.match(carteCasting, /toutesLesPhotos/);
  assert.match(carteCasting, /📷/);
});

test('/aide décrit la fenêtre d\'actions, le bouton Candidatures et les photos du casting', () => {
  assert.match(aide, /fenêtre d&apos;actions reste fixée en bas de l&apos;écran/);
  assert.match(aide, /<UI>📥 Candidatures<\/UI> ouvre les candidatures des annonces du projet/);
  assert.match(aide, /<UI>📷 N photos<\/UI>/);
});

test('fiche complète (tri un par un) : les photos défilent à la souris (survol, flèches, glissé)', () => {
  const tri = lire('src/components/candidatures/tri-rapide.tsx');
  assert.match(tri, /onMouseEnter=\{\(\) => setPhotoIndex\(i\)\}/);
  assert.match(tri, /aria-label="Photo suivante"/);
  assert.match(tri, /aria-label="Photo précédente"/);
  assert.match(tri, /onWheel=/);
  assert.match(lire('src/app/aide/page.tsx'), /survole les vignettes/);
});

test('Casting : le statut se choisit dans un menu au style du site (plus le menu du Mac), statut en cours marqué ✓', () => {
  const menu = lire('src/components/ui/menu-statut.tsx');
  assert.match(menu, /role="listbox"/);
  assert.match(menu, /aria-selected=\{actif\}/);
  assert.match(menu, /\{actif \? "✓" : ""\}/);
  assert.match(carteCasting, /<MenuStatut/);
  assert.doesNotMatch(carteCasting, /<StatusSelect/);
});

test('cartes un peu moins larges qu\'au premier jet (15rem)', () => {
  assert.match(table, /minmax\(15rem,1fr\)/);
  assert.match(lire('src/components/casting/casting-role-section.tsx'), /minmax\(15rem,1fr\)/);
});

test('le menu de statut au style du site remplace le menu du Mac partout (Casting, Bookings, Essayages, Présentiel)', () => {
  for (const f of [
    'src/components/casting/casting-entry-manage-card.tsx',
    'src/components/bookings/bookings-table.tsx',
    'src/components/essayages/essayage-journee-table.tsx',
    'src/components/casting-presentiel/presentiel-journee-table.tsx',
  ]) {
    const s = lire(f);
    assert.match(s, /<MenuStatut/, f);
    assert.doesNotMatch(s, /<StatusSelect/, f);
  }
  const menu = lire('src/components/ui/menu-statut.tsx');
  // Chaque statut garde sa couleur, dans la même typo (graisse retirée des tons).
  assert.match(menu, /couleur\(o\.tone\)/);
  assert.match(menu, /replace\(\/\\bfont-\\w\+\\b\/g, ""\)/);
  // Liste posée par-dessus la page : pas coupée dans un tableau qui défile.
  assert.match(menu, /createPortal\(/);
});
