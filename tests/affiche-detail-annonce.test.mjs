import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('affiche et QR code directement dans « Détail de l’annonce » (Candidatures), même texte de partage que la page de l’annonce', () => {
  const candidatures = lire('../src/app/candidatures/page.tsx');
  assert.match(candidatures, /<AffichePublier annonceId=\{annonceComplete\.id\}/);
  assert.match(candidatures, /Télécharger le QR code/);
  // Questions, dates, moodboard : fenêtre, plus une autre page.
  assert.match(candidatures, /<FenetreReglagesAnnonce/);
  assert.doesNotMatch(candidatures, /Questions, dates, moodboard →/);
  const fenetre = lire('../src/components/annonces/fenetre-reglages-annonce.tsx');
  for (const c of ['<QuestionsManager', '<DatesManager', '<MoodboardPanel', '<ProfilsManager', '<Modale']) assert.ok(fenetre.includes(c), c);
  assert.match(candidatures, /texteDiffusionAnnonce\(annonceComplete, lienPublic\)/);
  assert.match(candidatures, /select\("\*, projets\(nom, confidentiel, nom_code\)"\)/, 'nom public du projet (confidentiel) dans le texte');
  const page = lire('../src/app/annonces/[id]/page.tsx');
  assert.match(page, /texteDiffusionAnnonce\(annonce, publicUrl\)/);
  const helper = lire('../src/lib/annonces/texte-diffusion.ts');
  assert.match(helper, /projetNomPublic\(annonce\.projets\)/);
  assert.match(helper, /Merci de suivre ce lien pour postuler/);
});
