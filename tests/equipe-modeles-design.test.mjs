// Chantier design (10/12/2026) : pages Équipe et Modèles de messages en cartes, formulaires dans des fenêtres.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { regrouperEquipe, libelleSections } from '../src/lib/equipe/regrouper.ts';
import { filtrerModeles, messageLong } from '../src/lib/templates/recherche.ts';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('équipe : une carte par personne (cheffe d’abord, puis ordre alphabétique), ses projets regroupés et triés', () => {
  const presence = [
    { id: 'z', nom: 'Zoé MARTIN', email: 'z@x.fr', role: 'assistant', avatarUrl: null, online: true },
    { id: 'c', nom: 'Camille CHEFFE', email: 'c@x.fr', role: 'chef', avatarUrl: null, online: true },
    { id: 'a', nom: 'Alex DURAND', email: 'a@x.fr', role: 'assistant', avatarUrl: null, online: false },
  ];
  const invitations = [
    { id: 'i1', created_at: '2026-11-28T10:00:00Z', projets: { id: 'p2', nom: 'Série B' }, profiles: { id: 'a', email: 'a@x.fr', nom: 'Alex DURAND', sections_autorisees: ['/bookings'] } },
    { id: 'i2', created_at: '2026-12-01T10:00:00Z', projets: { id: 'p1', nom: 'Film A' }, profiles: { id: 'a', email: 'a@x.fr', nom: 'Alex DURAND', sections_autorisees: ['/bookings'] } },
    { id: 'i3', created_at: '2026-12-02T10:00:00Z', projets: null, profiles: { id: 'x', email: 'inconnue@x.fr', nom: null, sections_autorisees: null } },
    { id: 'i4', created_at: '2026-12-02T10:00:00Z', projets: { id: 'p1', nom: 'Film A' }, profiles: null },
  ];
  const equipe = regrouperEquipe(presence, invitations);
  assert.deepEqual(equipe.map((p) => p.id), ['c', 'a', 'x', 'z']);
  const alex = equipe[1];
  assert.deepEqual(alex.acces.map((a) => a.projetNom), ['Film A', 'Série B']);
  assert.deepEqual(alex.sections, ['/bookings']);
  assert.equal(equipe[0].acces.length, 0);
  assert.equal(equipe[2].acces[0].projetNom, 'Projet supprimé');
  assert.equal(equipe[3].sections, null);
});

test('équipe : libellé des sections en toutes lettres', () => {
  assert.equal(libelleSections(null, 12), 'Accès complet');
  assert.equal(libelleSections(new Array(12).fill('x'), 12), 'Accès complet');
  assert.equal(libelleSections(['/bookings'], 12), '1 section sur 12');
  assert.equal(libelleSections(['/bookings', '/casting'], 12), '2 sections sur 12');
  assert.equal(libelleSections([], 12), 'Aucune section');
});

test('équipe : invitation et sections dans une fenêtre, retrait confirmé, réglages des mails en tuiles', () => {
  const cartes = lire('src/components/equipe/equipe-cartes.tsx');
  assert.match(cartes, /<Modale\s+titre="Inviter un·e assistant·e"/);
  assert.match(cartes, /Confirmer le retrait/);
  assert.match(cartes, /aRetirer === a\.invitationId/);
  assert.match(cartes, /"● En ligne" : "Hors ligne"/);
  assert.match(cartes, /choix\.length >= APP_SECTIONS\.length \? null : choix/);
  const page = lire('src/app/equipe/page.tsx');
  assert.match(page, /profile\.role !== "chef"/);
  assert.match(page, /peutRevoquer=\{aAccesComplet\(profile\)\}/);
  assert.doesNotMatch(page, /<table/);
  const mails = lire('src/components/equipe/reglages-mails.tsx');
  assert.match(mails, /<MyEmailPanel gmailUser=\{gmailUser\} \/>/);
  assert.match(mails, /Pas réglée : boîte partagée/);
  // Le mot de passe d'application n'est jamais renvoyé à la page : seule l'adresse l'est.
  assert.doesNotMatch(page, /gmail_smtp_app_password/);
});

test('modèles : recherche sans accents sur nom, sujet et corps, ordre alphabétique, message long replié', () => {
  const m = [
    { nom: 'Relance', sujet: 'On attend ta réponse', corps: 'Bonjour {prenom}' },
    { nom: 'Annulation', sujet: 'Journée annulée', corps: 'Désolé·e…' },
    { nom: 'convocation', sujet: 'Demain', corps: 'Rendez-vous à 7 h' },
  ];
  assert.deepEqual(filtrerModeles(m, '').map((x) => x.nom), ['Annulation', 'convocation', 'Relance']);
  assert.deepEqual(filtrerModeles(m, 'annulee').map((x) => x.nom), ['Annulation']);
  assert.deepEqual(filtrerModeles(m, 'REPONSE prenom').map((x) => x.nom), ['Relance']);
  assert.deepEqual(filtrerModeles(m, 'introuvable'), []);
  assert.equal(messageLong('court'), false);
  assert.equal(messageLong('x'.repeat(400)), true);
  assert.equal(messageLong('a\nb\nc\nd\ne\nf\ng'), true);
});

test('modèles : création et modification dans une fenêtre, suppression confirmée, cartes sur deux colonnes', () => {
  const contenu = lire('src/components/templates/modeles-contenu.tsx');
  assert.match(contenu, /<Modale\s+titre="Nouveau modèle"/);
  assert.match(contenu, /aria-label="Chercher un modèle"/);
  const liste = lire('src/components/templates/templates-list.tsx');
  assert.match(liste, /Confirmer la suppression/);
  assert.match(liste, /<Modale titre=\{`Modifier « \$\{template\.nom\} »`\}/);
  assert.match(liste, /grid items-start gap-5 lg:grid-cols-2/);
  assert.match(liste, /line-clamp-5/);
  assert.doesNotMatch(lire('src/app/modeles/page.tsx'), /<TemplateForm/);
});
