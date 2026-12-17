// Réponses à traiter en bulles au-dessus des cartes (Bookings) : rangement par personne, extrait, personne suivante.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { grouperReponses, texteSansCitation, extraitReponse, personneSuivante } from "../src/lib/bookings/reponses.ts";

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8");

test("les réponses sont rangées par personne, de la plus ancienne à la plus récente", () => {
  const groupes = grouperReponses([
    { messageId: "c", figurantId: "ana", sujet: null, corps: "troisième", recuLe: "2026-12-17T12:00:00Z" },
    { messageId: "a", figurantId: "ana", sujet: null, corps: "première", recuLe: "2026-12-17T08:00:00Z" },
    { messageId: "b", figurantId: "bob", sujet: null, corps: "seule", recuLe: "2026-12-17T09:00:00Z" },
  ]);
  assert.deepEqual([...groupes.keys()], ["ana", "bob"]);
  assert.deepEqual(groupes.get("ana").map((r) => r.corps), ["première", "troisième"]);
  assert.equal(groupes.get("bob").length, 1);
});

test("le message recopié par la messagerie sous la réponse n'est pas pris pour la réponse", () => {
  const mail = "Bonjour,\n\nBien reçu, merci !\n\nLe jeu. 17 déc. 2026 à 10:02, Booking <a@b.fr> a écrit :\n> Tu es convoqué·e le 26/02.\n> Merci de répondre.";
  assert.equal(texteSansCitation(mail), "Bonjour,\n\nBien reçu, merci !");
  assert.equal(texteSansCitation("OK pour moi\n\nEnvoyé de mon iPhone"), "OK pour moi");
  assert.equal(texteSansCitation("Oui\n-----Message d'origine-----\nDe : x"), "Oui");
  // Une phrase ordinaire qui contient « a écrit » n'est pas une citation.
  assert.equal(texteSansCitation("Ma sœur m'a écrit hier, je viens."), "Ma sœur m'a écrit hier, je viens.");
});

test("un message fait seulement d'une citation est gardé en entier plutôt que vidé", () => {
  assert.equal(texteSansCitation("> Tu es convoqué·e le 26/02."), "> Tu es convoqué·e le 26/02.");
});

test("l'extrait tient sur une ligne et se coupe à un mot près", () => {
  assert.equal(extraitReponse("Oui c'est bon\npour moi"), "Oui c'est bon pour moi");
  const long = extraitReponse("Bonjour, je vous confirme ma présence pour la journée du vingt-six février prochain, à huit heures précises devant la gare.", 60);
  assert.ok(long.endsWith("…"));
  assert.ok(long.length <= 61);
  assert.ok(!/\s…$/.test(long));
});

test("personne suivante : dans l'ordre des cartes, même quand on vient de marquer traitée la personne ouverte", () => {
  const ordre = ["ana", "bob", "cleo", "dan"];
  // Plus tard : bob reste dans la liste, on passe à la suivante.
  assert.equal(personneSuivante(ordre, new Set(["ana", "bob", "dan"]), "bob"), "dan");
  // Traité : bob vient de sortir de la liste, on continue après sa carte (et pas depuis le début).
  assert.equal(personneSuivante(ordre, new Set(["ana", "dan"]), "bob"), "dan");
  // Après la dernière carte, on repart du début.
  assert.equal(personneSuivante(ordre, new Set(["ana", "bob"]), "dan"), "ana");
  // « Les passer en revue » : la première carte qui a une réponse.
  assert.equal(personneSuivante(ordre, new Set(["cleo", "bob"]), null), "bob");
  // Plus personne d'autre.
  assert.equal(personneSuivante(ordre, new Set(["bob"]), "bob"), null);
  assert.equal(personneSuivante(ordre, new Set(), "bob"), null);
});

test("personne suivante : une personne hors de l'affichage (filtre, statut archivé) passe après les autres", () => {
  assert.equal(personneSuivante(["ana", "bob"], new Set(["zoe", "bob"]), "ana"), "bob");
  assert.equal(personneSuivante(["ana", "bob"], new Set(["zoe"]), "bob"), "zoe");
});

test("Bookings : plus de grande liste de réponses en haut de page, une bulle par carte et une fenêtre", () => {
  const table = lire("src/components/bookings/bookings-table.tsx");
  assert.ok(!/replies\.slice\(0, 5\)/.test(table), "la liste coupée à 5 a disparu");
  assert.ok(!/Voir les \$\{replies\.length\} réponses/.test(table));
  assert.match(table, /<BulleReponses/);
  assert.match(table, /<FenetreReponses/);
  assert.match(table, /Voir seulement ces profils/);
  // « Tout marquer traité » reste confirmé.
  assert.match(table, /async function clearReplies\(\) \{\s*if \(!\(await confirmer\(/);
});

test("la bulle dit ce qu'elle est sans compter sur la couleur, et la fenêtre propose statut, réponse et Traité", () => {
  const bulles = lire("src/components/bookings/bulles-reponses.tsx");
  assert.match(bulles, /aria-label=\{`\$\{reponses\.length > 1/);
  assert.match(bulles, /Semble positif/);
  assert.match(bulles, /Semble négatif/);
  assert.match(bulles, /<MenuStatut/);
  assert.match(bulles, /Envoyer ma réponse/);
  assert.match(bulles, /✓ Traité/);
  assert.ok(!/<select /.test(bulles));
});

test("la case « Répondu booking » est acceptée par le contrôle des modifications (elle était refusée)", () => {
  const garde = lire("src/lib/bookings/bulk-guard.ts");
  const editable = garde.slice(garde.indexOf("const editable"), garde.indexOf("]);", garde.indexOf("const editable")));
  assert.match(editable, /"reponse_booking"/);
  assert.match(garde, /field === "reponse_recue" \|\| field === "reponse_booking"\) valid = typeof v === "boolean"/);
});

test("la fenêtre montre la photo à côté du nom, ou les initiales s'il n'y en a pas", () => {
  const bulles = lire("src/components/bookings/bulles-reponses.tsx");
  assert.match(bulles, /titre=\{[\s\S]{0,200}\{photo \?\? \(/);
  assert.match(bulles, /initiales\(nom\)/);
});
