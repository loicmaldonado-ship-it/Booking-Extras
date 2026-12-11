// Bandeau projet : le nom de la page se voit d'un coup d'œil (06/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('surtitre en gros, en noir (lisible pour tout le monde, Mathieu est daltonien)', () => {
  assert.match(lire('src/components/projets/bandeau-projet.tsx'), /text-2xl font-bold uppercase tracking-wide text-text sm:text-3xl/);
});

test('chaque page nomme où on est', () => {
  assert.match(lire('src/components/bookings/entete-projet.tsx'), /actif === "essayages" \? "👗 Essayages" : "📋 Bookings"/);
  assert.match(lire('src/app/candidatures/page.tsx'), /📥 Candidatures/);
  // Bookings en une seule page (12/12/2026) : la journée porte le bandeau « 📋 Bookings » du projet, puis son propre
  // encadré « J3 · Mercredi 16/12/2026 ».
  assert.match(lire('src/app/bookings/documents/page.tsx'), /<EnteteProjet[\s\S]*?actif="journees"/);
  assert.match(lire('src/app/bookings/documents/page.tsx'), /<section aria-label="Journée de tournage"/);
  assert.match(lire('src/app/projets/[id]/page.tsx'), /🗂️ Fiche projet/);
  assert.match(lire('src/app/essayages/journee/page.tsx'), /👗 Journée d&apos;essayage/);
  assert.match(lire('src/app/casting/presentiel/journee/page.tsx'), /📅 Journée de casting/);
});
