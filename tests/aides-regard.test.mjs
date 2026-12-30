// Cinq aides pour l'œil (30/12/2026, choisies par Loïc) : elles ne jouent qu'une fois, ne changent pas les boutons, et ne
// sont jamais seules à porter une information.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const compiler = (p) => ts.transpileModule(lire(p), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const { avecFleche } = (() => { const ex = {}; new Function('require', 'exports', compiler('src/components/ui/fleche.tsx'))(() => jsx, ex); return ex; })();
const html = (c) => renderToStaticMarkup(jsx.jsx('b', { children: avecFleche(c) })).slice(3, -4);
const css = lire('src/app/globals.css');
const aides = css.slice(css.indexOf("Aides pour l'œil"));

test('la flèche : au bout, au début, vers l’extérieur ; le texte ne change pas', () => {
  assert.equal(html('Voir tout →'), '<span>Voir tout <span class="fleche">→</span></span>');
  assert.equal(html(['Voir les ', 3, ' autres →']), '<span>Voir les 3 autres <span class="fleche">→</span></span>');
  assert.equal(html('← Retour'), '<span><span class="fleche fleche-retour">←</span> Retour</span>');
  assert.match(html('Ouvrir ↗'), /fleche fleche-dehors/);
  // Sans flèche, flèche au milieu, ou contenu mis en forme : rien n'est touché.
  assert.equal(html('Enregistrer'), 'Enregistrer');
  assert.equal(html('08:00 → 09:30'), '08:00 → 09:30');
  assert.equal(html([jsx.jsx('i', { children: 'x' }, 'i'), ' →']), '<i>x</i> →');
});

test('rien ne tourne en boucle, tout s’arrête si les animations sont réduites', () => {
  assert.doesNotMatch(aides, /infinite|alternate/);
  const blocs = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{/g)];
  const dernier = css.slice(blocs.at(-1).index, css.indexOf("Aides pour l'œil"));
  for (const c of ['.bouton-allume', '.champ-manque', '.manque-mot', '.tu-etais-la', '.fleche', '.btn-reflet::before']) assert.ok(dernier.includes(c), c);
});

test('« Il manque ça » est écrit, pas seulement encadré ; dans le doute, rien', () => {
  const dom = lire('src/components/ui/aides-regard-dom.ts');
  assert.match(dom, /mot\.textContent = "Il manque ça"/);
  assert.match(dom, /if \(vides\.length === 1 && textes\.length === 1\) return vides\[0\]/);
});

test('le reflet ne met jamais en avant un bouton qui supprime', () => {
  assert.match(lire('src/components/ui/modale.tsx'), /\.btn-plein:not\(:disabled, \[class\*='bg-danger'\]\)/);
});

test('le reflet attend que le bouton soit à l’écran, et ne joue qu’une fois', () => {
  assert.match(lire('src/components/ui/modale.tsx'), /isIntersecting\) return;\s+guetteur\.disconnect\(\);\s+principal\.classList\.add\("btn-reflet"\)/);
});

test('pas de trait qui fait le tour du bouton au survol (retiré à la demande de Loïc)', () => {
  assert.doesNotMatch(css, /--tour|\.btn[^{}]*::after/);
});

test('montées une seule fois, pour tout le site', () => {
  assert.equal(lire('src/app/layout.tsx').match(/<AidesRegard \/>/g).length, 1);
});
