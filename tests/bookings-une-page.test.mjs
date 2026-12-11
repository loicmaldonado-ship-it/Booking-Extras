import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { journeeParDefaut } from '../src/lib/bookings/journee-par-defaut.ts';

// Bookings en une seule page (12/12/2026, demande de Loïc : « on passe trop d'une page à une autre ») : la section
// s'ouvre sur une journée, les journées se créent et se suppriment depuis la journée ouverte.

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');
const pageBookings = lire('src/app/bookings/page.tsx');
const pageJournee = lire('src/app/bookings/documents/page.tsx');
const bouton = lire('src/components/bookings/bouton-journees.tsx');
const calendrier = lire('src/components/bookings/calendrier-journees.tsx');
const entete = lire('src/components/bookings/entete-projet.tsx');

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
  assert.match(pageJournee, /<nav aria-label="Journées du projet"[\s\S]*?<BoutonJournees[\s\S]*?<\/nav>/);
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
