// Aperçus des liens partagés (WhatsApp, iMessage…) : le projet plutôt que le site en général, et l'adresse complète
// (code postal + ville) sur la fiche Base Profils. Demandes de Loïc du 06/12/2026.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(f, 'utf8');

test('chaque lien partagé a son aperçu au nom du projet', () => {
  for (const f of [
    'src/app/postuler/[token]/page.tsx',
    'src/app/casting/rejoindre/[token]/page.tsx',
    'src/app/casting/upload/[token]/page.tsx',
    'src/app/partage/casting/[token]/page.tsx',
    'src/app/partage/essayages/[token]/page.tsx',
    'src/app/partage/documents/[token]/page.tsx',
    'src/app/partage/validation/[token]/page.tsx',
    'src/app/recu/[token]/page.tsx',
  ]) {
    const s = lire(f);
    assert.match(s, /export async function generateMetadata/, f);
    assert.match(s, /apercuProjet\(/, f);
  }
});

test('projet confidentiel : seulement son nom de code ; photo d\'annonce du projet en image', () => {
  const a = lire('src/lib/apercu-lien.ts');
  assert.match(a, /projetNomPublic\(projet\)/);
  assert.match(a, /getAnnoncePhotoUrl\(/);
  assert.match(a, /siteName: "Booking Extras"/);
});

test('annonce masquée : l\'aperçu ne montre ni le titre ni le projet', () => {
  const s = lire('src/app/postuler/[token]/page.tsx');
  assert.match(s, /if \(a\.en_ligne === false\) return apercu\(\{ titre: "Annonce bientôt en ligne — Booking Extras" \}\)/);
});

test('fiche Base Profils : adresse avec code postal et ville', () => {
  const s = lire('src/app/figurants/[id]/page.tsx');
  assert.match(s, /\[figurant\.adresse, \[figurant\.code_postal, figurant\.ville\]\.filter\(Boolean\)\.join\(" "\)\]/);
});
