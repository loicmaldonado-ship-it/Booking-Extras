// Page Candidatures (10/12/2026) : en-tête en carte avec l'image du projet, cartes des profils sur fond blanc.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('candidatures : en-tête avec l’image du projet, l’état écrit et les candidatures à trier', () => {
  const page = lire('src/app/candidatures/page.tsx');
  assert.match(page, /<header className="carte-cascade grid overflow-hidden rounded-2xl border-2 border-border-strong/);
  assert.match(page, /<VisuelProjet nom=\{nomProjetAnnonce\}/);
  // Projet confidentiel : c'est le nom de code qui s'affiche (et qui donne les initiales), comme avant.
  assert.match(page, /const nomProjetAnnonce = annonce \? projetNomPublic\(annonce\.projets\) \|\| "Sans projet" : "";/);
  assert.match(page, /\{annonce\.statut === "ouverte" \? "Ouverte" : "Fermée"\}/);
  // Même base que le total affiché : hors profils envoyés en booking ou en réserve.
  assert.match(page, /const aTrierEnTout = candidaturesRaw\.filter\(\(c\) => c\.onglet_id === null\)\.length;/);
  assert.match(page, /📥 \{aTrierEnTout\} à trier/);
  // Les accès directs restent dans l'en-tête, Casting seulement pour qui y a droit.
  assert.match(page, /\{hasSectionAccess\(profile, "\/casting"\) && \(\s+<form action=\{setCurrentProjet\.bind\(null, annonce\.projet_id, "\/casting"\)\}>/);
});

test('candidatures : cartes des profils sur fond blanc, sélection toujours marquée par la case cochée', () => {
  const table = lire('src/components/candidatures/candidatures-table.tsx');
  assert.match(table, /coche \? "border-coral bg-coral\/10" : "border-border-strong bg-ink"/);
  assert.match(table, /<CaseSelection\s+coche=\{coche\}/);
});

test('candidatures : filtres, barre de sélection et détail d’annonce en cartes blanches ; « Pas de photo » écrit', () => {
  const table = lire('src/components/candidatures/candidatures-table.tsx');
  assert.match(table, /rounded-2xl border-2 border-border-strong bg-ink px-3 py-2\.5 shadow-sm">\s+\{selectableIds\.length > 0/);
  assert.match(table, /Pas de photo/);
  // La carte se retourne toujours (message au dos) : Loïc y tient.
  assert.match(table, /group-hover:\[transform:rotateY\(180deg\)\]/);
  assert.match(lire('src/components/candidatures/filtres-candidatures.tsx'), /rounded-2xl border-2 border-border-strong bg-ink p-2\.5 shadow-sm/);
  assert.match(lire('src/app/candidatures/page.tsx'), /<details className="group rounded-2xl border-2 border-border-strong bg-ink shadow-sm">/);
});

test('cartes par page : un nombre qui remplit la dernière rangée, de 2 à 6 colonnes', () => {
  const page = readFileSync(new URL('../src/app/candidatures/page.tsx', import.meta.url), 'utf8');
  const parPage = Number(page.match(/const CANDIDATURES_PAR_PAGE = (\d+);/)[1]);
  for (const colonnes of [2, 3, 4, 5, 6]) assert.equal(parPage % colonnes, 0, `${colonnes} colonnes`);
});
