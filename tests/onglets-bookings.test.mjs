// Bookings en onglets (demande de Loïc, 05/12/2026) : bandeau du projet + onglets Journées / Essayages / Réserve /
// Liens de validation, sans contourner les accès par section des assistant·es.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('les quatre onglets, « Essayages » reste sa propre page', () => {
  const src = lire('src/components/bookings/onglets-bookings.tsx');
  assert.match(src, /\["journees", "essayages", "reserve", "validation"\]/);
  assert.match(src, /essayages: \{ libelle: "👗 Essayages", href: "\/essayages" \}/);
  // Intercalaires sur un trait : onglet ouvert en couleur pleine.
  assert.match(src, /rounded-t-xl border-2 border-b-0/);
  assert.match(src, /border-coral bg-coral py-3 text-ink/);
});

test('un onglet de section non autorisée ne s\'affiche pas', () => {
  const src = lire('src/components/bookings/entete-projet.tsx');
  assert.match(src, /hasSectionAccess\(profile, "\/bookings"\)/);
  assert.match(src, /hasSectionAccess\(profile, "\/essayages"\)/);
  assert.match(src, /o === "essayages" \? voitEssayages : voitBookings/);
});

test('Bookings et Essayages partagent le même bandeau', () => {
  assert.match(lire('src/app/bookings/page.tsx'), /<EnteteProjet projetId=\{currentProjetId\} projet=\{projet\} actif=\{onglet\} \/>/);
  assert.match(lire('src/app/essayages/page.tsx'), /<EnteteProjet projetId=\{currentProjetId\} projet=\{projet\} actif="essayages" \/>/);
  // La journée de tournage aussi, depuis que Bookings tient en une seule page (12/12/2026).
  assert.match(lire('src/app/bookings/documents/page.tsx'), /<EnteteProjet[\s\S]*?actif="journees"/);
});

test('Annonces et Candidatures : rangées par projet (A→Z), « Sans projet » à la fin, ordre gardé dans un projet', async () => {
  const ts = (await import('typescript')).default;
  const mod = {};
  new Function('exports', ts.transpileModule(lire('src/lib/projets/grouper.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(mod);
  const annonces = [
    { id: 1, p: 'b', nom: 'Terrae Motus' },
    { id: 2, p: null, nom: null },
    { id: 3, p: 'a', nom: 'Écran noir' },
    { id: 4, p: 'b', nom: 'Terrae Motus' },
    { id: 5, p: 'c', nom: 'animaux' },
  ];
  const g = mod.grouperParProjet(annonces, (a) => ({ id: a.p, nom: a.nom }));
  assert.deepEqual(g.map((x) => x.nom), ['animaux', 'Écran noir', 'Terrae Motus', 'Sans projet']);
  assert.deepEqual(g[2].elements.map((a) => a.id), [1, 4]);
  // La liste des annonces range ses cartes par projet dans son composant (10/12/2026), les candidatures dans la page.
  for (const f of ['src/components/annonces/grille-annonces.tsx', 'src/app/candidatures/page.tsx']) assert.match(lire(f), /grouperParProjet\((filtrerAnnonces\(|listees)/, f);
});
