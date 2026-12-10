// Cartes de Candidatures et de Casting plus lisibles (demande de Loïc, 06/12/2026) : grande case de sélection,
// fenêtre d'actions fixée en bas de l'écran dans Candidatures, bouton « 📥 Candidatures » dans le Casting, et accès
// à toutes les photos d'un profil depuis sa carte de casting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const lire = (f) => readFileSync(f, 'utf8');
const caseSelection = lire('src/components/ui/case-selection.tsx');
const table = lire('src/components/candidatures/candidatures-table.tsx');
const carteCasting = lire('src/components/casting/casting-entry-manage-card.tsx');
const pageCasting = lire('src/app/casting/page.tsx');
const pageCandidatures = lire('src/app/candidatures/page.tsx');
const aide = lire('src/app/aide/page.tsx');

test('la case de sélection est grande, contrastée, vide puis pleine une fois cochée — sans ✓ (on croirait des profils validés)', () => {
  assert.match(caseSelection, /h-8 w-8/);
  assert.match(caseSelection, /border-2 border-text/);
  assert.match(caseSelection, /aria-pressed=\{coche\}/);
  assert.match(caseSelection, /coche \? "bg-text"/);
  assert.match(caseSelection, /\{coche && <span/);
  assert.doesNotMatch(caseSelection.replace(/^\/\/.*$/gm, ''), /✓/);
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
  assert.match(aide, /case blanche/);
  assert.doesNotMatch(aide, /grande case ✓/);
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
  const menu = lire('src/components/ui/menu-choix.tsx');
  assert.match(menu, /role="listbox"/);
  assert.match(menu, /aria-selected=\{actif\}/);
  assert.match(menu, /\{actif \? "✓" : ""\}/);
  assert.match(carteCasting, /<MenuStatut/);
  assert.doesNotMatch(carteCasting, /<StatusSelect/);
});

test('cartes : Candidatures 15rem ; Casting plus larges, photo sur le côté (07/12)', () => {
  assert.match(table, /minmax\(15rem,1fr\)/);
  assert.match(lire('src/components/casting/casting-role-section.tsx'), /minmax\(28rem,1fr\)/);
  const carte = lire('src/components/casting/casting-entry-manage-card.tsx');
  assert.match(carte, /min-\[480px\]:grid-cols-\[38%_minmax\(0,1fr\)\]/);
  assert.match(carte, /min-\[480px\]:col-span-2/);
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
  const menu = lire('src/components/ui/menu-choix.tsx');
  // Chaque statut garde sa couleur, dans la même typo (graisse retirée des tons).
  assert.match(menu, /couleurTon\(o\.tone\)/);
  assert.match(menu, /replace\(\/\\bfont-\\w\+\\b\/g, ""\)/);
  // Liste posée par-dessus la page : pas coupée dans un tableau qui défile.
  assert.match(menu, /createPortal\(/);
});

test('dos de la carte : le titre passe entre la case et l\'œil, les questions ne sont plus coupées', () => {
  assert.match(table, /justify-center px-10 text-\[11px\][^"]*"/);
  assert.match(table, /<span className="min-w-0 break-words text-text-muted">\{q\.label\}<\/span>/);
  assert.doesNotMatch(table, /<span className="truncate text-text-muted">\{q\.label\}/);
});

test('plus de pastille « 💬 Message » sur la photo (on ne pouvait pas cliquer dessus)', () => {
  assert.doesNotMatch(table, /absolute bottom-2 right-2 rounded-full bg-ink\/85/);
});

test('tous les menus déroulants du site passent par le menu au style du site (pastilles même forme, majuscules, titre non cliquable)', () => {
  const menu = lire('src/components/ui/menu-choix.tsx');
  assert.match(menu, /whitespace-nowrap rounded-full/);
  assert.match(menu, /uppercase tracking-wide/);
  assert.match(menu, /o\.value === "" \?/);
  assert.match(lire('src/components/ui/field.tsx'), /<SelectMenu/);
  assert.match(lire('src/components/ui/menu-statut.tsx'), /<MenuChoix/);
  // Plus aucun <select> natif visible en dehors du composant commun.
  const { execSync } = require('node:child_process');
  const restants = execSync("grep -rln '<select[ >]' src --include=*.tsx || true", { encoding: 'utf8' })
    .split('\n').filter(Boolean).filter((f) => !f.includes('components/ui/menu-choix.tsx') && !f.includes('components/ui/status-select.tsx'));
  assert.deepEqual(restants, []);
});

test('déroulants : la liste reste ouverte quand la page défile, suit son bouton et reste à l’écran (10/12/2026)', () => {
  const menu = readFileSync(new URL('../src/components/ui/menu-choix.tsx', import.meta.url), 'utf8');
  assert.match(menu, /image = requestAnimationFrame\(placer\)/);
  assert.match(menu, /window\.addEventListener\("resize", defilement\)/);
  assert.doesNotMatch(menu, /window\.addEventListener\("resize", fermer\)/);
  assert.match(menu, /Math\.min\(Math\.max\(8, v\), h - 160\)/);
});
