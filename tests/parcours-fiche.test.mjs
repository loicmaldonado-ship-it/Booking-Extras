import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
// Les règles du Parcours, exécutées telles quelles (fichier sans accès à la base).
const regles = {};
new Function('exports', ts.transpileModule(lire('src/lib/figurants/parcours-regles.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(regles);

const booking = (x) => ({ id: 'b', projet_id: 'p1', fonction: 'Client de bar', statut: 'confirmé', created_at: '2026-12-01T10:00:00Z', updated_at: null, convocation_envoyee_le: null, reponse_recue_le: null, reponse_booking_le: null, ...x });
const base = { aujourdhui: '2026-12-28', projets: { p1: 'HG', p2: 'Autre film' }, bookings: [], candidatures: [], castings: [], presentiels: [], essayages: [], messages: [] };

test('parcours : en bref — journées tournées, dernière, à venir, castings, annulations', () => {
  const p = regles.construireParcours({
    ...base,
    bookings: [
      booking({ id: 'b1', date: '2026-12-10' }),
      booking({ id: 'b2', date: '2026-12-19' }),
      booking({ id: 'b3', date: '2027-01-05', projet_id: 'p2', fonction: 'Passant' }),
      booking({ id: 'b4', date: '2026-12-12', statut: 'annulé', updated_at: '2026-12-11T09:00:00Z' }),
      booking({ id: 'b5', date: '2026-12-13', statut: 'indisponible', updated_at: '2026-12-11T09:30:00Z' }),
    ],
    castings: [{ projet_id: 'p2', role: 'Le voisin', statut: 'valide', statutLabel: 'Validé', created_at: '2026-12-02T10:00:00Z', submitted_at: null, ajoutePar: 'Loïc MALDONADO' }],
  });
  assert.deepEqual(p.enBref, [
    '2 projets',
    '2 journées tournées',
    'Dernière : 19/12/2026 · HG (Client de bar)',
    '1 à venir · prochaine le 05/01/2027 · Autre film',
    '1 casting, dont 1 validé',
    '2 annulations ou indisponibilités',
  ]);
  const hg = p.projets.find((x) => x.id === 'p1');
  assert.deepEqual(hg.resume, ['4 journées (2 tournées, 1 annulée, 1 indisponible) · Client de bar']);
  assert.ok(hg.evenements.some((e) => e.texte === 'A tourné le 19/12/2026 — Client de bar'));
  assert.ok(hg.evenements.some((e) => e.texte === 'Annulé·e pour le 12/12/2026 — Client de bar' && e.quand === '2026-12-11T09:00:00Z'));
});

test('parcours : le nom de l\'équipe seulement quand la base le sait, jamais deviné', () => {
  const p = regles.construireParcours({
    ...base,
    bookings: [booking({ id: 'b1', date: '2026-12-10', convocation_envoyee_le: '2026-12-09T18:00:00Z', reponse_recue_le: '2026-12-09T19:00:00Z' })],
    castings: [{ projet_id: 'p1', role: 'Le voisin', statut: 'envoyé', statutLabel: 'À traiter', created_at: '2026-12-02T10:00:00Z', submitted_at: '2026-12-04T10:00:00Z', ajoutePar: 'Loïc MALDONADO' }],
    messages: [
      { projet_id: null, booking_id: 'b1', created_at: '2026-12-09T18:00:01Z', sender: 'staff', categorie: 'convocation', auteur: 'Éléa GRAVES' },
      { projet_id: 'p1', booking_id: null, created_at: '2026-12-09T19:00:00Z', sender: 'figurant', categorie: 'convocation', auteur: null },
      // Un message d'un projet que la personne connectée ne voit pas : hors du parcours.
      { projet_id: 'secret', booking_id: null, created_at: '2026-12-01T00:00:00Z', sender: 'staff', categorie: 'libre', auteur: 'Quelqu\'un' },
    ],
  });
  const ev = p.projets[0].evenements;
  assert.equal(p.projets.length, 1);
  assert.equal(ev.find((e) => e.texte === 'Ajouté·e au casting — Le voisin').par, 'Loïc MALDONADO');
  // La convocation n'est écrite qu'une fois : par son message, qui porte le nom.
  const convocations = ev.filter((e) => /^Convocation envoyée/.test(e.texte));
  assert.equal(convocations.length, 1);
  assert.equal(convocations[0].par, 'Éléa GRAVES');
  // Qui a booké n'est écrit nulle part : pas de nom.
  assert.equal(ev.find((e) => e.texte.startsWith('Booké·e pour')).par, null);
  assert.ok(ev.some((e) => e.texte === 'Selftape reçue — Le voisin'));
  assert.ok(!ev.some((e) => e.par === 'Quelqu\'un'));
  // Le plus récent en haut.
  assert.deepEqual([...ev].map((e) => e.quand), [...ev].map((e) => e.quand).sort().reverse());
});

test('parcours : journée passée jamais confirmée — ni « tournée » ni « à venir », dit tel quel', () => {
  const p = regles.construireParcours({ ...base, bookings: [booking({ id: 'b1', date: '2026-12-19', statut: 'envoyé' })] });
  assert.deepEqual(p.projets[0].resume, ['1 journée (1 passée sans confirmation) · Client de bar']);
  assert.ok(!p.enBref.some((l) => /tournée/.test(l)));
  assert.ok(!p.projets[0].evenements.some((e) => e.texte.startsWith('A tourné')));
});

test('parcours : posé sur la fiche, seulement dans les projets accessibles, sans requête en file', () => {
  const page = lire('src/app/figurants/[id]/page.tsx');
  assert.match(page, /parcoursDuProfil\(\s*id,\s*accessibleIds,/);
  assert.match(page, /<ParcoursProfil parcours=\{parcours\}/);
  const lib = lire('src/lib/figurants/parcours.ts');
  assert.match(lib, /const mesProjets = accessibleIds === null \? null : idsOrNone\(accessibleIds\);/);
  for (const q of ['qBookings', 'qCastings', 'qPresentiels', 'qEssayages']) assert.match(lib, new RegExp(`${q} = ${q}\\.in\\("projet_id", mesProjets\\)`));
  assert.match(lib, /qCandidatures = qCandidatures\.in\("annonces\.projet_id", mesProjets\)/);
  assert.match(lib, /await Promise\.all\(\[\s*qBookings/);
  // Projet confidentiel : son nom de code.
  assert.match(lib, /p\?\.nom_code \|\| p\?\.nom/);
  // Volets natifs, texte + pictogramme sur chaque ligne.
  const bloc = lire('src/components/figurants/parcours-profil.tsx');
  assert.match(bloc, /<details className="group/);
  assert.doesNotMatch(bloc, /"use client"/);
});
