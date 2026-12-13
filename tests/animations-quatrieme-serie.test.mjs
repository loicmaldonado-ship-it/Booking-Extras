import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// 13/12/2026, Loïc : « j'aimerais aussi plus d'animations encore ». Mêmes règles que les séries précédentes :
// courtes, une par geste, jamais seules porteuses d'une information, coupées pour qui a demandé moins de mouvement.

test('quatrième série : menus, sections repliables, lanceur et logo', () => {
  const css = lire('src/app/globals.css');
  assert.match(css, /\.menu-entree \{ animation: menu-entree 130ms ease-out; \}/);
  assert.match(lire('src/components/ui/menu-choix.tsx'), /className="menu-entree fixed z-\[1000\]/);
  assert.match(css, /details\[open\] > summary ~ \* \{ animation: details-ouverture 170ms ease-out; \}/);
  // Le lanceur reste utilisable tout de suite : cascade serrée (16 ms par tuile).
  assert.match(css, /\.tuile-cascade \{ animation: carte-cascade 200ms ease-out backwards; animation-delay: calc\(var\(--rang, 0\) \* 16ms\); \}/);
  assert.match(lire('src/components/navigation-rapide.tsx'), /style=\{\{ "--rang": ordre\.indexOf\(e\) \} as CSSProperties\}\s+className=\{cn\(TUILE, "tuile-cascade /);
  assert.match(css, /:is\(a, button\):hover \.logo-clap > img:first-child \{ animation: clap 420ms ease-out;/);
  assert.match(lire('src/components/ui/logo.tsx'), /className=\{`logo-clap inline-flex/);
});

test('filtres et bascules : rebond au clic seulement, jamais au chargement, sans écraser le relief', () => {
  const css = lire('src/app/globals.css');
  // Une transition sur une valeur enregistrée : elle ne joue que quand l'état change.
  assert.match(css, /@property --rebond \{ syntax: "<number>"; inherits: false; initial-value: 0; \}/);
  assert.match(css, /button\[aria-pressed\] \{ scale: calc\(1 \+ 0\.06 \* sin\(var\(--rebond\) \* 180deg\)\); \}/);
  assert.match(css, /button\[aria-pressed="true"\] \{ --rebond: 1; \}/);
  // Déclarée après la transition des boutons en relief, avec la même liste : le survol garde son mouvement.
  const relief = css.indexOf(':is(.btn, :is(button, a)[class*="border-border-strong"]) {\n  transition-property: transform, box-shadow');
  const rebond = css.indexOf('transition-property: --rebond, transform, box-shadow, background-color, border-color, color, opacity, filter;');
  assert.ok(relief > 0 && rebond > relief);
});

test('changement de section : la page arrive en fondu sans être remontée', () => {
  const css = lire('src/app/globals.css');
  assert.match(css, /@keyframes page-entree \{ from \{ opacity: 0\.35; transform: translateY\(6px\); \} to \{ opacity: 1; transform: none; \} \}/);
  const shell = lire('src/components/app-shell.tsx');
  // Deux classes jumelles alternées : pas de « key », donc aucun état de page perdu ; rien au premier affichage.
  assert.match(shell, /if \(sectionVue\.current === sectionOuverte\) return;/);
  assert.match(shell, /const suivante = zone\.classList\.contains\("page-entree-a"\) \? "page-entree-b" : "page-entree-a";/);
  assert.doesNotMatch(shell, /<main[^>]*key=/);
  assert.match(css, /\.page-entree-a \{ animation: page-entree 170ms ease-out; \}\s+\.page-entree-b \{ animation: page-entree 170ms ease-out; \}/);
});

test('champs, pastilles, onglets : transitions douces, et tout s’arrête si on a demandé moins de mouvement', () => {
  const css = lire('src/app/globals.css');
  assert.match(css, /box-shadow: 0 0 0 3px color-mix\(in srgb, var\(--color-coral\) 22%, transparent\);/);
  assert.match(css, /span\[class\*="rounded-full"\] \{ transition: background-color 180ms ease-out, border-color 180ms ease-out, color 180ms ease-out; \}/);
  assert.match(css, /nav\[aria-label="Sections"\] a \{ transition: background-color 160ms ease-out; \}/);
  const calme = css.slice(css.indexOf('.menu-entree, details[open] > summary ~ *, .page-entree-a'));
  assert.match(calme.slice(0, 500), /animation: none;/);
  assert.match(calme.slice(0, 500), /button\[aria-pressed\] \{ scale: none; \}/);
});
