// Confort sur téléphone (13/12/2026, Loïc : « plus facile à utiliser sur l'iPhone, sans toucher à comment c'est sur
// Mac »). Ces tests gardent la règle : les réglages de téléphone vivent derrière une largeur d'écran maximale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('carte du Casting : la mise en page compacte ne s’applique que sous 480 px de large', () => {
  const css = lire('src/app/globals.css');
  const debut = css.indexOf('@media (max-width: 479px) {');
  assert.notEqual(debut, -1);
  const bloc = css.slice(debut);
  // Toutes les règles « .carte-casting » sont dans ce bloc, aucune avant (donc aucune sur ordinateur).
  assert.doesNotMatch(css.slice(0, debut), /\.carte-casting/);
  assert.match(bloc, /\.carte-casting > \.carte-casting-photo \{ float: left; width: 6\.75rem;/);
  assert.match(bloc, /\.carte-casting > \.carte-casting-reglages > \.carte-casting-sous-photo \{ clear: left; \}/);
  assert.match(bloc, /\.carte-casting > \.carte-casting-suite \{ clear: both;/);
  const carte = lire('src/components/casting/casting-entry-manage-card.tsx');
  // Sur ordinateur, la grille d'origine est intacte.
  assert.match(carte, /"carte-casting carte-survol relative grid w-full grid-cols-1 gap-3 rounded-xl border-2 p-3 transition-colors min-\[480px\]:grid-cols-\[38%_minmax\(0,1fr\)\]"/);
  assert.match(bloc, /\.carte-casting-pastille \{ display: flow-root; width: fit-content;/);
  for (const classe of ['carte-casting-pastille', 'carte-casting-photo', 'carte-casting-reglages', 'carte-casting-sous-photo', 'carte-casting-suite', 'carte-casting-nb-photos']) {
    assert.ok(carte.includes(classe), `${classe} absente de la carte`);
  }
});

test('bouton Équipe : icône seule sur téléphone, libellé gardé pour la lecture à voix haute et sur ordinateur', () => {
  const fenetre = lire('src/components/equipe-fil/fenetre-equipe.tsx');
  assert.match(fenetre, /<span className="max-sm:sr-only">Équipe<\/span>/);
  assert.match(fenetre, /aria-label=\{`Ouvrir la fenêtre d'équipe/);
});

test('en-tête du Casting : boutons alignés à gauche sur téléphone, à droite comme avant sur ordinateur', () => {
  assert.match(lire('src/app/casting/page.tsx'), /"relative flex flex-wrap items-start justify-start gap-2 sm:justify-end"/);
});

test('iPhone : les champs de saisie font 16 px sur téléphone, pour que Safari ne zoome pas sur la page', () => {
  const css = lire('src/app/globals.css');
  const debut = css.indexOf('@media (max-width: 639px) {\n  input:not([type="checkbox"])');
  assert.notEqual(debut, -1, 'la règle doit rester enfermée dans une largeur de téléphone');
  assert.match(css.slice(debut, debut + 400), /textarea, select, \[contenteditable="true"\] \{\n    font-size: 16px;/);
});

test('iPhone : une rangée « date + Ajouter » passe à la ligne sur téléphone au lieu de sortir de l’écran', () => {
  assert.match(lire('src/components/annonces/dates-manager.tsx'), /className="flex gap-3 max-sm:flex-wrap"/);
  assert.match(lire('src/components/figurants/figurant-form.tsx'), /<div className="flex items-center gap-3 max-sm:flex-wrap">\n          <input\n            type="date"/);
});
