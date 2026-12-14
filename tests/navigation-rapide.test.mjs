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

// 13/12/2026 : sur chaque page, React signalait un écart entre la page du serveur et celle du navigateur — le serveur
// écrivait href="/bookings", le navigateur la dernière page vue de la section (gardée dans son stockage). La mémoire
// n'est plus lue qu'après la prise en main de la page : même href des deux côtés au premier rendu, dernière page vue
// juste après.
test('barre de sections : même lien au premier rendu que sur le serveur, la dernière page vue ensuite', () => {
  const memoire = lire('src/components/memoire-sections.tsx');
  // Instantané serveur (et premier rendu du navigateur) : faux ; ensuite : vrai.
  assert.match(memoire, /export function useMemoireSectionsLisible\(\): boolean \{\s*return useSyncExternalStore\(pasAbonnement, \(\) => true, \(\) => false\);/);
  const shell = lire('src/components/app-shell.tsx');
  assert.match(shell, /const memoireLisible = useMemoireSectionsLisible\(\);/);
  // Le crochet est appelé avant toute sortie anticipée du composant (règle des crochets de React).
  assert.ok(shell.indexOf('useMemoireSectionsLisible()') < shell.indexOf('if (isPublic) {'));
  // Tant que la mémoire n'est pas lisible, le lien est l'adresse habituelle de la section.
  assert.match(shell, /if \(!memoireLisible \|\| !profile \|\| href === "\/" \|\| sectionDe\(pathname \?\? "", hrefsMenu\) === href\) return href;\s*return derniereUrl\(profile\.id, href\) \?\? href;/);
  // La mémoire du navigateur n'est lue nulle part ailleurs pendant un rendu.
  const lecteurs = ['src/components/app-shell.tsx', 'src/components/navigation-rapide.tsx', 'src/components/ui/lien.tsx']
    .filter((f) => /derniereUrl\(/.test(lire(f)));
  assert.deepEqual(lecteurs, ['src/components/app-shell.tsx']);
  assert.equal((shell.match(/derniereUrl\(/g) ?? []).length, 1);
});

// Casting : la carte d'un rôle est préparée par le serveur et affichée par la liste. Sans clé, React signale
// « Each child in a list should have a unique "key" prop » (CastingRolesListe, enfant venu de CastingPage).
test('casting : la carte de chaque rôle porte sa clé', () => {
  const page = lire('src/app/casting/page.tsx');
  assert.match(page, /carte: \(\s*<CastingRoleSection\s+key=\{role\.id\}/);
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
  // 13/12/2026, Loïc : les onglets en bande de couleur sur toute la largeur (« pas du noir »). La section ouverte est
  // un bloc clair ET soulignée d'un trait (pas seulement une couleur) ; la barre défile sur une ligne et amène la
  // section ouverte à l'écran.
  assert.match(nav, /className="print:hidden flex items-stretch overflow-x-auto bg-bande pl-2 sm:pl-5"/);
  assert.match(nav, /ici \? "bg-ink underline decoration-bande-trait decoration-\[3px\] underline-offset-\[7px\]" : "hover:bg-white\/45"/);
  assert.match(nav, /scrollIntoView\(\{ block: "nearest", inline: "center" \}\)/);
  // 11/12/2026, Loïc : « remets quand même en haut le bouton Tout », puis « écris Menus, pas Tout » — dans le
  // bandeau, à toutes les largeurs.
  const shell = lire('src/components/app-shell.tsx');
  assert.match(shell, /aria-label="Menus : les autres sections"[\s\S]{0,400}Menus\s*<kbd/);
  assert.doesNotMatch(shell, /aria-label="Menus : les autres sections"[\s\S]{0,300}sm:hidden/);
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

// 11/12/2026, Loïc : « Tu peux améliorer la vitesse du site ? ». Passer d'une section à l'autre : une section déjà vue
// est gardée 30 secondes par le navigateur, et celle dont on vise l'onglet est demandée avant le clic.
test('vitesse : mémoire de 30 secondes et préchargement de la section visée', () => {
  const config = lire('next.config.ts');
  assert.match(config, /staleTimes: \{\s*dynamic: 30,\s*static: 30,\s*\}/);
  const nav = lire('src/components/navigation-rapide.tsx');
  // Préchargement complet seulement pendant qu'on vise l'onglet, jamais pour la section où l'on est déjà.
  assert.match(nav, /prefetch=\{visee && !ici \? true : null\}/);
  assert.match(nav, /pose\.current = setTimeout\(\(\) => setVisee\(true\), POSE_MS\)/);
  assert.match(nav, /onMouseLeave=\{lacher\}/);
  assert.match(nav, /onBlur=\{lacher\}/);
  // La barre et le lanceur passent tous deux par ce lien.
  assert.equal((nav.match(/<LienSection\n/g) ?? []).length, 2);
  assert.match(lire('src/app/aide/page.tsx'), /Passage rapide d&apos;une section à l&apos;autre/);
});

// Les lectures indépendantes partent ensemble : moins d'allers-retours à la suite avant d'afficher la page.
test('vitesse : Base Profils, Annonces et tableau de bord lisent en parallèle', () => {
  const base = lire('src/app/figurants/page.tsx');
  assert.match(base, /\] = await Promise\.all\(\[\s*getValeursAptitudes\(\),/);
  assert.match(base, /const \[portraitByFigurant, traces, portraitsCarte\] = await Promise\.all\(\[/);
  assert.doesNotMatch(base, /const valeursAptitudes = await getValeursAptitudes\(\);/);
  const annonces = lire('src/app/annonces/page.tsx');
  assert.match(annonces, /await Promise\.all\(\[lireCandidatures\(\), lireCartesProjets\(\)\]\)/);
  const accueil = lire('src/app/page.tsx');
  assert.match(accueil, /const \[\{ data: candidaturesRaw \}, cartes, bookingsRaw, panneau\] = await Promise\.all\(\[/);
});

// 14/12/2026, Loïc : « du menu en haut enlève les onglets déjà présents sur la page principale » et « Partage peut se
// retrouver sur les onglets juste après Projets ».
test('« Menus » : seulement les sections absentes de la barre ; Partage dans la barre, après Projets', () => {
  const nav = lire('src/components/navigation-rapide.tsx');
  assert.match(nav, /titre: "Au quotidien", hrefs: \[[^\]]*"\/projets", "\/partage"\] \}/);
  assert.match(nav, /titre: "Outils", hrefs: \["\/modeles", "\/bareme"\] \}/);
  // Le lanceur saute le premier groupe (la barre) : aucune section en double.
  assert.match(nav, /const rangees = GROUPES\.slice\(1\)\.map\(/);
  assert.match(nav, /export const horsBarre = \(entrees: EntreeNav\[\]\) => entrees\.filter\(\(e\) => !estQuotidien\(e\.href\)\);/);
  // Compte sans autre section que celles de la barre : pas de bouton « Menus », et la touche M ne fait rien.
  const shell = lire('src/components/app-shell.tsx');
  assert.match(shell, /\{horsBarre\(navItems\)\.length > 0 && \(\s*<button\s+type="button"\s+data-bouton-menus/);
  assert.match(shell, /if \(!document\.querySelector\("\[data-bouton-menus\]"\)\) return;/);
  // Ordre de la barre : celui du menu, Partage juste après Projets.
  assert.match(shell, /href: "\/projets", icon: Clapperboard \},\s*\{ label: "Partage", href: "\/partage"/);
  const aide = lire('src/app/aide/page.tsx');
  assert.match(aide, /les sections qui ne sont pas dans la barre/);
  assert.match(aide, /Essayages, Projets, Partage\./);
  assert.match(aide, /Base Profils<\/strong> rouvre toujours sur son accueil/);
});
