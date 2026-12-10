import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filtrerProjets, fondProjet, imageProjet, initialesProjet, momentProjet, rangerProjets } from '../src/lib/projets/rangement.ts';

const J = '2026-12-10';
const p = (nom, date_debut, date_fin, plus = {}) => ({ nom, date_debut, date_fin, archive: false, type: null, nom_code: null, realisateur: null, societe_production: null, diffuseur: null, lieu: null, ...plus });

test('moment du tournage, en toutes lettres', () => {
  assert.deepEqual(momentProjet(p('a', '2026-12-01', '2026-12-18'), J), { moment: 'tournage', libelle: 'En tournage · encore 9 jours' });
  assert.equal(momentProjet(p('a', '2026-12-01', '2026-12-10'), J).libelle, 'En tournage · dernier jour');
  assert.equal(momentProjet(p('a', '2026-12-01', null), J).libelle, 'En tournage');
  assert.deepEqual(momentProjet(p('a', '2026-12-11', '2026-12-11'), J), { moment: 'preparation', libelle: 'Tournage demain' });
  assert.equal(momentProjet(p('a', '2027-01-11', null), J).libelle, 'Tournage dans 32 jours');
  assert.deepEqual(momentProjet(p('a', null, null), J), { moment: 'preparation', libelle: 'Dates à préciser' });
  assert.deepEqual(momentProjet(p('a', '2026-09-01', '2026-10-20'), J), { moment: 'termine', libelle: 'Tournage terminé' });
  assert.equal(momentProjet(p('a', '2026-12-01', '2026-12-18', { archive: true }), J).moment, 'archive');
});

test('rangement : en tournage, en préparation (le plus proche d’abord, sans date à la fin), terminés, archivés', () => {
  const g = rangerProjets([
    p('Zèbre', null, null), p('Été', '2026-12-11', '2026-12-11'), p('Britannique', '2027-01-11', '2027-03-05'),
    p('Phares', '2026-12-02', '2026-12-22'), p('Test', '2026-12-01', '2026-12-18'),
    p('Vendanges', '2026-09-01', '2026-10-20'), p('Moissons', '2026-10-01', '2026-11-20'),
    p('Hiver', '2026-02-01', '2026-03-15', { archive: true }),
  ], J);
  assert.deepEqual(g.map((x) => x.moment), ['tournage', 'preparation', 'termine', 'archive']);
  assert.deepEqual(g[0].projets.map((x) => x.nom), ['Test', 'Phares']);
  assert.deepEqual(g[1].projets.map((x) => x.nom), ['Été', 'Britannique', 'Zèbre']);
  assert.deepEqual(g[2].projets.map((x) => x.nom), ['Moissons', 'Vendanges']);
  assert.equal(g[1].projets[0].libelleMoment, 'Tournage demain');
  assert.deepEqual(rangerProjets([], J), []);
});

test('recherche sans accents ni majuscules, sur nom, nom de code, réalisation, production, diffuseur, lieu ; filtre par type', () => {
  const liste = [
    p('Série Britannique', null, null, { type: 'Série', nom_code: 'BLUEBIRD', diffuseur: 'BBC', lieu: 'Paris' }),
    p('Parfum d’été', null, null, { type: 'Publicité', realisateur: 'Inès CARVALHO', societe_production: 'Studio Méridien' }),
  ];
  const noms = (f) => filtrerProjets(liste, f).map((x) => x.nom);
  assert.deepEqual(noms({ recherche: 'bbc', type: null }), ['Série Britannique']);
  assert.deepEqual(noms({ recherche: 'bluebird paris', type: null }), ['Série Britannique']);
  assert.deepEqual(noms({ recherche: 'ete ines', type: null }), ['Parfum d’été']);
  assert.deepEqual(noms({ recherche: 'meridien', type: 'Série' }), []);
  assert.equal(noms({ recherche: '  ', type: null }).length, 2);
});

test('image de la carte : image ajoutée, sinon logo de la production (entier), sinon photo des annonces ; sinon initiales sur fond', () => {
  assert.deepEqual(imageProjet({ image: 'i', logo: 'l', photoAnnonces: 'p' }), { url: 'i', cadrage: 'plein', source: 'image' });
  assert.deepEqual(imageProjet({ image: null, logo: 'l', photoAnnonces: 'p' }), { url: 'l', cadrage: 'logo', source: 'logo' });
  assert.deepEqual(imageProjet({ image: null, logo: null, photoAnnonces: 'p' }), { url: 'p', cadrage: 'plein', source: 'annonces' });
  assert.equal(imageProjet({ image: null, logo: null, photoAnnonces: null }), null);
  assert.equal(initialesProjet('Les Heureux Gagnants'), 'LHG');
  assert.equal(initialesProjet('Le Dernier Métro Bleu'), 'DMB');
  assert.equal(initialesProjet('Projet de test'), 'PT');
  assert.equal(initialesProjet('Été'), 'É');
  assert.equal(fondProjet('Les Heureux Gagnants', null), fondProjet('Les Heureux Gagnants', null));
  assert.equal(fondProjet('x', '#1e3a8a'), '#1e3a8a');
  assert.match(fondProjet('x', 'rouge'), /^#[0-9a-f]{6}$/);
});

test('page Projets : cartes, filtres immédiats (pas de bouton Filtrer), image ajoutée depuis la carte', () => {
  const page = readFileSync(new URL('../src/app/projets/page.tsx', import.meta.url), 'utf8');
  const grille = readFileSync(new URL('../src/components/projets/grille-projets.tsx', import.meta.url), 'utf8');
  assert.match(page, /<GrilleProjets projets=\{cartes\}/);
  assert.doesNotMatch(page, />\s*Filtrer\s*</);
  assert.match(grille, /aria-pressed=\{type === t\}/);
  assert.match(grille, /<ImageProjetModifiable/);
  const image = readFileSync(new URL('../src/components/projets/image-projet-modifiable.tsx', import.meta.url), 'utf8');
  assert.match(image, /updateProjetImage\(projetId, fd\)/);
  assert.match(image, /retirable && image\?\.source === "image"/);
  assert.match(grille, /setCurrentProjet\.bind\(null, p\.id, "\/casting"\)/);
  const actions = readFileSync(new URL('../src/lib/projets/image-actions.ts', import.meta.url), 'utf8');
  assert.match(actions, /checkProjetAccess\(projetId\)/);
  assert.match(actions, /validateImageUpload\(photo\)/);
  const migration = readFileSync(new URL('../supabase/migrations/20261210000003_projet_image.sql', import.meta.url), 'utf8');
  assert.match(migration, /add column if not exists image_storage_path text/);
});

test('choix du projet : une carte par projet (toute la carte est le bouton), rangées par moment, sans chiffres à charger', () => {
  const picker = readFileSync(new URL('../src/components/bookings/projet-picker.tsx', import.meta.url), 'utf8');
  assert.match(picker, /chargerCartesProjets\(supabase, data \?\? \[\], aujourdhui, \{ chiffres: false \}\)/);
  assert.match(picker, /rangerProjets\(cartes, aujourdhui\)/);
  assert.match(picker, /action=\{setCurrentProjet\.bind\(null, p\.id, redirectTo\)\}/);
  assert.match(picker, /aria-label=\{`Travailler sur \$\{p\.nom\}`\}/);
  assert.match(picker, /<VisuelProjet/);
  assert.match(picker, /grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4/);
});

test('fiche projet : pleine largeur, image modifiable en tête, chiffres cliquables, lignes vides résumées en « À compléter »', () => {
  const fiche = readFileSync(new URL('../src/app/projets/[id]/page.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(fiche, /max-w-3xl/);
  assert.match(fiche, /<ImageProjetModifiable[\s\S]*?retirable/);
  assert.match(fiche, /setCurrentProjet\.bind\(null, id, c\.cible\)/);
  assert.match(fiche, /À compléter : \{manquantes\.join\(", "\)\}/);
  assert.match(fiche, /requireProjetAccess\(id\)/);
  assert.match(fiche, /peutArchiver && \(projet\.archive \?/);
  const cartes = readFileSync(new URL('../src/lib/projets/cartes.ts', import.meta.url), 'utf8');
  assert.match(cartes, /options\.chiffres/);
});
