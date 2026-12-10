// Fiche profil redessinée (10/12/2026) : portrait en grand, repères, deux colonnes. Les droits ne bougent pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fiche = readFileSync(new URL('../src/app/figurants/[id]/page.tsx', import.meta.url), 'utf8');

test('fiche profil : en-tête avec portrait, repères et actions ; blocs en deux colonnes', () => {
  assert.match(fiche, /<header className="carte-cascade grid overflow-hidden rounded-2xl border-2 border-border-strong/);
  assert.match(fiche, /\["Taille", cm\(figurant\.taille_cm\)\]/);
  assert.match(fiche, /Pas encore de portrait/);
  assert.match(fiche, /grid items-start gap-5 lg:grid-cols-3/);
  for (const bloc of ['Photos', 'Mensurations', 'Journées', 'Messagerie interne', 'Coordonnées', 'Espace personnel', 'Disponibilités', 'Liens']) {
    assert.match(fiche, new RegExp(`aria-label="${bloc}"`), bloc);
  }
  assert.doesNotMatch(fiche, /max-w-4xl/);
  assert.match(fiche, /À compléter : \{mensurationsManquantes\.join\(", "\)\}/);
});

test('fiche profil : mêmes garde-fous qu’avant (projets accessibles, suppression, révocation)', () => {
  // Journées, messages et costumes restent limités aux projets accessibles.
  assert.ok((fiche.match(/idsOrNone\(accessibleIds\)/g) ?? []).length >= 4);
  assert.match(fiche, /\{profile\?\.isOwner && <DeleteFigurantConfirm/);
  assert.match(fiche, /peutRevoquer=\{aAccesComplet\(profile\)\}/);
  assert.match(fiche, /if \(!profile\) notFound\(\);/);
  // Une journée passée le dit en toutes lettres, pas seulement par un fond plus clair.
  assert.match(fiche, />passée<\/span>/);
});
