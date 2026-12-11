import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
// Texte à l'écran seulement : sans les commentaires.
const sansCommentaires = (src) =>
  src.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trimStart().startsWith('//')).join('\n');

// 10/12/2026, Loïc : « appelle plus ça figurants, appelle juste ça profils. Profils ou Rôle. […] L'exception c'est le
// rôle en fait. Une catégorie séparée. » Puis : « Attention pas dans booking car il s'agit de figurants pour le coup. »

test('Base Profils : onglets « Profils » et « Rôle », plus de « Figurant·e » à l\'écran', () => {
  const page = sansCommentaires(lire('src/app/figurants/page.tsx'));
  assert.match(page, />\s*Profils\s*<\/Link>/);
  assert.match(page, /Rôle &amp; casting/);
  for (const f of ['src/app/figurants/page.tsx', 'src/app/figurants/[id]/page.tsx', 'src/components/figurants/figurant-form.tsx', 'src/app/page.tsx', 'src/app/manifest.ts', 'src/app/admin/page.tsx']) {
    assert.doesNotMatch(sansCommentaires(lire(f)), /[Ff]igurant·e|[Ff]igurants? [a-zé]|base Figurants/, f);
  }
});

test('fiche : pastilles « Profil » et « Rôle », case « Fait aussi des rôles »', () => {
  const fiche = sansCommentaires(lire('src/app/figurants/[id]/page.tsx'));
  assert.match(fiche, />Profil<\/span>/);
  assert.match(fiche, />Rôle<\/span>/);
  const formulaire = sansCommentaires(lire('src/components/figurants/figurant-form.tsx'));
  assert.match(formulaire, /Fait aussi des rôles/);
  assert.match(formulaire, /Rôle \(comédien·ne\)/);
});

test('côté Booking, on garde « figurant·e »', () => {
  assert.match(lire('src/app/bookings/nouveau/page.tsx'), /pour un·e figurant·e/);
  assert.match(lire('src/components/bookings/booking-form.tsx'), /<Field label="Figurant" required>/);
  assert.match(lire('src/lib/bookings/actions.ts'), /Ce figurant est déjà booké ce jour-là/);
  assert.match(lire('src/components/essayages/essayage-form.tsx'), /<Field label="Figurant" required>/);
});
