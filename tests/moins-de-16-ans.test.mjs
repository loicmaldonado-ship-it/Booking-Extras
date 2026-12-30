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
  assert.match(lire('src/app/figurants/[id]/page.tsx'), /⚠️ \{alerteFiche\(figurant\.date_naissance, jourParis\)\}/);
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
  assert.deepEqual(liste, [{ nom: 'Lina LIU', seizeAnsLe: '2027-02-12', dossier: null }]);
  const table = lire('src/components/bookings/bookings-table.tsx');
  assert.match(table, /<section aria-label="Moins de 16 ans"/);
  assert.equal(table.split('{alerteMoins16(r)}').length - 1, 1); // carte classique
  assert.equal(table.split('{alerteMoins16(r, false)}').length - 1, 2); // ligne de liste + carte Portrait
  assert.match(table, /cle: "moins16", texte: "⚠️ −16 ans"/); // carte Visages
  assert.match(table, /\(!rienAVerifier\(verifConvocation\) \|\| moins16Convoques\.length > 0 \|\| mailsRevenus\.length > 0\)/);
  assert.match(lire('src/app/aide/page.tsx'), /Moins de 16 ans\.<\/strong>/);
});

// 30/12/2026, Loïc : « c'est bien si l'info dossier en cours ou autorisation DRIEETS apparaît dans le booking et sur la
// fiche. Sans faire de blocage, juste des warnings. » Puis : « Toujours warning avec attention dossier pas complet et
// commission pas passée. Une fois commission passée on peut mettre favorable ou pas. »
test('dossier DRIEETS : toujours un avertissement sur le dossier, puis sur la commission', () => {
  assert.equal(m.etatDossier(false, false), 'aucun');
  assert.equal(m.etatDossier(true, false), 'en_cours');
  assert.equal(m.etatDossier(true, true), 'complet');
  const JOUR = '2026-12-30';
  assert.equal(m.phraseDossier(null, JOUR), '⚠️ Aucun dossier DRIEETS ouvert');
  assert.equal(m.phraseDossier({ etat: 'aucun', commission: null }, JOUR), '⚠️ Aucun dossier DRIEETS ouvert');
  assert.equal(m.phraseDossier({ etat: 'en_cours', commission: null }, JOUR), '⚠️ Dossier pas complet · ⚠️ date de commission à choisir');
  assert.equal(
    m.phraseDossier({ etat: 'en_cours', commission: '2027-01-07' }, JOUR),
    '⚠️ Dossier pas complet · ⚠️ commission pas encore passée (07/01/2027)'
  );
  assert.equal(m.phraseDossier({ etat: 'complet', commission: '2027-01-07' }, JOUR), '✓ Dossier complet · ⚠️ commission pas encore passée (07/01/2027)');
  // Commission passée : tant que l'avis n'est pas noté, on le rappelle ; ensuite il s'affiche en mots.
  assert.equal(m.phraseDossier({ etat: 'complet', commission: '2026-12-01' }, JOUR), '✓ Dossier complet · ⚠️ commission passée le 01/12/2026 : avis à noter');
  assert.equal(
    m.phraseDossier({ etat: 'complet', commission: '2026-12-01', avis: 'favorable' }, JOUR),
    '✓ Dossier complet · ✓ avis favorable de la commission (01/12/2026)'
  );
  assert.equal(
    m.phraseDossier({ etat: 'en_cours', commission: '2026-12-01', avis: 'defavorable' }, JOUR),
    '⚠️ Dossier pas complet · ✕ avis défavorable de la commission (01/12/2026)'
  );
  // Un avis noté ne s'affiche pas si la commission est repoussée à plus tard.
  assert.equal(m.phraseDossier({ etat: 'complet', commission: '2027-02-04', avis: 'favorable' }, JOUR), '✓ Dossier complet · ⚠️ commission pas encore passée (04/02/2027)');
  // Le jour même de la réunion, la commission compte comme passée.
  assert.equal(m.commissionPassee('2026-12-30', JOUR), true);
  assert.equal(m.commissionPassee('2026-12-31', JOUR), false);
  assert.equal(m.commissionPassee(null, JOUR), false);
  // Le bandeau de la journée reprend l'état de chaque personne.
  const [lina] = m.moins16DansLaJournee([
    { nom: 'Lina LIU', naissance: NEE, jour: '2027-02-11', vient: true, dossier: { etat: 'en_cours', commission: '2027-02-04' } },
  ]);
  assert.deepEqual(lina.dossier, { etat: 'en_cours', commission: '2027-02-04' });
});

test('état du dossier : lu une fois par journée, affiché sur la fiche, la carte et le bandeau', () => {
  const journee = lire('src/app/bookings/documents/page.tsx');
  assert.match(journee, /dossiersOuverts\(projet_id, mineursDeLaJournee\),/);
  assert.match(journee, /dossierMineur: dossiersComplets\.has\(b\.figurant_id\)/);
  const table = lire('src/components/bookings/bookings-table.tsx');
  assert.equal(table.split('phraseDossier(').length - 1, 3); // carte + bandeau + vérification avant convocation
  const fiche = lire('src/app/figurants/[id]/page.tsx');
  assert.match(fiche, /estMineur \? await dossiersDuProfil\(id, accessibleIds\) : \[\]/);
  assert.match(fiche, /phraseDossier\(d, jourParis\)/);
  // La lecture ne sort que l'état, la date de commission et l'avis : ni pièces, ni représentants.
  const lecture = lire('src/lib/minors/etat-dossiers.ts');
  assert.doesNotMatch(lecture, /minor_documents|minor_guardians/);
  assert.match(lecture, /\.select\("figurant_id, commission_date, commission_avis"\)/);
});

// 30/12/2026, Loïc : « il faut qu'on puisse avoir les gosses dans les journées sinon on sait plus où on en est ».
test('un·e mineur·e entre dans une journée et peut être convoqué·e sans dossier complet : avertissements seulement', () => {
  const sql = lire('supabase/migrations/20261230000002_mineurs_journee_sans_blocage.sql');
  // Ni le booking ni la convocation ne regardent plus le dossier (Loïc : « convocation en avertissement aussi »).
  assert.doesNotMatch(sql.replace(/^--.*$/gm, ''), /minor_dossier_complete|Dossier mineur incomplet/);
  // Ce qui reste exigé : la date de naissance, et un booking qui correspond au message.
  assert.match(sql, /Date de naissance valide obligatoire avant booking/);
  assert.match(sql, /Date de naissance valide obligatoire avant convocation/);
  assert.match(sql, /Booking incompatible avec le message/);
  assert.match(sql, /add column if not exists commission_avis text check \(commission_avis in \('favorable','defavorable'\)\)/);
  // La fenêtre d'envoi rappelle l'état du dossier de chaque mineur·e de moins de 16 ans.
  const table = lire('src/components/bookings/bookings-table.tsx');
  assert.match(table, /\(\$\{phraseDossier\(r\.dossierMineur, aujourdhuiParis\)\}\)/);
});

test('avis de la commission : se note dans Mineurs / DRIEETS, seulement une fois la commission passée', () => {
  const action = lire('src/lib/minors/avis-actions.ts');
  assert.match(action, /const acces = await staffDossier\(dossierId\);\s+if \(!acces\) return \{ error: "Non autorisé\." \};/);
  assert.match(action, /avis !== null && !commissionPassee\(acces\.dossier\.commission_date, todayInParis\(\)\)/);
  const page = lire('src/app/projets/[id]/mineurs/page.tsx');
  assert.match(page, /\{l\.moins16 && <AvisCommission /);
  const boutons = lire('src/components/minors/avis-commission.tsx');
  assert.match(boutons, /aria-pressed=\{choix === a\}/);
  assert.match(boutons, /bouton\("favorable", "Favorable"\)/);
  assert.match(boutons, /bouton\("defavorable", "Défavorable"\)/);
});
