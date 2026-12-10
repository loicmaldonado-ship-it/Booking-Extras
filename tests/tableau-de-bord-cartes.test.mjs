// Tableau de bord (10/12/2026) : projets en cours avec les mêmes cartes que la page Projets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projetsEnCours } from '../src/lib/projets/rangement.ts';
import { tuileDate, dansCombien } from '../src/lib/accueil/tableau.ts';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const p = (nom, date_debut, date_fin, archive = false) => ({ nom, date_debut, date_fin, archive });

test('projets en cours : en tournage d’abord, puis en préparation par date ; terminés et archivés écartés', () => {
  const projets = [
    p('Plus tard', '2027-01-10', '2027-01-20'),
    p('Bientôt', '2026-12-12', '2026-12-14'),
    p('Fini', '2026-11-01', '2026-11-05'),
    p('Ça tourne', '2026-12-01', '2026-12-18'),
    p('Rangé', '2026-12-01', '2026-12-18', true),
    p('Sans date', null, null),
  ];
  const { visibles, caches } = projetsEnCours(projets, '2026-12-10', 3);
  assert.deepEqual(visibles.map((x) => x.nom), ['Ça tourne', 'Bientôt', 'Plus tard']);
  assert.deepEqual(visibles.map((x) => x.moment), ['tournage', 'preparation', 'preparation']);
  assert.match(visibles[0].libelleMoment, /^En tournage/);
  assert.equal(caches, 1);
  assert.deepEqual(projetsEnCours([p('Fini', '2026-11-01', '2026-11-05')], '2026-12-10', 3), { visibles: [], caches: 0 });
});

test('tournages : date en trois morceaux et échéance en toutes lettres', () => {
  assert.deepEqual(tuileDate('2026-12-10'), { jourSemaine: 'jeu.', jour: '10', mois: 'déc.' });
  assert.deepEqual(tuileDate('2027-01-03T00:00:00Z'), { jourSemaine: 'dim.', jour: '3', mois: 'janv.' });
  assert.equal(dansCombien('2026-12-10', '2026-12-10'), 'aujourd’hui');
  assert.equal(dansCombien('2026-12-11', '2026-12-10'), 'demain');
  assert.equal(dansCombien('2026-12-15', '2026-12-10'), 'dans 5 jours');
});

test('tableau de bord : la carte de la page Projets, les droits d’accès gardés, rien par la seule couleur', () => {
  const page = lire('src/app/page.tsx');
  assert.match(page, /import \{ CarteProjet \} from "@\/components\/projets\/grille-projets"/);
  // En plus petit que sur la page Projets (demande de Loïc, 10/12) : quatre par rangée.
  assert.match(page, /<CarteProjet key=\{p\.id\} projet=\{p\}[^>]* compacte \/>/);
  assert.match(page, /const NB_PROJETS = 4;/);
  // Toujours limité aux projets accessibles, pour les projets comme pour les annonces et les journées.
  assert.equal((page.match(/idsOrNone\(accessibleIds\)/g) ?? []).length, 3);
  assert.match(page, /\.eq\("archive", false\)/);
  // Non lu : pastille « Nouveau » écrite, pas un simple point de couleur.
  assert.match(page, />Nouveau<\/span>/);
  assert.doesNotMatch(page, /aria-label="Non lu"/);
  assert.match(page, /à trier/);
  assert.match(page, /à convoquer/);
  assert.match(lire('src/components/projets/grille-projets.tsx'), /export function CarteProjet\(/);
});
