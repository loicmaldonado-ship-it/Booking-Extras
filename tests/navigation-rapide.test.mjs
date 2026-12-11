import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// 11/12/2026, Loïc : « un truc plus pop up pour la navigation… que ça aille vite de passer d'une section à une
// autre », puis « pars sur 1 et 2 et on enlève les carrés » (lanceur + barre, sans les raccourcis du tableau de bord).
test('navigation : barre de sections toujours visible et lanceur en fenêtre', () => {
  const shell = lire('src/components/app-shell.tsx');
  assert.match(shell, /<BarreSections entrees=\{navItems\} courante=\{current\?\.href\} lien=\{lienSection\} \/>/);
  assert.match(shell, /\{lanceurOuvert && \(\s*<Lanceur/);
  // Plus de menu déroulant.
  assert.doesNotMatch(shell, /menuOpen/);
  // Touche M : jamais pendant une saisie, jamais par-dessus une fenêtre déjà ouverte, jamais hors des pages de l'équipe.
  assert.match(shell, /e\.key\.toLowerCase\(\) !== "m" \|\| e\.metaKey \|\| e\.ctrlKey \|\| e\.altKey \|\| frappeDansUnChamp\(e\)/);
  assert.match(shell, /if \(!lanceurOuvert && document\.querySelector\('\[role="dialog"\]'\)\) return;/);
  assert.match(shell, /if \(!document\.querySelector\("\[data-barre-equipe\]"\)\) return;/);
  // La mémoire « là où on en était » sert à la barre comme au lanceur.
  assert.match(shell, /router\.push\(lienSection\(href\)\)/);
});

test('lanceur et barre : section courante écrite, une touche par tuile, jamais la couleur seule', () => {
  const nav = lire('src/components/navigation-rapide.tsx');
  assert.match(nav, /aria-current=\{ici \? "page" : undefined\}/);
  assert.match(nav, /\{ici && <span className="text-xs font-medium">Tu es ici<\/span>\}/);
  assert.match(nav, /const TOUCHES = \["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "A"/);
  assert.match(nav, /role="dialog" aria-modal="true"/);
  assert.match(nav, /if \(e\.key === "Escape"\)/);
  // Une section hors du quotidien où l'on se trouve apparaît quand même dans la barre.
  assert.match(nav, /const ailleurs = courante && !quotidien\.some/);
  // Écran étroit : la barre défile sur une ligne, le bouton Menus du bandeau reste en haut.
  assert.match(nav, /overflow-x-auto border-b border-border bg-ink-raised px-3 py-2 sm:flex-wrap sm:overflow-visible/);
  // 11/12/2026, Loïc : « remets quand même en haut le bouton Tout », puis « écris Menus, pas Tout » — dans le
  // bandeau, à toutes les largeurs.
  const shell = lire('src/components/app-shell.tsx');
  assert.match(shell, /aria-label="Menus : toutes les sections"[\s\S]{0,400}Menus\s*<kbd/);
  assert.doesNotMatch(shell, /aria-label="Menus : toutes les sections"[\s\S]{0,300}sm:hidden/);
  assert.doesNotMatch(nav, /ouvrirTout/);
});

test('tableau de bord : plus de carrés de raccourcis, la barre les remplace', () => {
  const accueil = lire('src/app/page.tsx');
  assert.doesNotMatch(accueil, /GROUPES_SECTIONS|Recruter|Tourner/);
  assert.match(lire('src/app/aide/page.tsx'), /Barre de sections/);
});
