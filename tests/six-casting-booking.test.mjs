import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const charger = (f) => {
  const m = {};
  new Function('exports', ts.transpileModule(lire(f), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m);
  return m;
};
const j = charger('src/lib/bookings/journee-regles.ts');
const c = charger('src/lib/casting/casting-plus-regles.ts');

// 30/12/2026, six améliorations Casting / Bookings demandées par Loïc (« Fais les six sur le site local »).

test('convocations : la fenêtre dit ce qui manque, avec les noms', () => {
  const l = (nom, heure, email, statut = 'confirmé', dejaEnvoyee = false) => ({ nom, heure, email, statut, dejaEnvoyee });
  const v = j.verifierConvocations([
    l('Zoé B', null, 'z@x.fr'),
    l('Ana A', '08:00:00', 'a@x.fr'),
    l('Léo C', '08:00:00', null),
    l('Max D', '09:00:00', 'm@x.fr', 'annulé'),
    l('Déjà E', null, 'e@x.fr', 'confirmé', true), // déjà convoqué·e : ne repart pas, donc rien à vérifier
  ]);
  assert.deepEqual(v, { sansHeure: ['Zoé B'], sansEmail: ['Léo C'], neViennentPlus: ['Max D'] });
  assert.equal(j.rienAVerifier(v), false);
  assert.equal(j.rienAVerifier(j.verifierConvocations([l('Ana A', '08:00:00', 'a@x.fr')])), true);
  assert.equal(j.listeCourte(['A', 'B']), 'A, B');
  assert.equal(j.listeCourte(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']), 'A, B, C, D, E, F et 2 autres');
  const table = lire('src/components/bookings/bookings-table.tsx');
  assert.match(table, /⚠️ À vérifier avant d&apos;envoyer/);
  assert.match(table, /Tu peux fermer et corriger, ou envoyer quand même\./);
});

test('déjà booké·e ailleurs : seuls les projets visibles sont nommés, un booking annulé là-bas ne compte pas', () => {
  const lignes = [
    { figurantId: 'a', projetId: 'p1', projetNom: 'HG', statut: 'confirmé' },
    { figurantId: 'a', projetId: 'p2', projetNom: 'Autre équipe', statut: 'confirmé' },
    { figurantId: 'a', projetId: 'p1', projetNom: 'HG', statut: 'PER' },
    { figurantId: 'b', projetId: 'p1', projetNom: 'HG', statut: 'annulé' },
    { figurantId: 'c', projetId: 'p3', projetNom: 'Alpha', statut: 'envoyé' },
    { figurantId: 'c', projetId: 'p1', projetNom: 'HG', statut: 'envoyé' },
  ];
  const m = j.ailleursParFigurant(lignes, new Set(['p1', 'p3']));
  assert.deepEqual([...m], [['a', ['HG']], ['c', ['Alpha', 'HG']]]);
  assert.equal(j.phraseAilleurs(['Alpha', 'HG']), 'Aussi sur Alpha, HG ce jour-là');
  assert.equal(j.phraseAilleurs([]), '');
  const page = lire('src/app/bookings/documents/page.tsx');
  // Lu avec la deuxième vague (pas de requête à la suite), jamais le projet de la journée, filtré par les projets visibles.
  assert.match(page, /\.eq\("date", date\)\s*\.neq\("projet_id", projet_id\)\s*\.in\("figurant_id", lot\)/);
  assert.match(page, /new Set\(projetsVisibles \?\? \[\]\)/);
});

test('journée : femmes / hommes en tête, compteurs sur le trombi HMC et le trombi partagé', () => {
  assert.deepEqual(j.compterGenres(['Homme', 'Femme', 'Femme', null, 'Homme', 'Homme', 'Non-binaire']).map((g) => g.libelle), [
    '2 femmes', '3 hommes', '1 personne non binaire', '1 sans genre renseigné',
  ]);
  assert.deepEqual(j.compterGenres(['Femme']).map((g) => g.libelle), ['1 femme']);
  assert.match(lire('src/components/bookings/bookings-table.tsx'), /compterGenres\(activeRows\.map\(\(r\) => r\.figurants\?\.genre\)\)/);
  assert.match(lire('src/lib/documents/trombi.ts'), /items\.push\(\{ \.\.\.i, headerLabel, groupCount: sorted\.length \}\);/);
  assert.match(lire('src/app/partage/documents/[token]/trombis/page.tsx'), /\{` \(\$\{tailleGroupe\.get\(item\.groupe\) \?\? 0\}\)`\}/);
});

test('casting : indisponibilité pendant les dates du rôle', () => {
  assert.deepEqual(c.indisposDuRole(['2027-01-13', '2027-01-14', '2027-01-20'], '2027-01-14', null), ['2027-01-14']);
  assert.deepEqual(c.indisposDuRole(['2027-01-13', '2027-01-15', '2027-01-14', '2027-01-21'], '2027-01-14', '2027-01-20'), ['2027-01-14', '2027-01-15']);
  assert.deepEqual(c.indisposDuRole(['2027-01-14'], null, null), []); // rôle sans date : rien à dire
  assert.equal(c.phraseIndispo(['2027-01-14']), 'Indisponible le 14/01');
  assert.equal(c.phraseIndispo(['2027-01-14', '2027-01-15']), 'Indisponible le 14/01 et le 15/01');
  assert.equal(c.phraseIndispo(['2027-01-14', '2027-01-15', '2027-01-16', '2027-01-17']), 'Indisponible 4 jours du tournage (14/01, 15/01, 16/01…)');
  assert.equal(c.phraseIndispo([]), '');
  const page = lire('src/app/casting/page.tsx');
  assert.match(page, /\.from\("figurant_indisponibilites"\)\s*\.select\("figurant_id, date"\)/);
  assert.match(lire('src/components/casting/casting-entry-manage-card.tsx'), /\{indispo && <span className="[^"]*">⚠️ \{indispo\}<\/span>\}/);
});

test('liens de partage : la ligne de suivi dit qui a ouvert et quand', () => {
  assert.equal(c.phraseOuvertures([]), "Personne ne l'a encore ouvert");
  // 13 h 05 UTC = 14 h 05 à Paris en hiver ; la visite la plus récente d'abord.
  assert.equal(
    c.phraseOuvertures([
      { prenom: 'Léa', role: '', derniereVue: '2026-12-29T08:30:00Z' },
      { prenom: 'Paul', role: 'réal', derniereVue: '2026-12-30T13:05:00Z' },
    ]),
    'Ouvert par Paul (réal) le 30/12 à 14 h 05 · Léa le 29/12 à 9 h 30'
  );
  const quatre = ['a', 'b', 'c', 'd'].map((p, i) => ({ prenom: p, role: '', derniereVue: `2026-12-2${i}T10:00:00Z` }));
  assert.match(c.phraseOuvertures(quatre), / · et 1 autre$/);
  // Même suivi que la carte du lien (déjà en place) : la ligne nomme les personnes, sans lecture en plus.
  const carte = lire('src/components/partage/suivi-partage.tsx');
  assert.match(carte, /👁 \{phraseOuvertures\(suivi\.visites\.map\(/);
  assert.doesNotMatch(lire('src/app/casting/page.tsx'), /partage_visites|ouverturesLiens/);
});

test('casting : comparer de 2 à 4 profils cochés', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(c.peutComparer), [false, true, true, true, false]);
  const section = lire('src/components/casting/casting-role-section.tsx');
  assert.match(section, /\{peutComparer\(selected\.size\) && \(/);
  assert.match(section, /⚖️ Comparer \(\{selected\.size\}\)/);
  // Fenêtre de lecture : aucune action serveur dans le composant.
  const fenetre = lire('src/components/casting/comparer-profils.tsx');
  assert.doesNotMatch(fenetre, /actions"|use server|startTransition/);
  assert.match(lire('src/app/aide/page.tsx'), /⚖️ Comparer/);
});
