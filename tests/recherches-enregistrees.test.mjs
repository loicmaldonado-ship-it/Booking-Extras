import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const regles = {};
new Function('exports', ts.transpileModule(lire('src/lib/figurants/recherches-regles.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(regles);

// 29/12/2026, Loïc : « Les 6 sont de bonnes idées » — 6. Recherches enregistrées dans la Base Profils.
test('recherches : seuls les critères sont gardés (ni la vue, ni la page), rien sans critère', () => {
  assert.equal(regles.requeteAGarder('/figurants?genre=Homme&age_min=40&age_max=60&ville=Paris&vue=liste&page=3'), 'genre=Homme&age_min=40&age_max=60&ville=Paris');
  assert.equal(regles.requeteAGarder('genre=Femme&profil=comediens&lancee=1'), 'genre=Femme&profil=comediens&lancee=1');
  // Le type de profil seul n'est pas une recherche à garder.
  assert.equal(regles.requeteAGarder('profil=comediens&lancee=1&vue=carte'), null);
  assert.equal(regles.requeteAGarder(''), null);
  // Clés inattendues et valeurs démesurées écartées.
  assert.equal(regles.requeteAGarder('genre=Homme&Mauvaise%20Cle=1&q=' + 'x'.repeat(201)), 'genre=Homme');
  assert.equal(regles.requeteAGarder('q=' + encodeURIComponent('é'.repeat(200)) + '&ville=' + encodeURIComponent('à'.repeat(200))), null);
});

test('recherches : même recherche quel que soit l\'ordre des critères ; nom nettoyé', () => {
  assert.equal(regles.memeRecherche('genre=Homme&ville=Paris', 'ville=Paris&genre=Homme&vue=liste&page=2'), true);
  assert.equal(regles.memeRecherche('genre=Homme&ville=Paris', 'genre=Homme&ville=Lyon'), false);
  assert.equal(regles.memeRecherche('', ''), false);
  assert.equal(regles.nomRecherche('  Hommes   40-60\n Paris '), 'Hommes 40-60 Paris');
  assert.equal(regles.nomRecherche('x'.repeat(80)).length, 60);
});

test('recherches : à soi seulement, vérifiées côté serveur, supprimées après confirmation', () => {
  const m = lire('supabase/migrations/20261229000002_recherches_enregistrees.sql');
  assert.match(m, /profile_id uuid not null references public\.profiles\(id\) on delete cascade/);
  assert.match(m, /alter table public\.recherches_enregistrees enable row level security;/);
  assert.doesNotMatch(m, /create policy/);
  // Droits donnés au seul rôle serveur (sans eux, la table est illisible même pour les actions).
  assert.match(m, /grant all on public\.recherches_enregistrees to service_role;/);
  assert.doesNotMatch(m, /to (anon|authenticated)/);
  const a = lire('src/lib/figurants/recherches-actions.ts');
  // Toujours pour le compte connecté ; la suppression ne touche que ses propres lignes.
  assert.match(a, /\.insert\(\{ profile_id: profile\.id, nom: propre, requete \}\)/);
  assert.match(a, /\.delete\(\)\.eq\("id", id\)\.eq\("profile_id", profile\.id\)/);
  assert.match(a, /const requete = requeteAGarder\(/);
  assert.match(a, /if \(\(existantes \?\? \[\]\)\.length >= RECHERCHES_MAX\)/);
  const c = lire('src/components/figurants/recherches-enregistrees.tsx');
  assert.match(c, /const \{ confirmer, fenetre \} = useConfirmation\(\);/);
  assert.match(c, /if \(!\(await confirmer\(\{ titre: `Supprimer la recherche « \$\{r\.nom\} » \?`/);
  // Celle qui est à l'écran : marquée « ✓ », pas seulement en couleur.
  assert.match(c, /\{active \? "✓ " : ""\}/);
  assert.doesNotMatch(c, /router\.refresh|confirm\(/);
  // La page la charge avec le reste (pas une lecture de plus à la suite) et ne garde que les critères.
  const page = lire('src/app/figurants/page.tsx');
  assert.match(page, /\] = await Promise\.all\(\[[\s\S]{0,2500}\n    recherchesDe\(profile\?\.id\),\n/);
  assert.match(page, /<RecherchesEnregistrees recherches=\{recherchesGardees\} requeteCourante=\{peutChercher && !error \? requeteAGarder\(query\) : null\} vue=\{vueParam\} \/>/);
  assert.match(lire('src/app/aide/page.tsx'), /⭐ Garder cette recherche/);
});
