import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { journeeParDefaut } from '../src/lib/bookings/journee-par-defaut.ts';
import { grouperParMois, moisDe, nomDuMois } from '../src/lib/bookings/mois-journees.ts';

// Bookings en une seule page (12/12/2026, demande de Loïc : « on passe trop d'une page à une autre ») : la section
// s'ouvre sur une journée, les journées se créent et se suppriment depuis la journée ouverte.

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');
const pageBookings = lire('src/app/bookings/page.tsx');
const pageJournee = lire('src/app/bookings/documents/page.tsx');
const bouton = lire('src/components/bookings/bouton-journees.tsx');
const calendrier = lire('src/components/bookings/calendrier-journees.tsx');
const entete = lire('src/components/bookings/entete-projet.tsx');
const rangee = lire('src/components/bookings/rangee-journees.tsx');

test('Bookings ouvre la prochaine journée à venir, aujourd’hui compris', () => {
  const dates = ['2026-12-19', '2026-12-14', '2026-12-16'];
  assert.equal(journeeParDefaut(dates, '2026-12-12'), '2026-12-14');
  assert.equal(journeeParDefaut(dates, '2026-12-16'), '2026-12-16');
  assert.equal(journeeParDefaut(dates, '2026-12-17'), '2026-12-19');
});

test('tournage passé : la dernière journée ; aucun jour : rien', () => {
  assert.equal(journeeParDefaut(['2026-12-14', '2026-12-19'], '2027-01-05'), '2026-12-19');
  assert.equal(journeeParDefaut([], '2026-12-12'), null);
});

test('la page Bookings n’est plus une liste : elle renvoie sur une journée', () => {
  assert.match(pageBookings, /journeeParDefaut\(journees\.map\(\(j\) => j\.date\), aujourdhuiIsoParis\(\)\)/);
  assert.match(pageBookings, /if \(ouverture\) redirect\(`\/bookings\/documents\?projet_id=\$\{currentProjetId\}&date=\$\{ouverture\}`\)/);
  // Plus de carrés de journées ni de suppression depuis une carte.
  assert.doesNotMatch(pageBookings, /JourneeDeleteButton/);
  // Sans aucune journée, le calendrier de création s'affiche directement.
  assert.match(pageBookings, /Aucune journée pour l&apos;instant/);
  assert.match(pageBookings, /<CalendrierJournees/);
});

test('la journée garde le bandeau du projet, ses boutons et les quatre onglets', () => {
  assert.match(pageJournee, /<EnteteProjet[\s\S]*?actif="journees"/);
  // Les boutons à garder (Loïc, 12/12) vivent dans le bandeau commun.
  for (const libelle of ['Changer de projet', 'Vue globale', 'Candidatures', 'Casting']) {
    assert.ok(entete.includes(libelle), `le bandeau garde « ${libelle} »`);
  }
  assert.match(entete, /<BoutonActivite projetId=\{projetId\} section="booking" \/>/);
  // « Changer de projet » se tient à côté du nom de la page, dans le surtitre (Loïc, 12/12/2026).
  assert.match(entete, /surtitre=\{[\s\S]*?Changer de projet[\s\S]*?\}\s*nom=\{projet\.nom\}/);
  assert.doesNotMatch(entete, /actions=\{[\s\S]*?Changer de projet/);
  // Plus de retour vers une page de liste.
  assert.doesNotMatch(pageJournee, /← Journées de tournage/);
});

test('la journée garde ses propres actions', () => {
  for (const composant of ['<QuickAddFigurant', '<AjoutRapideBooking', '<ModifierPdt', '<DupliquerJournee']) {
    assert.ok(pageJournee.includes(composant), `${composant} reste dans la journée`);
  }
});

test('« ＋ Journées » crée des journées en fenêtre, depuis la rangée des journées', () => {
  assert.match(pageJournee, /<RangeeJournees[\s\S]*?apres=\{[\s\S]*?<BoutonJournees/);
  assert.match(rangee, /<nav aria-label="Journées du projet"[\s\S]*?\{apres\}\s*<\/nav>/);
  assert.match(bouton, /＋ Journées/);
  assert.match(bouton, /<Modale[\s\S]*?<CalendrierJournees[\s\S]*?enFenetre[\s\S]*?<\/Modale>/);
  // Dans la fenêtre : toujours déplié, un seul « Fermer » (celui de la fenêtre), et un jour déjà créé la referme.
  assert.match(calendrier, /useState\(enFenetre \|\| /);
  assert.match(calendrier, /\{!enFenetre && \(/);
  assert.match(calendrier, /className=\{classes\} onClick=\{onOuvrir\}/);
});

test('une journée vide se supprime depuis la journée, en deux temps', () => {
  assert.match(pageJournee, /currentJournee && bookings\.length === 0 && <SupprimerJourneeVide journeeId=\{currentJournee\.id\} \/>/);
  assert.match(bouton, /🗑️ Supprimer la journée/);
  assert.match(bouton, /Oui, supprimer/);
  assert.doesNotMatch(bouton, /confirm\(/);
  // Après la suppression : retour sur la journée la plus proche, et les pages gardées en mémoire sont relues.
  assert.match(bouton, /router\.push\("\/bookings"\);\s*router\.refresh\(\);/);
});

// Rangement par mois (Loïc, 12/12/2026 : « automatiquement quand on dépasse plusieurs mois »).

const J = (numero, date) => ({ id: `j${numero}`, numero, date });

test('les journées se regroupent par mois, dans l’ordre du calendrier', () => {
  const groupes = grouperParMois([J(8, '2027-01-12'), J(1, '2026-12-14'), J(7, '2027-01-11'), J(2, '2026-12-15'), J(9, '2027-02-03')]);
  assert.deepEqual(groupes.map((g) => [g.mois, g.nom, g.etendue, g.journees.map((j) => j.numero)]), [
    ['2026-12', 'Décembre 2026', 'J1 à J2', [1, 2]],
    ['2027-01', 'Janvier 2027', 'J7 à J8', [7, 8]],
    ['2027-02', 'Février 2027', 'J9', [9]],
  ]);
  assert.equal(moisDe('2027-01-13'), '2027-01');
  assert.equal(nomDuMois('2026-08'), 'Août 2026');
});

test('un seul mois : un seul groupe, donc pas de ligne de mois', () => {
  assert.equal(grouperParMois([J(1, '2026-12-14'), J(2, '2026-12-19')]).length, 1);
  assert.equal(grouperParMois([]).length, 0);
  assert.match(rangee, /const parMois = groupes\.length > 1;/);
  assert.match(rangee, /\{parMois && \(\s*<div role="group" aria-label="Mois du tournage"/);
});

test('ligne de mois : boutons appliqués tout de suite, sans changer de page, jamais par la seule couleur', () => {
  // Le mois choisi est un état de la page ; au départ, celui de la journée ouverte.
  assert.match(rangee, /const \[moisChoisi, setMoisChoisi\] = useState\(moisOuvert\);/);
  assert.match(rangee, /onClick=\{\(\) => setMoisChoisi\(g\.mois\)\}/);
  assert.match(rangee, /aria-pressed=\{g\.mois === moisChoisi\}/);
  // Le libellé dit le mois et ses journées ; la journée ouverte reste repérée en toutes lettres.
  assert.match(rangee, /\{g\.nom\} · \{g\.etendue\}/);
  assert.match(rangee, /" · journée ouverte"/);
  // En changeant de journée, la rangée se remet sur le mois de la journée ouverte.
  assert.match(pageJournee, /<RangeeJournees\s+key=\{date\}/);
});
