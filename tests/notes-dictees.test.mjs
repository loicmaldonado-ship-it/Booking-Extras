import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const m = {};
new Function('exports', ts.transpileModule(lire('src/lib/dictee/dictee-regles.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m);

// 30/12/2026, Loïc : « 1 3 4 tu peux les lancer » — 4 = notes dictées : un bouton micro sur les champs de notes.
test('la phrase dictée se pose à la suite de la note, avec une majuscule en début de phrase', () => {
  assert.equal(m.ajouterDictee('', 'porte des lunettes'), 'Porte des lunettes');
  assert.equal(m.ajouterDictee('Grand.', ' porte   des lunettes '), 'Grand. Porte des lunettes');
  assert.equal(m.ajouterDictee('Grand, barbu', 'porte des lunettes'), 'Grand, barbu porte des lunettes');
  assert.equal(m.ajouterDictee('Ligne 1\n', 'ligne 2'), 'Ligne 1\nLigne 2');
  assert.equal(m.ajouterDictee('Déjà là  ', 'élégant'), 'Déjà là élégant');
});

test('une dictée vide ne touche pas à la note', () => {
  assert.equal(m.ajouterDictee('Grand.', '   '), 'Grand.');
  assert.equal(m.ajouterDictee('', ''), '');
});

test('les refus du navigateur sont dits en clair ; un arrêt voulu ne dit rien', () => {
  assert.equal(m.messageErreurDictee('aborted'), null);
  assert.match(m.messageErreurDictee('not-allowed'), /Micro refusé/);
  assert.match(m.messageErreurDictee('service-not-allowed'), /Micro refusé/);
  assert.match(m.messageErreurDictee('no-speech'), /rien entendu/);
  assert.match(m.messageErreurDictee('audio-capture'), /Aucun micro/);
  assert.match(m.messageErreurDictee('network'), /internet/);
  assert.match(m.messageErreurDictee('autre'), /Réessaie/);
});

test('le bouton : en français, absent là où le navigateur ne sait pas dicter, micro coupé en quittant', () => {
  const b = lire('src/components/ui/dictee.tsx');
  assert.match(b, /if \(!possible\) return null;/);
  assert.match(b, /r\.lang = "fr-FR";/);
  assert.match(b, /useEffect\(\(\) => \(\) => reco\.current\?\.abort\(\), \[\]\);/);
  // L'état se lit dans le texte du bouton, pas dans une couleur.
  assert.match(b, /\{ecoute \? "⏹ Arrêter la dictée" : "🎤 Dicter"\}/);
  assert.match(b, /<span role="status"[^>]*>\s+J&apos;écoute… parle\./);
  // Aucune bibliothèque ajoutée : la reconnaissance vocale est celle du navigateur.
  assert.doesNotMatch(lire('package.json'), /speech|dictat/i);
});

test('branché sur les notes : cartes Bookings et Casting (bouton discret), fiche, booking, essayage', () => {
  assert.match(lire('src/components/casting/entry-notes-field.tsx'), /<BoutonDictee className=\{BOUTON_DICTEE_DISCRET\} onTexte=\{\(t\) => ecrire\(ajouterDictee\(texte\.current, t\)\)\} onFin=\{save\} \/>/);
  const table = lire('src/components/bookings/bookings-table.tsx');
  assert.match(table, /<BoutonDictee\s+className=\{BOUTON_DICTEE_DISCRET\}\s+disabled=\{disabled\}/);
  assert.match(table, /onFin=\{enregistrer\}/);
  assert.match(lire('src/components/ui/dictee.tsx'), /BOUTON_DICTEE_DISCRET = "hidden group-focus-within\/dictee:flex data-\[ecoute=true\]:flex"/);
  assert.match(lire('src/components/figurants/figurant-form.tsx'), /htmlFor="fiche-notes-internes">\s*<TextareaDictee id="fiche-notes-internes" name="notes_internes"/);
  assert.match(lire('src/components/bookings/booking-form.tsx'), /<TextareaDictee name="notes"/);
  assert.match(lire('src/components/essayages/essayage-form.tsx'), /htmlFor="essayage-notes">\s*<TextareaDictee id="essayage-notes" name="notes"/);
  assert.match(lire('src/app/aide/page.tsx'), /<UI>🎤 Dicter<\/UI> apparaît dessous/);
});
