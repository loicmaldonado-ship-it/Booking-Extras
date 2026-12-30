import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const m = {};
new Function('exports', ts.transpileModule(lire('src/lib/minors/seize-ans-regles.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m);

// 30/12/2026, Loïc (fiche d'une profil de 15 ans) : « Il faudrait des petites alertes quand on a des comptes comme ça.
// On pourra l'embaucher à partir du 12/02 quand elle aura 16 ans sans passer par la DRIEETS. Il faudrait pas qu'on lui
// propose le 11 février par erreur. »
const NEE = '2011-02-12';

test('le jour des 16 ans, et la veille', () => {
  assert.equal(m.seizeAnsLe(NEE), '2027-02-12');
  assert.equal(m.veilleDes16Ans(NEE), '2027-02-11');
  assert.equal(m.dateFr('2027-02-12'), '12/02/2027');
  // Né·e un 29 février : 16 ans plus tard l'année a aussi un 29 février, sauf au passage d'un siècle.
  assert.equal(m.seizeAnsLe('2012-02-29'), '2028-02-29');
  assert.equal(m.seizeAnsLe('2084-02-29'), '2100-03-01');
  assert.equal(m.seizeAnsLe(null), null);
  assert.equal(m.seizeAnsLe('pas une date'), null);
});

test('le 11 février : moins de 16 ans ; le 12 : plus d’alerte', () => {
  assert.equal(m.moinsDe16Le(NEE, '2027-02-11'), true);
  assert.equal(m.moinsDe16Le(NEE, '2027-02-12'), false);
  assert.equal(m.moinsDe16Le(null, '2027-02-11'), false); // sans date de naissance : on ne sait pas
  assert.equal(m.alerteJour(NEE, '2027-02-11'), 'Moins de 16 ans ce jour-là : DRIEETS obligatoire (16 ans le 12/02/2027)');
  assert.equal(m.alerteJour(NEE, '2027-02-12'), null);
  assert.equal(m.alerteJour('1990-05-01', '2027-02-11'), null);
});

test('sur la fiche et sur les cartes de la Base Profils', () => {
  assert.equal(
    m.alerteFiche(NEE, '2026-12-30'),
    'Moins de 16 ans : embauche sans DRIEETS à partir du 12/02/2027 (ses 16 ans). Avant cette date, autorisation DRIEETS obligatoire.'
  );
  assert.equal(m.alerteFiche(NEE, '2027-02-12'), null);
  assert.equal(m.alerteCourte(NEE, '2026-12-30'), "Moins de 16 ans jusqu'au 11/02/2027");
  assert.equal(m.alerteCourte('2009-01-01', '2026-12-30'), null); // 17 ans : mineur·e, mais plus de DRIEETS
  assert.match(lire('src/app/figurants/[id]/page.tsx'), /⚠️ \{alerteFiche\(figurant\.date_naissance, todayInParis\(\)\)\}/);
  const base = lire('src/app/figurants/page.tsx');
  assert.equal(base.split('moins16: alerteCourte(f.date_naissance, aujourdhui),').length - 1, 2);
  assert.match(lire('src/components/figurants/figurants-trombi-grid.tsx'), /\{f\.moins16 && <span[^>]*>⚠️ \{f\.moins16\}<\/span>\}/);
});

test('avant d’ajouter des dates : la personne et les dates qui tombent avant ses 16 ans', () => {
  const liste = m.datesAvant16Ans(
    [
      { nom: 'Lina LIU', naissance: NEE },
      { nom: 'Paul ADULTE', naissance: '1990-01-01' },
      { nom: 'Sans DATE', naissance: null },
    ],
    ['2027-02-12', '2027-02-11', '2027-02-10', '2027-03-01']
  );
  assert.deepEqual(liste, [{ nom: 'Lina LIU', seizeAnsLe: '2027-02-12', dates: ['2027-02-10', '2027-02-11'] }]);
  assert.equal(m.phraseAvant16Ans(liste[0]), 'Lina LIU aura moins de 16 ans le 10/02, 11/02 (16 ans le 12/02/2027)');
  assert.deepEqual(m.datesAvant16Ans([{ nom: 'Lina LIU', naissance: NEE }], ['2027-02-12']), []);
  const barre = lire('src/components/bookings/add-to-journee-bar.tsx');
  assert.match(barre, /moins16AuxDates\(ids, jours\)/);
  assert.match(barre, /⚠️ Moins de 16 ans à ces dates : autorisation DRIEETS obligatoire/);
  // Lecture avec les droits de la personne connectée, jamais avec la clé d'administration.
  const action = lire('src/lib/minors/seize-ans-actions.ts');
  assert.match(action, /createServerSupabaseClient\(\)/);
  assert.doesNotMatch(action, /createAdminClient/);
});

test('dans une journée : bandeau, carte, vérification avant convocation', () => {
  const liste = m.moins16DansLaJournee([
    { nom: 'Lina LIU', naissance: NEE, jour: '2027-02-11', vient: true },
    { nom: 'Lina LIU', naissance: NEE, jour: '2027-02-10', vient: true }, // citée une seule fois
    { nom: 'Lina LIU', naissance: NEE, jour: '2027-02-12', vient: true },
    { nom: 'Tom PARTI', naissance: '2012-06-01', jour: '2027-02-11', vient: false }, // annulé : rien
    { nom: 'Paul ADULTE', naissance: '1990-01-01', jour: '2027-02-11', vient: true },
  ]);
  assert.deepEqual(liste, [{ nom: 'Lina LIU', seizeAnsLe: '2027-02-12' }]);
  const table = lire('src/components/bookings/bookings-table.tsx');
  assert.match(table, /<section aria-label="Moins de 16 ans"/);
  assert.equal(table.split('{alerteMoins16(r)}').length - 1, 1); // carte classique
  assert.equal(table.split('{alerteMoins16(r, false)}').length - 1, 2); // ligne de liste + carte Portrait
  assert.match(table, /cle: "moins16", texte: "⚠️ −16 ans"/); // carte Visages
  assert.match(table, /\(!rienAVerifier\(verifConvocation\) \|\| moins16Convoques\.length > 0\)/);
  assert.match(lire('src/app/aide/page.tsx'), /Moins de 16 ans\.<\/strong>/);
});
