// Candidatures : bouton « 🎬 Casting » dans le bandeau d'une annonce, qui ouvre le casting du projet de l'annonce
// (même mécanique que « 📋 Bookings » : projet courant puis redirection), seulement pour qui a accès au Casting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync('src/app/candidatures/page.tsx', 'utf8');

test('le bandeau d\'une annonce propose « 🎬 Casting » vers le casting du projet', () => {
  assert.match(page, /setCurrentProjet\.bind\(null, annonce\.projet_id, "\/casting"\)/);
  assert.match(page, /🎬 Casting/);
});

test('le bouton Casting n\'apparaît qu\'avec l\'accès à la section Casting', () => {
  assert.match(page, /hasSectionAccess\(profile, "\/casting"\) && \(\s*<form action=\{setCurrentProjet\.bind\(null, annonce\.projet_id, "\/casting"\)\}/);
});

test('/aide mentionne le bouton dans le chapitre Candidatures', () => {
  const aide = readFileSync('src/app/aide/page.tsx', 'utf8');
  assert.match(aide, /<UI>🎬 Casting<\/UI> et\{" "\}\s*<UI>📋 Bookings<\/UI> t&apos;emmènent directement/);
});
