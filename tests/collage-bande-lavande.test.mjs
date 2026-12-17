// 13/12/2026 — choix de Loïc sur le prototype local : onglets et menus en bande « Lavande » (jamais de noir),
// cadres « Collage », fond « Taches ». « Comme c'est sélectionné ça me semble très bien et bcp moins IA. »
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const css = lire('src/app/globals.css');

test('bande : une couleur du site, lavande, et un trait prune pour la section ouverte', () => {
  assert.match(css, /--color-bande: #cdbbf0;\s+--color-bande-trait: #4a2f8f;/);
  assert.match(css, /--color-bande: var\(--color-bande\);\s+--color-bande-trait: var\(--color-bande-trait\);/);
});

test('bande des sections et bouton « Menus » : plus de noir, la section ouverte se lit sans la couleur', () => {
  const nav = lire('src/components/navigation-rapide.tsx');
  assert.match(nav, /aria-label="Sections" className="print:hidden flex items-stretch overflow-x-auto bg-bande /);
  // Bloc clair + trait dessous + icône plus épaisse.
  assert.match(nav, /ici \? "bg-ink underline decoration-bande-trait /);
  assert.match(nav, /strokeWidth=\{ici \? 2\.25 : 1\.75\}/);
  // Téléphone : onglets plus serrés, sans toucher à l'ordinateur.
  assert.match(nav, /max-sm:px-3\.5 max-sm:py-3 max-sm:text-sm/);
  const shell = lire('src/components/app-shell.tsx');
  assert.match(shell, /aria-haspopup="dialog"\s+className="[^"]*border-border-strong bg-bande [^"]*text-text/);
  assert.doesNotMatch(shell, /aria-haspopup="dialog"\s+className="[^"]*bg-text/);
});

test('menus déroulants : même bande ; le choix en cours garde sa coche, son bloc clair et son trait', () => {
  const menu = lire('src/components/ui/menu-choix.tsx');
  assert.match(menu, /className="menu-entree fixed z-\[1000\][^"]*rounded-\[10px\] border-2 border-border-strong bg-bande /);
  assert.match(menu, /aria-selected:bg-ink aria-selected:underline/);
  assert.match(menu, /\{actif \? "✓" : ""\}/);
  // Les pastilles de statut gardent leur couleur ET leur texte : la bande ne les repeint pas.
  assert.match(menu, /couleurTon\(o\.tone\)/);
  // Une pastille à ton clair (couleur à 15 %) reste lisible sur la bande : fond blanc dessous.
  assert.match(menu, /<span className="flex flex-1 rounded-full bg-white">\s+<span\s+className=\{cn\(\s+"flex-1 whitespace-nowrap rounded-full border-2 /);
  // Menus d'actions (« Documents ▾ », « Visibilité au réal ▾ », « Partager au réal »).
  const page = lire('src/app/casting/page.tsx');
  const roles = lire('src/components/casting/casting-roles-liste.tsx');
  assert.equal((page.match(/rounded-\[10px\] border border-border-strong bg-bande /g) ?? []).length, 2);
  assert.equal((roles.match(/rounded-\[10px\] border border-border-strong bg-bande /g) ?? []).length, 1);
  assert.doesNotMatch(page + roles, /absolute right-0 top-[^"]*bg-ink p-/);
});

test('cadres « Collage » : en feuille, à l\'écran seulement, jamais sur un document ni dans un PDF', () => {
  const debut = css.indexOf('/* Cadres « Collage »');
  assert.ok(debut > 0);
  const bloc = css.slice(debut, css.indexOf('\n}\n', css.indexOf('@media screen {', debut)) + 3);
  assert.match(bloc, /@media screen \{/);
  assert.match(bloc, /\[class\*="rounded-2xl"\]:not\(\[data-print-sheet\], \[data-print-sheet\] \*, \[data-cadre="libre"\], \[data-cadre="libre"\] \*\) \{\s+border-radius: 40px 16px 40px 16px;/);
  assert.match(bloc, /\[class\*="rounded-xl"\]:not\(\[data-print-sheet\], \[data-print-sheet\] \*, \[data-cadre="libre"\], \[data-cadre="libre"\] \*\) \{\s+border-radius: 24px 10px 24px 10px;/);
  // Chaque règle exclut la fabrication du PDF et les feuilles de document.
  const regles = bloc.match(/^  html[^{]+\{/gm) ?? [];
  assert.equal(regles.length, 4);
  for (const r of regles) {
    assert.match(r, /^  html:not\(\.capture-pdf\) /, r);
    assert.match(r, /\[data-print-sheet\], \[data-print-sheet\] \*/, r);
  }
  // Un anneau de sélection (porté par l'ombre) n'est jamais remplacé ; les pointillés d'une zone de dépôt restent.
  assert.match(bloc, /:not\(\[class\*="ring-"\], [^{]+\{\s+box-shadow:/);
  assert.match(bloc, /\[class\*="border-border"\]:not\(\[class\*="border-dashed"\], [^{]+\{\s+border-color: transparent;/);
  assert.match(lire('src/components/documents/print-sheet.tsx'), /data-print-sheet/);
  // Les photos gardent leur cadrage : aucune forme de galet sur une image.
  assert.doesNotMatch(css, /\bimg\[class\*="rounded-"\]/);
});

test('fond « Taches » : formes claires fixes, papier blanc à l\'impression', () => {
  assert.match(css, /body \{\s+background:\s+radial-gradient\(ellipse 34vw 30vh at 0% 100%, #e2d2f5 99\.5%, #0000 100%\) fixed,/);
  assert.match(css, /#f8f5ef;\s+color: var\(--color-text\);/);
  assert.doesNotMatch(css, /linear-gradient\(160deg, #ffffff 0%, #f3ecfb 45%, #dfc9f2 100%\)/);
  assert.ok(css.indexOf('@media print') > css.indexOf('#f8f5ef;'));
  assert.match(css, /@media print \{[\s\S]*?body \{\s+background: white;/);
  // Sur ordinateur (souris, pavé tactile), les formes sont sur une couche fixée à l'écran, pas en fond « fixed » de la
  // page (17/12/2026, Loïc : « quand on scrolle c'est pas fluide ») : un fond « fixed » fait repeindre tout l'écran à
  // chaque cran de défilement. Le téléphone garde le fond d'origine ; à l'impression, la couche disparaît.
  const ordi = css.slice(css.indexOf('@media (hover: hover) and (pointer: fine) {\n  body {\n    background: #f8f5ef;'));
  assert.match(ordi, /^@media \(hover: hover\) and \(pointer: fine\) \{\s+body \{\s+background: #f8f5ef;\s+\}\s+body::before \{\s+content: "";\s+position: fixed;\s+inset: 0;\s+z-index: -1;\s+pointer-events: none;\s+background:\s+radial-gradient\(ellipse 34vw 30vh at 0% 100%, #e2d2f5 99\.5%, #0000 100%\),/);
  assert.doesNotMatch(ordi.slice(0, ordi.indexOf('\n}\n')), /\) fixed[,;]/);
  assert.match(css, /@media print \{[\s\S]*?body::before \{\s+display: none;/);
});
