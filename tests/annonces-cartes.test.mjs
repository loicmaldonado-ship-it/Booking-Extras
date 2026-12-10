// Liste des annonces en cartes (10/12/2026) : filtres immédiats, rangées par projet avec l'image du projet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filtrerAnnonces, compterEtats, etatDepuisParam } from '../src/lib/annonces/liste.ts';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const a = (titre, plus = {}) => ({
  id: titre, titre, projetId: 'p1', projetNom: 'Série B', ouverte: true, enLigne: true, date: null, lieu: null, total: 0, aTrier: 0, href: '#', ...plus,
});

const annonces = [
  a('Passants rue', { date: '2026-12-01', lieu: 'Paris', total: 4, aTrier: 2 }),
  a('Mariage, 40 invités', { date: '2026-12-03', total: 3 }),
  a('Vieille annonce', { ouverte: false, date: '2026-12-20' }),
  a('Pas encore publiée', { enLigne: false }),
  a('Élèves du lycée', { projetId: 'p2', projetNom: 'Film A', date: '2026-11-15', lieu: 'Évry' }),
];

test('annonces : nombres par état (une annonce fermée n’est jamais « masquée »)', () => {
  assert.deepEqual(compterEtats(annonces), { toutes: 5, ouvertes: 4, a_trier: 1, masquees: 1, fermees: 1 });
  assert.equal(compterEtats([a('x', { ouverte: false, enLigne: false })]).masquees, 0);
});

test('annonces : ouvertes d’abord, puis date la plus récente ; recherche sans accents sur titre, lieu et projet', () => {
  const tout = filtrerAnnonces(annonces, { recherche: '', etat: 'toutes', projetId: null });
  assert.deepEqual(tout.map((x) => x.titre), ['Mariage, 40 invités', 'Passants rue', 'Élèves du lycée', 'Pas encore publiée', 'Vieille annonce']);
  const f = (recherche, etat = 'toutes', projetId = null) => filtrerAnnonces(annonces, { recherche, etat, projetId }).map((x) => x.titre);
  assert.deepEqual(f('eleves'), ['Élèves du lycée']);
  assert.deepEqual(f('EVRY'), ['Élèves du lycée']);
  assert.deepEqual(f('film a'), ['Élèves du lycée']);
  assert.deepEqual(f('', 'a_trier'), ['Passants rue']);
  assert.deepEqual(f('', 'masquees'), ['Pas encore publiée']);
  assert.deepEqual(f('', 'fermees'), ['Vieille annonce']);
  assert.deepEqual(f('', 'ouvertes', 'p2'), ['Élèves du lycée']);
  assert.deepEqual(f('introuvable'), []);
});

test('annonces : les anciens liens (?statut=ouverte) gardent leur sens', () => {
  assert.equal(etatDepuisParam('ouverte'), 'ouvertes');
  assert.equal(etatDepuisParam('fermée'), 'fermees');
  assert.equal(etatDepuisParam('a_trier'), 'a_trier');
  assert.equal(etatDepuisParam(undefined), 'toutes');
  assert.equal(etatDepuisParam('n-importe-quoi'), 'toutes');
});

test('annonces : cartes par projet, filtres en boutons immédiats, droits gardés', () => {
  const page = lire('src/app/annonces/page.tsx');
  assert.match(page, /if \(accessibleIds !== null\) query = query\.in\("projet_id", idsOrNone\(accessibleIds\)\)/);
  assert.match(page, /<GrilleAnnonces/);
  assert.doesNotMatch(page, /<table|<Select|Filtrer/);
  // Le projet demandé dans l'adresse n'est retenu que s'il fait partie des annonces accessibles.
  assert.match(page, /cartes\.some\(\(a\) => a\.projetId === params\.projet_id\)/);
  const grille = lire('src/components/annonces/grille-annonces.tsx');
  assert.match(grille, /aria-pressed=\{etat === e\.cle\}/);
  assert.match(grille, /<VignetteProjet nom=\{g\.nom\}/);
  assert.match(grille, /\{a\.ouverte \? "Ouverte" : "Fermée"\}/);
  // Sans accès aux candidatures : ni compteurs ni filtre « À trier ».
  assert.match(grille, /\.filter\(\(e\) => accesCandidatures \|\| e\.cle !== "a_trier"\)/);
  assert.match(grille, /\{accesCandidatures && \(\s+<div className="mt-auto/);
});
