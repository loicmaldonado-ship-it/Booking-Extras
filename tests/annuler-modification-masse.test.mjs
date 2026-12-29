import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const regles = {};
new Function('exports', ts.transpileModule(lire('src/lib/bookings/annuler-regles.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(regles);

const v = (statut, fonction = 'Client de bar', cachet = 'Figurant', heure = '08:00:00') => ({ statut, fonction, cachet, heure_convocation: heure });

// 29/12/2026, Loïc : « Les 6 sont de bonnes idées » — 3. « ↩︎ Annuler » après une action en masse.
test('annuler : chacun retrouve sa valeur d\'avant, regroupé par valeur', () => {
  const avant = { a: v('envoyé'), b: v('envoyé'), c: v('a_relancer'), d: v('confirmé') };
  const actuel = { a: v('confirmé'), b: v('confirmé'), c: v('confirmé'), d: v('confirmé') };
  const { lots, remis, laisses } = regles.lotsDeRetour({ statut: 'confirmé' }, avant, actuel);
  assert.deepEqual(lots, [
    { ids: ['a', 'b'], changes: { statut: 'envoyé' } },
    { ids: ['c'], changes: { statut: 'a_relancer' } },
  ]);
  // « d » était déjà confirmé·e : rien à remettre, et ce n'est pas une ligne retouchée.
  assert.equal(remis, 3);
  assert.equal(laisses, 0);
});

test('annuler : une ligne retouchée depuis, ou sortie de la journée, n\'est pas touchée', () => {
  const avant = { a: v('envoyé'), b: v('envoyé'), c: v('envoyé') };
  const actuel = { a: v('confirmé'), b: v('annulé') };
  const { lots, remis, laisses } = regles.lotsDeRetour({ statut: 'confirmé' }, avant, actuel);
  assert.deepEqual(lots, [{ ids: ['a'], changes: { statut: 'envoyé' } }]);
  assert.equal(remis, 1);
  assert.equal(laisses, 2);
});

test('annuler : plusieurs champs à la fois, heure comparée sans les secondes, valeur vide remise vide', () => {
  const avant = { a: v('envoyé', null, null, null), b: v('envoyé', 'Passant', 'Silhouette', '07:00:00') };
  const actuel = { a: v('envoyé', 'Serveur', 'Figurant', '09:30:00'), b: v('envoyé', 'Serveur', 'Figurant', '10:00:00') };
  const { lots, remis, laisses } = regles.lotsDeRetour({ fonction: ' Serveur ', cachet: 'Figurant', heure_convocation: '09:30' }, avant, actuel);
  assert.deepEqual(lots, [
    { ids: ['a'], changes: { fonction: null, cachet: null, heure_convocation: null } },
    // L'heure de « b » a été changée depuis (10h00) : elle reste, le reste revient.
    { ids: ['b'], changes: { fonction: 'Passant', cachet: 'Silhouette' } },
  ]);
  assert.equal(remis, 2);
  assert.equal(laisses, 0);
  assert.equal(
    regles.resumeModification({ statut: 'confirmé', heure_convocation: '07:30' }, (s) => (s === 'confirmé' ? 'CONFIRMÉ' : s)),
    'statut → CONFIRMÉ, heure → 07h30'
  );
});

test('annuler : la barre reste à la place de la sélection, bouton écrit, pas de rechargement en plus', () => {
  const t = lire('src/components/bookings/bookings-table.tsx');
  // Les valeurs d'avant sont prises au moment d'appliquer, et gardées seulement si tout est passé.
  assert.match(t, /if \(selected\.has\(r\.id\)\) avant\[r\.id\] = \{ statut: r\.statut, fonction: r\.fonction, cachet: r\.cachet, heure_convocation: r\.heure_convocation \};/);
  assert.match(t, /setDerniere\(\{ applique, avant, nombre: ids\.length \}\);/);
  // Même emplacement que la barre de sélection, seulement quand plus rien n'est coché.
  assert.match(t, /\{selected\.size === 0 && \(derniere \|\| retourInfo\) && \(\s*<div className="barre-montee pointer-events-none fixed inset-x-0 bottom-4 z-40/);
  assert.match(t, /↩︎ Annuler cette modification/);
  // Le retour passe par la même action vérifiée que la modification, par paquets.
  const retour = t.slice(t.indexOf('function annulerDerniere()'), t.indexOf('function applyBulkIndemnite'));
  assert.match(retour, /lotsDeRetour\(derniere\.applique, derniere\.avant, actuel\)/);
  assert.match(retour, /for \(const paquet of paquets\(lot\.ids\)\) \{\s*const result = await bulkUpdateBookings\(paquet, /);
  assert.doesNotMatch(retour, /router\.refresh|confirm\(|alert\(/);
  assert.match(retour, /laissée/);
  assert.match(lire('src/app/aide/page.tsx'), /↩︎ Annuler cette modification/);
});
