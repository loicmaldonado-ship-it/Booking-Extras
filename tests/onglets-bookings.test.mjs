// Bookings en onglets (demande de Loïc, 05/12/2026) : bandeau du projet + onglets Journées / Essayages / Réserve /
// Liens de validation, sans contourner les accès par section des assistant·es.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('les quatre onglets, « Essayages » reste sa propre page', () => {
  const src = lire('src/components/bookings/onglets-bookings.tsx');
  assert.match(src, /\["journees", "essayages", "reserve", "validation"\]/);
  assert.match(src, /essayages: \{ libelle: "👗 Essayages", href: "\/essayages" \}/);
  // Onglet actif en couleur pleine, les autres cerclés.
  assert.match(src, /border-coral bg-coral text-ink/);
  assert.match(src, /border-border-strong bg-ink/);
});

test('un onglet de section non autorisée ne s\'affiche pas', () => {
  const src = lire('src/components/bookings/entete-projet.tsx');
  assert.match(src, /hasSectionAccess\(profile, "\/bookings"\)/);
  assert.match(src, /hasSectionAccess\(profile, "\/essayages"\)/);
  assert.match(src, /o === "essayages" \? voitEssayages : voitBookings/);
});

test('Bookings et Essayages partagent le même bandeau', () => {
  assert.match(lire('src/app/bookings/page.tsx'), /<EnteteProjet projetId=\{currentProjetId\} projet=\{projet\} actif=\{onglet\} \/>/);
  assert.match(lire('src/app/essayages/page.tsx'), /<EnteteProjet projetId=\{currentProjetId\} projet=\{projet\} actif="essayages" \/>/);
  assert.match(lire('src/app/bookings/documents/page.tsx'), /<BandeauProjet/);
});
