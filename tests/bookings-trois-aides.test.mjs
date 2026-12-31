import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as a from '../src/lib/bookings/annonce-regles.ts';
import * as d from '../src/lib/bookings/decalage-regles.ts';
import * as p from '../src/lib/bookings/reponses-pretes-regles.ts';
import { lienItineraire } from '../src/lib/itineraire.ts';

const lire = (x) => readFileSync(new URL(`../${x}`, import.meta.url), 'utf8');
const ligne = (x) => ({ date: '2027-01-08', statut: 'confirmé', convocation_envoyee: true, heure_convocation: '07:30:00', annonce_le: '2027-01-06T10:00:00Z', heure_annoncee: '07:00:00', lieu_annonce: 'Mairie, Lyon', ...x });
const jour = '2027-01-07';

test('la carte signale une heure ou un lieu changés depuis la convocation', () => {
  const c = a.changementDepuisAnnonce(ligne(), 'mairie,  LYON ', jour);
  assert.deepEqual(c, { heure: { avant: '07:00', maintenant: '07:30' }, lieu: null });
  assert.deepEqual(a.phrasesChangement(c), ['Convoqué·e à 07h00, maintenant 07h30']);
  const l = a.changementDepuisAnnonce(ligne({ heure_convocation: '07:00:00' }), 'Parking nord', jour);
  assert.deepEqual(a.phrasesChangement(l), ['Le lieu a changé : Parking nord']);
  const sans = a.changementDepuisAnnonce(ligne({ heure_annoncee: null, lieu_annonce: null }), 'Parking nord', jour);
  assert.deepEqual(a.phrasesChangement(sans), ['Convoqué·e sans heure, maintenant 07h30', 'Convoqué·e sans lieu : Parking nord']);
});

test('rien à signaler : inchangé, pas convoqué·e, ne vient plus, journée passée, annonce inconnue, heure effacée', () => {
  const rien = (x, lieu = 'Mairie, Lyon') => assert.equal(a.changementDepuisAnnonce(ligne(x), lieu, jour), null);
  rien({ heure_convocation: '07:00:00' });
  rien({ convocation_envoyee: false });
  for (const statut of ['annulé', 'indisponible', 'a_rebooker', 'a_annuler']) rien({ statut });
  for (const statut of ['annulé', 'indisponible', 'a_rebooker']) assert.ok(d.statutHorsJournee(statut));
  rien({ date: '2027-01-06' });
  rien({ annonce_le: null });
  rien({ heure_convocation: null }, null);
});

test('le message ne parle que de ce qui a changé, et l\'annonce est vérifiée', () => {
  const h = a.changementDepuisAnnonce(ligne(), 'Mairie, Lyon', jour);
  const m = a.messageChangement({ dateLongue: 'Vendredi 08/01/2027', changements: [h], mot: ' Désolés. ' });
  assert.match(m.corps, /Heure de convocation : \{heure\}\./);
  assert.doesNotMatch(m.corps, /\{lieu\}/);
  assert.match(m.corps, /\n\nDésolés\.\n/);
  assert.equal(m.titre, 'Convocation modifiée (heure)');
  const deux = a.messageChangement({ dateLongue: 'x', changements: [h, { heure: null, lieu: { avant: null, maintenant: 'B' } }], mot: null });
  assert.ok(deux.heure && deux.lieu && deux.corps.includes('{heure}') && deux.corps.includes('{lieu}'));
  assert.deepEqual(a.annonceValide({ heure: '07:30', lieu: ' B ', autre: 1 }), { heure: '07:30', lieu: 'B' });
  for (const x of [null, [], 'x', {}, { heure: '25:00' }, { lieu: 3 }]) assert.equal(a.annonceValide(x), null);
});

test('« Prévenir » et « Décaler » notent ce qu\'ils annoncent ; « Déjà prévenu·e » vérifie l\'accès et la journée', () => {
  assert.match(lire('src/lib/bookings/decalage-actions.ts'), /annonce: \{ heure: change\.get\(l\.id\)!\.nouvelle \}/);
  assert.match(lire('src/lib/messages/envois-actions.ts'), /annonce: annonceValide\(d\.annonce\)/);
  const act = lire('src/lib/bookings/annonce-actions.ts');
  assert.ok(act.indexOf('checkProjetAccess(projetId)') < act.indexOf('createAdminClient()', act.indexOf('checkProjetAccess(projetId)')));
  assert.match(act, /\.eq\("projet_id", projetId\)\.in\("id", ids\)/);
  const t = lire('src/components/bookings/bookings-table.tsx');
  assert.equal((t.match(/alerteChangement\(r(, false)?\)/g) ?? []).length, 3);
});

test('réponses toutes prêtes : un clic écrit, rien ne part ; champs vidés et doublons retirés', () => {
  assert.equal(p.ajouterPhrase('', 'Merci !'), 'Merci !');
  assert.equal(p.ajouterPhrase('Bonjour,  ', 'Merci !'), 'Bonjour,\nMerci !');
  assert.deepEqual(p.phrasesPropres([' a ', '', 'a', 3, 'b']), ['a', 'b']);
  assert.deepEqual(p.phrasesPropres('x'), []);
  assert.equal(p.phrasesPropres(Array.from({ length: 40 }, (_, i) => `p${i}`)).length, p.PHRASES_MAX);
  for (const x of p.PHRASES_DEPART) assert.doesNotMatch(x, /\b(tu|ton|ta|tes)\b/i);
  assert.match(lire('src/components/bookings/bulles-reponses.tsx'), /onChoisir=\{\(p\) => setTexte\(\(t\) => ajouterPhrase\(t, p\)\)\}/);
  const act = lire('src/lib/bookings/reponses-pretes-actions.ts');
  assert.equal((act.match(/const profile = await getCurrentProfile\(\);\s+if \(!profile\) return/g) ?? []).length, 2);
});

test('itinéraire : Plans sur les appareils Apple, Google Maps ailleurs, adresse encodée', () => {
  assert.equal(lienItineraire(' 12 rue A & B,\n Lyon ', 'Mozilla/5.0 (iPhone; …)'), 'https://maps.apple.com/?q=12%20rue%20A%20%26%20B%2C%20Lyon');
  assert.equal(lienItineraire('Lyon', 'Android 15'), 'https://www.google.com/maps/search/?api=1&query=Lyon');
  assert.equal(lienItineraire('Lyon', null), 'https://www.google.com/maps/search/?api=1&query=Lyon');
});
