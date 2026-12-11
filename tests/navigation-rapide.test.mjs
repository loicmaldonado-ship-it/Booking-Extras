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
  // 11/12/2026, Loïc : « garde les onglets classeur ». L'onglet ouvert est plus haut et se fond dans la page (pas
  // seulement une couleur) ; la barre défile sur une ligne et amène l'onglet ouvert à l'écran.
  assert.match(nav, /rounded-t-xl border-2 border-b-0/);
  assert.match(nav, /ici \? "-mb-0\.5 border-text bg-ink py-2\.5 text-text" : "border-border-strong bg-ink-raised-2 py-1\.5 text-text hover:bg-ink"/);
  assert.match(nav, /className="print:hidden flex items-end overflow-x-auto bg-ink-raised pt-2"/);
  assert.match(nav, /scrollIntoView\(\{ block: "nearest", inline: "center" \}\)/);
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

// 11/12/2026, Loïc : « enlève la barre recherche en haut ». Le raccourci clavier reste.
test('bandeau : plus de bouton Rechercher, la recherche rapide reste au clavier', () => {
  const palette = lire('src/components/command-palette.tsx');
  assert.doesNotMatch(palette, /aria-label="Rechercher"/);
  assert.doesNotMatch(palette, /onClick=\{openPalette\}/);
  assert.match(palette, /\(e\.metaKey \|\| e\.ctrlKey\) && e\.key\.toLowerCase\(\) === "k"/);
  assert.match(lire('src/components/app-shell.tsx'), /<CommandPalette \/>/);
});
