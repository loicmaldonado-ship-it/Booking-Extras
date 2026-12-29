import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const regles = {};
new Function('exports', ts.transpileModule(lire('src/lib/figurants/listes-regles.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(regles);

// 29/12/2026, Loïc : « Les 6 sont de bonnes idées » — 5. Listes perso : ranger une fiche dans une liste nommée,
// retrouvable dans Base Profils.
test('listes : nom nettoyé, même nom sans majuscules ni accents, rangées par nom', () => {
  assert.equal(regles.nomListe('  Bons   en\népoque '), 'Bons en époque');
  assert.equal(regles.nomListe('x'.repeat(90)).length, 60);
  assert.equal(regles.memeNomListe('Habitués', ' habitues '), true);
  assert.equal(regles.memeNomListe('Habitués', 'Habitués 2'), false);
  assert.deepEqual(regles.rangerListes([{ nom: 'Zèbres' }, { nom: 'à rappeler' }, { nom: 'Habitués' }]).map((l) => l.nom), ['à rappeler', 'Habitués', 'Zèbres']);
});

test('listes : tables fermées, par équipe, un profil une fois par liste', () => {
  const m = lire('supabase/migrations/20261229000003_listes_profils.sql');
  assert.match(m, /create unique index if not exists listes_profils_equipe_nom_key on public\.listes_profils \(equipe_id, lower\(nom\)\);/);
  assert.match(m, /primary key \(liste_id, figurant_id\)/);
  assert.match(m, /figurant_id uuid not null references public\.figurants\(id\) on delete cascade/);
  assert.match(m, /alter table public\.listes_profils enable row level security;/);
  assert.match(m, /alter table public\.liste_profils_membres enable row level security;/);
  assert.match(m, /grant all on public\.listes_profils to service_role;/);
  assert.match(m, /grant all on public\.liste_profils_membres to service_role;/);
  assert.doesNotMatch(m, /create policy|to (anon|authenticated)/);
});

test('listes : chaque action vérifie le compte, l\'équipe de la liste et la visibilité des profils', () => {
  const a = lire('src/lib/figurants/listes-actions.ts');
  // Une liste désignée doit être à l'une des équipes du compte.
  assert.match(a, /if \(!liste \|\| !equipes\.lecture\.includes\(liste\.equipe_id\)\) return \{ error: "Liste introuvable\." \} as const;/);
  for (const action of ['ajouterAUneListe', 'retirerDeLaListe', 'renommerListe', 'supprimerListe']) {
    const corps = a.slice(a.indexOf(`export async function ${action}`));
    assert.match(corps.slice(0, 900), /const ctx = await contexte\(/, action);
  }
  // On ne range que des profils que le compte a le droit de voir.
  assert.match(a, /const visibles = await checkVisibleFigurants\(ids\);\s*if \(visibles\) return \{ error: visibles \};/);
  // Nom déjà pris dans l'équipe : on range dans la liste existante, pas de jumelle.
  assert.match(a, /liste = \(existantes \?\? \[\]\)\.find\(\(l\) => memeNomListe\(l\.nom, nom\)\) \?\? null;/);
  assert.match(a, /\.insert\(\{ equipe_id: equipes\.ecriture, nom, cree_par: profile\.id \}\)/);
  // Même découpage d'équipe que les modèles de messages.
  assert.match(lire('src/lib/figurants/listes.ts'), /const \{ lecture, ecriture \} = await equipesModeles\(profile\);/);
});

test('listes : filtre de la Base Profils par jointure, liste d\'une autre équipe = rien, écrans branchés', () => {
  const q = lire('src/lib/figurants/query.ts');
  assert.match(q, /\$\{dansListe \? ", liste_profils_membres!inner\(liste_id\)" : ""\}/);
  assert.match(q, /if \(dansListe\) query = query\.eq\("liste_profils_membres\.liste_id", dansListe\);/);
  assert.match(lire('src/lib/figurants/contexte-liste.ts'), /filters\.dans_liste/);
  // Précédent / Suivant depuis une fiche : la liste de l'adresse doit être à l'équipe, sinon pas de voisins.
  assert.match(lire('src/lib/figurants/voisins.ts'), /if \(ctx\.filters\.dans_liste && !\(await listeALEquipe\(profile, ctx\.filters\.dans_liste\)\)\) return null;/);
  const page = lire('src/app/figurants/page.tsx');
  assert.match(page, /\] = await Promise\.all\(\[[\s\S]{0,2500}\n    listesEquipe\(profile\),\n/);
  assert.match(page, /const listeRefusee = Boolean\(filters\.dans_liste\) && !listeOuverte;\s*const figurants = listeRefusee \? \[\] : figurantsLus;\s*const totalCount = listeRefusee \? 0 : totalLu;/);
  assert.match(page, /<RangeeListes key=\{.{1,90}\} listes=\{listesProfils\} ouverteId=\{listeOuverte\?\.id \?\? null\} vue=\{vueParam\} \/>/);
  const grille = lire('src/components/figurants/figurants-trombi-grid.tsx');
  assert.match(grille, /⭐ Ranger dans une liste \(\{selected\.size\}\)/);
  // Retirer de la liste ouverte : confirmation du site, marquée comme réversible.
  assert.match(grille, /const ok = await confirmer\(\{\s*titre: `Retirer \$\{ids\.length\} profil[\s\S]{0,400}reversible: true,/);
  const c = lire('src/components/figurants/listes-profils.tsx');
  // Liste ouverte et listes du profil : dites par « ✓ », pas seulement par la couleur.
  assert.match(c, /\{active \? "✓ " : ""\}/);
  assert.match(c, /\{dedansIci \? "" : "＋ "\}/);
  assert.match(lire('src/app/globals.css'), /button\[aria-pressed="true"\]:not\(.{0,90}\)::before \{ content: "✓ ";/);
  assert.match(c, /aria-pressed=\{dedansIci\}/);
  // Renommer : dans le champ, à la sortie ou sur Entrée (pas de bouton ✏️).
  assert.match(c, /onBlur=\{renommer\}/);
  assert.doesNotMatch(c, /✏️|router\.refresh|confirm\(/);
  assert.match(c, /titre: `Supprimer la liste « \$\{ouverte\.nom\} » \?`/);
  assert.match(lire('src/app/figurants/[id]/page.tsx'), /<ListesDuProfil figurantId=\{id\} listes=\{listesFiche\.listes\} dedans=\{listesFiche\.dedans\} \/>/);
  assert.match(lire('src/app/aide/page.tsx'), /⭐ Ranger dans une liste/);
});

test('listes : une liste ouverte seule n\'est pas une recherche à garder', () => {
  const recherches = {};
  new Function('exports', ts.transpileModule(lire('src/lib/figurants/recherches-regles.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(recherches);
  const liste = 'dans_liste=11111111-2222-4333-8444-555555555555';
  assert.equal(recherches.requeteAGarder(`?${liste}`), null);
  // Avec des critères, la liste est gardée avec eux : la recherche se relance dans la même liste.
  assert.equal(recherches.requeteAGarder(`?${liste}&genre=Homme`), `${liste}&genre=Homme`);
});
