// Onglet Messages : fenêtre « Écrire » avec aperçu, À REBOOKER parmi les destinataires, historique rangé par journée.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rangerHistorique } from "../src/lib/messages/historique.ts";
import { extraitReponse } from "../src/lib/bookings/reponses.ts";
import { variablesVides } from "../src/lib/messages/apercu.ts";
import { citationMail, identifiantMailValide, noteAutreAdresse, sujetDeReponse } from "../src/lib/email/reponse.ts";

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8");
const m = (id, sender, le, journee = null) => ({ id, sender, created_at: le, journee });

test("historique : la journée ouverte d'abord, puis les autres de la plus récente à la plus ancienne, puis hors journée", () => {
  const groupes = rangerHistorique(
    [
      m("a", "staff", "2026-12-01T10:00:00Z", "2027-02-24"),
      m("b", "staff", "2026-12-02T10:00:00Z", "2027-02-26"),
      m("c", "staff", "2026-12-03T10:00:00Z", null),
      m("d", "staff", "2026-12-04T10:00:00Z", "2027-03-02"),
    ],
    "2027-02-26"
  );
  assert.deepEqual(groupes.map((g) => g.journee), ["2027-02-26", "2027-03-02", "2027-02-24", null]);
  assert.deepEqual(groupes.map((g) => g.ici), [true, false, false, false]);
});

test("historique : une réponse se range sous le dernier message envoyé, le fil le plus récent en haut", () => {
  const [g] = rangerHistorique(
    [
      m("conv", "staff", "2026-12-10T08:00:00Z", "2027-02-26"),
      m("rep1", "figurant", "2026-12-10T09:00:00Z"),
      m("info", "staff", "2026-12-12T08:00:00Z", "2027-02-26"),
      m("rep2", "figurant", "2026-12-12T09:00:00Z"),
      m("rep3", "figurant", "2026-12-12T10:00:00Z"),
    ],
    "2027-02-26"
  );
  assert.deepEqual(g.fils.map((f) => f.message.id), ["info", "conv"]);
  assert.deepEqual(g.fils[0].reponses.map((r) => r.id), ["rep2", "rep3"]);
  assert.deepEqual(g.fils[1].reponses.map((r) => r.id), ["rep1"]);
});

test("historique : un message reçu avant tout envoi garde sa place, sans message de l'équipe", () => {
  const groupes = rangerHistorique([m("seul", "figurant", "2026-12-10T09:00:00Z")], "2027-02-26");
  assert.equal(groupes.length, 1);
  assert.equal(groupes[0].journee, null);
  assert.equal(groupes[0].fils[0].message, null);
  assert.deepEqual(groupes[0].fils[0].reponses.map((r) => r.id), ["seul"]);
});

test("historique : le mail d'un message d'info reprend son nom, la relance est signalée", () => {
  const envois = [{ titre: "Parking", envoyeLe: "2026-12-10T08:00:05Z", relanceLe: "2026-12-11T08:00:02Z" }];
  const [g] = rangerHistorique(
    [
      m("envoi", "staff", "2026-12-10T08:00:00Z", "2027-02-26"),
      m("relance", "staff", "2026-12-11T08:00:00Z", "2027-02-26"),
      m("autre", "staff", "2026-12-12T08:00:00Z", "2027-02-26"),
    ],
    "2027-02-26",
    envois
  );
  const par = Object.fromEntries(g.fils.map((f) => [f.message.id, f]));
  assert.equal(par.envoi.titreEnvoi, "Parking");
  assert.equal(par.envoi.relance, false);
  assert.equal(par.relance.titreEnvoi, "Parking");
  assert.equal(par.relance.relance, true);
  assert.equal(par.autre.titreEnvoi, null);
});

test("historique : un message d'info se reconnaît d'abord à son texte, même si l'envoi a échoué (pas d'heure d'envoi)", () => {
  const envois = [
    { titre: "Parking", envoyeLe: null, relanceLe: null, texte: "Bonjour Ana,\n\nLe parking est derrière la gare." },
    { titre: "Horaire avancé", envoyeLe: null, relanceLe: null, texte: "Bonjour Ana,\n\nRendez-vous à 7h." },
  ];
  const avec = (id, le, corps) => ({ ...m(id, "staff", le, "2027-02-26"), corps });
  const [g] = rangerHistorique(
    [
      avec("p", "2026-12-10T08:00:00Z", "Bonjour Ana,\n\nLe parking est derrière la gare.\n\n👍 Merci de confirmer la bonne réception en un clic : https://x/recu/abc"),
      avec("h", "2026-12-10T08:00:30Z", "Bonjour Ana,\n\nRendez-vous à 7h."),
      avec("libre", "2026-12-10T08:01:00Z", "Oui, il y a un parking gratuit."),
    ],
    "2027-02-26",
    envois
  );
  const par = Object.fromEntries(g.fils.map((f) => [f.message.id, f.titreEnvoi]));
  assert.deepEqual(par, { p: "Parking", h: "Horaire avancé", libre: null });
});

test("la page de la journée donne à chaque message la date de son booking", () => {
  const page = lire("src/app/bookings/documents/page.tsx");
  assert.match(page, /\.select\("id, figurant_id, booking_id, sender, categorie/);
  assert.match(page, /journee: booking_id \? \(dateParBooking\.get\(booking_id\) \?\? null\) : null/);
});

test("Écrire : une grande fenêtre qui garde le brouillon, avec l'aperçu pour une personne choisie", () => {
  const messages = lire("src/components/messages/messages-journee.tsx");
  const ecrire = messages.slice(messages.indexOf("function Ecrire("), messages.indexOf("function SuiviEnvoi("));
  assert.match(ecrire, /<Modale[\s\S]{0,400}masquee=\{!ouverte\}[\s\S]{0,80}tresLarge/);
  assert.match(ecrire, /Aperçu pour/);
  // L'aperçu passe par la même fonction que l'envoi : ce qu'on lit est ce qui part.
  assert.match(ecrire, /texteFinal\(corps, apercu, journeeLieu, avecAccuse, "\(son lien personnel\)"\)/);
  assert.match(ecrire, /substituteTokens\(sujet, rowTokens\(apercu, journeeLieu\)\)/);
  // Les personnes sans contact sont nommées avant l'envoi.
  assert.match(ecrire, /ne recevra rien/);
  // L'envoi garde son étape de confirmation.
  assert.match(ecrire, /onClick=\{\(\) => setEtape\("confirmer"\)\}/);
  assert.match(ecrire, /onClick=\{confirmerMail\}/);
  // Le panneau de droite n'a plus de champ de saisie : deux boutons ouvrent la fenêtre.
  const panneau = messages.slice(messages.indexOf("function Panneau("), messages.indexOf("function Ecrire("));
  assert.doesNotMatch(panneau, /<Ecrire/);
  assert.match(panneau, /onEcrire\("email"\)/);
  assert.match(panneau, /onEcrire\("texto"\)/);
});

test("les À REBOOKER sont dans l'onglet Messages (il faut pouvoir les prévenir), pas les annulé·es ni les indisponibles", () => {
  const messages = lire("src/components/messages/messages-journee.tsx");
  assert.match(messages, /const EXCLUS = new Set\(\["annulé", "indisponible"\]\);/);
});

test("fiche d'un profil : l'historique est rangé par journée, plus un seul fil", () => {
  const messages = lire("src/components/messages/messages-journee.tsx");
  const fiche = messages.slice(messages.indexOf("function FicheProfil("));
  assert.match(fiche, /rangerHistorique\(/);
  assert.match(fiche, /📅 Cette journée/);
  assert.match(fiche, /📅 Journée du/);
  assert.doesNotMatch(fiche, />Conversation</);
});

test("aperçu : une variable utilisée mais vide est signalée avant l'envoi, avec le nombre de personnes", () => {
  const jetons = [
    { prenom: "Ana", lieu: "", cachet: "105" },
    { prenom: "Bob", lieu: "  ", cachet: "" },
  ];
  assert.deepEqual(variablesVides("Bonjour {prenom}, rendez-vous {lieu}. Cachet : {cachet}", jetons), [
    { variable: "lieu", nb: 2 },
    { variable: "cachet", nb: 1 },
  ]);
  // Variable non utilisée dans le texte, ou mot entre accolades inconnu : rien à signaler.
  assert.deepEqual(variablesVides("Bonjour {prenom} {truc}", jetons), []);
  assert.match(lire("src/components/messages/messages-journee.tsx"), /variablesVides\(/);
});

test("répondre à un mail : même objet (Re:), identifiant de mail vérifié, son message recopié dessous", () => {
  assert.equal(sujetDeReponse("Convocation du 26/02", "x"), "Re: Convocation du 26/02");
  assert.equal(sujetDeReponse("RE : Convocation", "x"), "RE : Convocation");
  assert.equal(sujetDeReponse(null, "Booking Extras"), "Booking Extras");
  assert.equal(sujetDeReponse("Ligne\r\nBcc: x@y.fr", "x"), "Re: Ligne Bcc: x@y.fr");
  assert.equal(identifiantMailValide("<CAB12@mail.gmail.com>"), true);
  assert.equal(identifiantMailValide("boite@x.fr:12:34"), false);
  assert.equal(identifiantMailValide("<a@b>\r\nBcc: z@z.fr"), false);
  assert.equal(identifiantMailValide(null), false);
  const c = citationMail("Bonjour,\n\nBien reçu !", "Ana LIMA", "2026-12-18T09:05:00Z");
  assert.match(c, /^Le 18\/12\/2026 à 10:05, Ana LIMA a écrit :/);
  assert.match(c, /\n> Bonjour,\n>\n> Bien reçu !$/);
});

test("répondre à un mail : branché sur l'envoi et sur les deux fenêtres de réponse", () => {
  const envoi = lire("src/lib/email/send.ts");
  assert.match(envoi, /inReplyTo: options\.inReplyTo, references: \[options\.inReplyTo\]/);
  assert.match(envoi, /BOOKING_MAIL_SEULEMENT_A/);
  const messaging = lire("src/lib/candidats/messaging.ts");
  assert.match(messaging, /recu\.figurant_id === params\.figurantId && recu\.sender === "figurant"/);
  assert.match(messaging, /inReplyTo: mailRecu\?\.id/);
  for (const f of ["src/components/bookings/bookings-table.tsx", "src/components/messages/messages-journee.tsx"]) {
    assert.match(lire(f), /find\(\(x\) => x\.parMail\)/);
  }
  assert.match(lire("src/components/messages/messages-journee.tsx"), /dernierMailRecu\?\.id \?\? null/);
});

test("réponse depuis une autre adresse : rattachée grâce à l'identifiant du mail parti du site, adresse signalée", () => {
  const messaging = lire("src/lib/candidats/messaging.ts");
  assert.match(messaging, /mail_message_id: idMail/);
  assert.match(messaging, /messageId: idMail \?\? undefined/);
  assert.match(lire("src/lib/email/send.ts"), /messageId: options\.messageId/);
  const releve = lire("src/lib/email/releve.ts");
  assert.match(releve, /\.eq\("mail_message_id", enReponseA\)\s*\.eq\("sender", "staff"\)\s*\.in\("projet_id", boite\.projetIds\)/);
  assert.equal(identifiantMailValide(`<${"0".repeat(8)}-aaaa-bbbb-cccc-${"1".repeat(12)}@bookingextras.fr>`), true);
  assert.match(noteAutreAdresse("autre@exemple.fr"), /autre adresse : autre@exemple\.fr$/);
});

test("les notes du site (autre adresse, expéditeur non vérifié) ne sont ni dans la citation ni dans la bulle", () => {
  const corps = `${noteAutreAdresse("autre@exemple.fr")}\n\nC'est bien reçu !`;
  assert.equal(citationMail(corps, "Ana LIMA", "2026-12-18T09:05:00Z").split("\n").slice(1).join("\n"), "> C'est bien reçu !");
  assert.equal(extraitReponse(corps), "C'est bien reçu !");
  assert.equal(extraitReponse("⚠️ Expéditeur non vérifié : ce mail… Vérifie.\n\nOui je viens"), "Oui je viens");
});
