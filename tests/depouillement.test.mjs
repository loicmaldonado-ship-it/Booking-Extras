// 17/12/2026 — Loïc : « des outils à intégrer au site pour mettre des docs comme scénarios et dépouillement, et que ça
// fasse ce qu'on vient de faire ». Import d'un dépouillement en PDF dans Bookings : le document est lu dans le
// navigateur, le site montre les journées de figuration (besoins par fonction) et les dates de tournage des fiches du
// Casting, et n'écrit qu'après validation. Le document d'essai ci-dessous est inventé.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cleFonction,
  dateDeJour,
  decouperNomSite,
  episodesDuProjet,
  fonctionAuSingulier,
  lireDepouillement,
  periode,
  preparerImport,
  nomDoublure,
} from "../src/lib/bookings/depouillement.ts";

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8");

// Construit une page : chaque ligne est [x, texte], posée de haut en bas (10 points d'écart, ou l'écart donné).
function page(lignes) {
  let y = 800;
  return lignes.map(([x, t, saut = 10]) => {
    y -= saut;
    return { x, y, t, h: 7 };
  });
}
const G = 25; // marge (dates)
const R = 241; // colonne des rôles et des silhouettes
const F = 398; // colonne des figurants

const DOCUMENT = [
  page([
    [200, "LA GRANDE VADROUILLE BIS"],
    [G, "Issu du PDT 2 - 03/01/27"],
    [520, "date: 03/01/2027", 0],
    [G, "lun. 1/03/2027 - 1er jour de tournage", 30],
    [520, "Figurants: 0", 0],
    [R, "Rôles: 1 - ALICE, 2 - BOB"],
    [G, "lun. 1/03/2027 - Fin 1er jour de tournage", 20],
    [G, "mar. 2/03/2027 - 2ème jour de tournage"],
    [520, "Figurants: 14", 0],
    [230, "*** LE MARCHÉ ***"],
    [R, "Rôles: 1 - ALICE, 7 - MARCHANDE DE"],
    [R, "FLEURS, 8 - HABITUÉ 1, 9 - HABITUÉ 2"],
    [R, "Silhouettes:"],
    [R, "PASSANTE"],
    [R, "VIEIL HOMME"],
    [F, "8 Figurants:", -20],
    [F, "5xBadauds"],
    [F, "2xJournalistes"],
    [F, "Livreur"],
    // un titre centré, puis une deuxième séquence le même jour
    [230, "DEPLACEMENT", 30],
    [R, "Rôles: 1 - ALICE"],
    [F, "9 Figurants:"],
    [F, "3xBadauds"],
    [F, "4xClients café"],
    [F, "2xJournaliste"],
    [G, "mar. 2/03/2027 - Fin 2ème jour de tournage", 20],
    [G, "mer. 3/03/2027 - Jour Off"],
  ]),
  page([
    [G, "jeu. 4/03/2027 - 3ème jour de tournage"],
    [520, "Figurants: 3", 0],
    [230, "*** LA GARE ***"],
    [R, "Rôles: 2 - BOB, 12 - HABITUÉ 1"],
    [R, "Silhouettes:"],
    [R, "CONTRÔLEUR"],
    [F, "4 Figurants:", -10],
    [F, "3xVoyageurs"],
    // trop loin sous la liste : ce n'est plus elle
    [F, "Note de régie", 60],
  ]),
];

test("un jour de tournage est une ligne qui commence par une date", () => {
  assert.equal(dateDeJour("lun. 15/02/2027 - 1er jour de tournage"), "2027-02-15");
  assert.equal(dateDeJour("15/02/27"), "2027-02-15");
  assert.equal(dateDeJour("Lundi 15 février 2027"), "2027-02-15");
  assert.equal(dateDeJour("1er mars 2027 - Jour 12"), "2027-03-01");
  // l'en-tête du document n'est pas un jour de tournage
  assert.equal(dateDeJour("Issu du PDT 4 - 15/12/26"), null);
  assert.equal(dateDeJour("date: 15/12/2026"), null);
  assert.equal(dateDeJour("31/02/2027"), null);
  assert.equal(dateDeJour("PLATEAU JT 20H"), null);
});

test("fonctions : au singulier, et deux écritures d'une même fonction ont la même clé", () => {
  assert.equal(fonctionAuSingulier("Badauds"), "Badaud");
  assert.equal(fonctionAuSingulier("Hommes masqués"), "Homme masqué");
  assert.equal(fonctionAuSingulier("Clients café village"), "Client café village");
  assert.equal(fonctionAuSingulier("CRS"), "CRS");
  assert.equal(fonctionAuSingulier("Fils de Samuel"), "Fils de Samuel");
  assert.equal(cleFonction("Journalistes"), cleFonction("Journaliste"));
  assert.equal(cleFonction("Voitures avec chauffeurs"), cleFonction("Voiture avec chauffeur"));
  assert.equal(cleFonction("Maquileuse plateau"), cleFonction("Maquilleuse plateau"));
  assert.equal(cleFonction("Influenceuse célébre"), cleFonction("Influenceuse célèbre"));
  // le genre reste distinct : ce ne sont pas les mêmes personnes
  assert.notEqual(cleFonction("Passant"), cleFonction("Passante"));
});

const dep = lireDepouillement(DOCUMENT, { episodes: ["Le Marché", "La Gare"] });

test("lecture : par fonction, le plus grand nombre demandé dans une séquence du jour (pas la somme)", () => {
  assert.deepEqual(dep.jours.map((j) => j.date), ["2027-03-01", "2027-03-02", "2027-03-03", "2027-03-04"]);
  const j2 = dep.jours[1];
  assert.equal(j2.totalAnnonce, 14);
  assert.deepEqual(
    Object.fromEntries(j2.besoins.map((b) => [b.fonction, b.quantite])),
    { Badaud: 5, Journaliste: 2, Livreur: 1, "Client café": 4 }
  );
  // « Journalistes » et « Journaliste » : une seule fonction, comptée une fois → 12, là où le document annonce 14
  assert.equal(j2.besoins.reduce((s, b) => s + b.quantite, 0), 12);
  assert.deepEqual(dep.jours[0].besoins, []);
  assert.deepEqual(dep.jours[2].besoins, []);
});

test("lecture : une liste s'arrête quand le texte n'est plus juste en dessous, et l'écart avec l'annonce est signalé", () => {
  assert.deepEqual(dep.jours[3].besoins, [{ fonction: "Voyageur", quantite: 3 }]);
  assert.equal(dep.avertissements.length, 1);
  assert.match(dep.avertissements[0], /04\/03\/2027.*annonce 4.*compte 3/);
});

test("lecture : rôles (nom coupé sur deux lignes, numéro), silhouettes, jours et épisode", () => {
  const parCle = Object.fromEntries(dep.lignes.map((l) => [l.cle, l]));
  assert.deepEqual(parCle["r:1"].jours, ["2027-03-01", "2027-03-02"]);
  assert.equal(parCle["r:7"].nom, "MARCHANDE DE FLEURS");
  assert.deepEqual(parCle["r:8"], { cle: "r:8", nom: "HABITUÉ 1", numero: 8, type: "role", jours: ["2027-03-02"], episodes: ["Le Marché"] });
  assert.deepEqual(parCle["r:12"].episodes, ["La Gare"]);
  assert.deepEqual(parCle["s:passante"].jours, ["2027-03-02"]);
  assert.equal(parCle["s:controleur"].type, "silhouette");
  // un titre centré (« DEPLACEMENT ») n'est ni un rôle ni une silhouette
  assert.ok(!dep.lignes.some((l) => /deplacement/i.test(l.nom)));
  assert.deepEqual(periode(["2027-03-04", "2027-03-01"]), { debut: "2027-03-01", fin: "2027-03-04" });
  assert.deepEqual(periode(["2027-03-04"]), { debut: "2027-03-04", fin: null });
});

const role = (id, nom, categorie = "role", debut = null, fin = null) => ({ id, nom, categorie, date_tournage: debut, date_tournage_fin: fin });

test("comparaison : journée nouvelle, déjà à jour, ou modifiée ; rien n'est retiré", () => {
  const etat = {
    fonctions: ["Badaud", "Journaliste", "Voyageuse"],
    journees: [
      // le 2 : Badaud passe de 3 à 5, « Cascadeur » n'est plus demandé
      { date: "2027-03-02", total_requis: 10, besoins: [{ fonction: "Badaud", quantite: 3 }, { fonction: "Journaliste", quantite: 2 }, { fonction: "Cascadeur", quantite: 5 }] },
      // le 3 : des besoins sur le site, plus de figuration dans le document
      { date: "2027-03-03", total_requis: 4, besoins: [{ fonction: "Badaud", quantite: 4 }] },
      // le 4 : pareil, à l'accord près (« Voyageuse » sur le site, « Voyageurs » dans le document)
      { date: "2027-03-04", total_requis: 3, besoins: [{ fonction: "Voyageur", quantite: 3 }] },
    ],
    roles: [],
  };
  const plan = preparerImport(dep, etat);
  assert.deepEqual(plan.journees.map((j) => [j.date, j.etat]), [["2027-03-02", "changee"], ["2027-03-04", "identique"]]);
  const j2 = plan.journees[0];
  assert.deepEqual(j2.besoins.find((b) => b.fonction === "Badaud"), { fonction: "Badaud", quantite: 5, avant: 3 });
  assert.equal(j2.besoins.find((b) => b.fonction === "Journaliste").avant, 2);
  assert.equal(j2.besoins.find((b) => b.fonction === "Livreur").avant, null);
  assert.deepEqual(j2.disparus, [{ fonction: "Cascadeur", quantite: 5 }]);
  assert.deepEqual(plan.journeesAbsentes, ["2027-03-03"]);

  const vide = preparerImport(dep, { fonctions: ["badaud"], journees: [{ date: "2027-03-02", total_requis: null, besoins: [] }], roles: [] });
  assert.deepEqual(vide.journees.map((j) => j.etat), ["nouvelle", "nouvelle"]);
  // l'orthographe déjà enregistrée dans le projet est reprise
  assert.ok(vide.journees[0].besoins.some((b) => b.fonction === "badaud" && b.quantite === 5));
});

test("journées inversées dans le nouveau plan de travail : signalé, et les profils déjà bookés sont comptés", () => {
  // Sur le site, le 2 et le 4 portent chacun les besoins que le document prévoit maintenant pour l'autre.
  const plan = preparerImport(dep, {
    fonctions: [],
    journees: [
      { date: "2027-03-02", total_requis: 3, besoins: [{ fonction: "Voyageur", quantite: 3 }], profils: 3 },
      { date: "2027-03-04", total_requis: 12, profils: 0, besoins: [{ fonction: "Badaud", quantite: 5 }, { fonction: "Journaliste", quantite: 2 }, { fonction: "Livreur", quantite: 1 }, { fonction: "Client café", quantite: 4 }] },
    ],
    roles: [],
  });
  assert.deepEqual(plan.journees.map((j) => [j.date, j.etat, j.profils, j.deplaceeVers]), [
    ["2027-03-02", "changee", 3, "2027-03-04"],
    ["2027-03-04", "changee", 0, "2027-03-02"],
  ]);
  const actions = lire("src/lib/bookings/depouillement-actions.ts");
  assert.match(actions, /\.neq\("statut", "annulé"\)/);
  const fenetre = lire("src/components/bookings/import-depouillement.tsx");
  assert.match(fenetre, /seuls les besoins changent/);
  assert.match(fenetre, /Nouvelle journée PDT/);
});

test("fiches du Casting : épisode, nom entre parenthèses, plusieurs personnes", () => {
  assert.deepEqual(decouperNomSite("Le Marché · Habitués du café (2)"), { episode: "Le Marché", coeur: "Habitués du café", parentheses: " ", plusieurs: true });
  assert.equal(decouperNomSite("Le Marché · Ado SEQ 6").coeur, "Ado");
  assert.deepEqual(episodesDuProjet(["Le Marché · Passante", "La Gare · Contrôleur", "Sommelier"]), ["Le Marché", "La Gare"]);
});

test("correspondances : sûres quand le nom est le même, simples pistes sinon, jamais sur un seul numéro", () => {
  const plan = preparerImport(dep, {
    fonctions: [],
    journees: [],
    roles: [
      role("a", "Le Marché · Marchande de fleurs"),
      role("b", "Le Marché · Passante", "silhouette"),
      role("c", "La Gare · Habitué 1"),
      role("d", "Le Marché · Habitué 1"),
      role("e", "Le Marché · Enfant 1"),
      role("f", "La Gare · Contrôleur", "silhouette", "2027-03-04"),
      role("g", "Le Marché · Habitués (2)"),
      role("h", "Le Marché · Un monsieur âgé", "silhouette"),
      role("i", "Voix du répondeur"),
    ],
  });
  const p = Object.fromEntries(plan.roles.map((r) => [r.id, r]));
  assert.deepEqual([p.a.propose, p.a.sur], ["r:7", true]);
  assert.deepEqual([p.b.propose, p.b.sur], ["s:passante", true]);
  // deux « Habitué 1 » dans le document : l'épisode départage
  assert.deepEqual([p.c.propose, p.c.sur], ["r:12", true]);
  assert.deepEqual([p.d.propose, p.d.sur], ["r:8", true]);
  // « Enfant 1 » n'a que le numéro en commun avec « Habitué 1 » : aucune piste
  assert.equal(p.e.propose, null);
  assert.deepEqual([p.f.propose, p.f.sur, p.f.avant], ["s:controleur", true, { debut: "2027-03-04", fin: null }]);
  // une fiche « (2) » : l'ensemble « HABITUÉ (les 2) » du même épisode
  const ensemble = plan.candidats.find((c) => c.cle === p.g.propose);
  assert.match(ensemble.libelle, /^HABITUÉ \(les \d\)$/);
  assert.equal(p.h.sur, false);
  assert.equal(p.i.propose, null);
  // une ligne du document ne sert pas deux fois de correspondance sûre
  const sures = plan.roles.filter((r) => r.sur).map((r) => r.propose);
  assert.equal(new Set(sures).size, sures.length);
});

test("le serveur vérifie l'accès au projet, valide tout, et n'efface jamais rien", () => {
  const actions = lire("src/lib/bookings/depouillement-actions.ts");
  assert.match(actions, /^"use server";/);
  assert.equal((actions.match(/await checkProjetAccess\(projetId\)/g) ?? []).length, 2);
  assert.ok(!/\.delete\(/.test(actions), "l'import ne supprime rien");
  assert.match(actions, /isValidBookingDate\(j\.date\)/);
  assert.match(actions, /Number\.isInteger\(b\.quantite\)/);
  // une fiche d'un autre projet est refusée
  assert.match(actions, /n'appartient pas à ce projet/);
  assert.match(actions, /\.eq\("id", r\.id\)\.eq\("projet_id", projetId\)/);
  // l'accès est vérifié avant la première écriture
  assert.ok(actions.indexOf("await checkProjetAccess(projetId)", actions.indexOf("export async function appliquerDepouillement")) < actions.indexOf(".upsert("));
});

test("la fenêtre : PDF lu dans le navigateur, rien d'écrit avant « Appliquer », pistes non cochées", () => {
  const fenetre = lire("src/components/bookings/import-depouillement.tsx");
  assert.match(fenetre, /import\("pdfjs-dist"\)/);
  assert.match(fenetre, /getTextContent\(\)/);
  // le document ne part pas sur le site : ni dépôt dans le stockage, ni envoi du fichier à une action
  assert.ok(!/storage|upload|FormData/i.test(fenetre.replace(/\/\/.*$/gm, "")));
  assert.equal((fenetre.match(/appliquerDepouillement\(/g) ?? []).length, 1);
  assert.match(fenetre, /Tu vas \$\{/);
  assert.match(fenetre, /if \(!r\.sur \|\| !r\.propose\) return false;/);
  assert.match(fenetre, /<MenuChoix/);
  assert.ok(!/<select\b/.test(fenetre), "pas de menu natif");
  assert.match(fenetre, /image scannée/);
  assert.match(lire("src/components/bookings/calendrier-journees.tsx"), /<ImportDepouillement projetId=\{projetId\} \/>/);
});

test("le guide explique l'import", () => {
  const aide = lire("src/app/aide/page.tsx");
  assert.match(aide, /📄 Importer un dépouillement \(PDF\)/);
  assert.match(aide, /Rien n&apos;est jamais effacé/);
});

// 19/12/2026 — deuxième format, envoyé par Loïc : « JOUR 1 - MERCREDI 15 MAI 2024 - SUD », titres de section seuls
// (FIGURATION / SILHOUETTES / DOUBLURES), lignes « 2x Nom ». Les bandeaux de jour sont écrits après le reste dans le
// fichier : la page se lit dans l'ordre des positions. Document d'essai inventé.
test("format « JOUR N - date » : sections sans « : », lignes « Nx », décor gardé, doublures, nombre inconnu", () => {
  const X = 173;
  const morceaux = [
    { x: X, y: 790, t: "FIGURATION", h: 2 },
    { x: X, y: 787, t: "2x Mariage serveurs", h: 2 },
    { x: X, y: 784, t: "SILHOUETTES", h: 2 },
    { x: X, y: 781, t: "1x DJ Mariage", h: 2 },
    { x: X, y: 775, t: "FIGURATION", h: 2 },
    { x: X, y: 772, t: "8x Paris - Passants parc", h: 2 },
    { x: X, y: 769, t: "??x Italie - Touristes bus", h: 2 },
    { x: X, y: 766, t: "DOUBLURE CONDUITE COMÉDIENS TBC", h: 2 },
    { x: X, y: 763, t: "2x qui pourquoi ?", h: 2 },
    { x: X, y: 760, t: "1x Doublure Cupidon", h: 2 },
    { x: X, y: 754, t: "X", h: 2 },
    // bandeaux de jour, en fin de fichier
    { x: X, y: 793, t: "JOUR 1 - MERCREDI 15 MAI 2024 - SUD", h: 2 },
    { x: X, y: 778, t: "JOUR 2 - JEUDI 16 MAI 2024 - SUD", h: 2 },
    { x: X, y: 757, t: "JOUR X - VENDREDI 17 MAI 2024- SUD", h: 2 },
  ];
  const d = lireDepouillement([morceaux]);
  assert.deepEqual(d.jours.map((j) => j.date), ["2024-05-15", "2024-05-16", "2024-05-17"]);
  assert.deepEqual(d.jours[0].besoins, [{ fonction: "Mariage serveur", quantite: 2 }]);
  assert.deepEqual(d.jours[1].besoins, [
    { fonction: "Paris - Passant parc", quantite: 8 },
    { fonction: "Doublure conduite comédiens", quantite: 2 },
    { fonction: "Doublure Cupidon", quantite: 1 },
  ]);
  assert.deepEqual(d.jours[2].besoins, []);
  assert.deepEqual(d.lignes.map((l) => [l.type, l.nom, l.jours]), [
    ["silhouette", "DJ Mariage", ["2024-05-15"]],
    ["doublure", "Doublure conduite comédiens", ["2024-05-16"]],
    ["doublure", "Doublure Cupidon", ["2024-05-16"]],
  ]);
  assert.deepEqual(d.avertissements, ["Le 16/05/2024, « Italie - Touristes bus » n'a pas encore de nombre : ligne laissée de côté."]);
  assert.equal(dateDeJour("JOUR 12 - MERCREDI 29 MAI 2024 - SUD"), "2024-05-29");
  assert.equal(fonctionAuSingulier("Paradis - Anges gardiens"), "Paradis - Ange gardien");
});

// 19/12/2026 — troisième format : tableau « Extra's breakdown » en anglais (colonnes DATE, SI, FE, EXTRA,
// DESCRIPTION). SI = doublures lumière (« Stand IN Cast #4 »), FE = silhouettes, EXTRA = figuration ; entre crochets,
// des personnes déjà comptées plus tôt dans la journée. Document d'essai inventé.
test("tableau « Extra's breakdown » : colonnes SI / FE / EXTRA, crochets, jour annulé, total contrôlé", () => {
  const L = (x, y, t) => ({ x, y, t, h: 5 });
  const page1 = [
    L(700, 575, "02/01/2027 10:00"),
    L(83, 532, "DATE"), L(411, 532, "SI"), L(429, 532, "FE"), L(444, 532, "EXTRA"), L(548, 532, "DESCRIPTION"),
    L(21, 511, "1"), L(81, 511, "18-févr"),
    L(412, 502, "2"), L(469, 502, "Stand IN Cast #4, Stand IN Cast #24"),
    L(432, 490, "1"), L(469, 490, "1 x Security guy by the door"),
    L(452, 478, "21"), L(469, 478, "18 x Parisian Passers by, 3 x Couples kissing, hugging"),
    L(411, 456, "[1]"), L(469, 456, "[Stand IN Cast #4]"),
    L(452, 447, "12"), L(469, 447, "(10 x Café patrons, [18 x Parisian Passers by]"), L(579, 447, "+ 2x Waiters TBC"),
    L(449, 437, "[100]"), L(469, 437, "100 x Parisian Passers by"),
    L(412, 360, "2"), L(431, 360, "1"), L(452, 360, "33"),
    L(21, 352, "2"), L(81, 352, "19-févr"), L(145, 352, "SHOOTING DAY CANCELLED TBC"),
    L(452, 343, "5"), L(469, 343, "5 x Tourists"),
  ];
  const d = lireDepouillement([page1]);
  assert.deepEqual(d.jours.map((j) => j.date), ["2027-02-18", "2027-02-19"]);
  assert.equal(d.jours[0].totalAnnonce, 33);
  assert.deepEqual(d.jours[0].besoins, [
    { fonction: "Stand-in Cast #4", quantite: 1 },
    { fonction: "Stand-in Cast #24", quantite: 1 },
    { fonction: "Parisian Passers by", quantite: 18 },
    { fonction: "Couple kissing, hugging", quantite: 3 },
    { fonction: "Café patron", quantite: 10 },
    { fonction: "Waiter", quantite: 2 },
  ]);
  assert.deepEqual(d.jours[1].besoins, []);
  assert.deepEqual(d.lignes.map((l) => [l.type, l.nom, l.jours]), [["silhouette", "Security guy by the door", ["2027-02-18"]]]);
  assert.deepEqual(d.avertissements, ["Le 19/02/2027 est noté annulé dans le document : rien n'est proposé pour ce jour."]);
});

// 19/12/2026 — HG, PDT 4 du 18/12 : les accents sont des morceaux à part (« R | ô | les »), le jour s'écrit
// « 1er jour de tournage: lun. 15/02/2027 », et chaque séquence a sa liste « Doublures: ». Loïc : « ajoute les
// doublures dans casting et besoin journée tournage booking ». Document d'essai inventé.
test("doublures : lettres recollées, « Nème jour de tournage », fiche au Casting + besoin de la journée", () => {
  const M = (x, y, t, w) => ({ x, y, t, h: 7.9, w });
  const page1 = [
    M(137.2, 632.6, "1er jour de tournage: lun. 15/02/2027 - Pages: 4 1/8", 216.2),
    M(513.1, 632.6, "Figurants: 2", 47.6),
    M(201, 652, "EPISODE - GABRIEL", 88.6),
    M(432.4, 620, "2 Figurants:", 46.7),
    M(432.4, 611, "2xPassants", 40),
    M(432.4, 584.3, "Doublures:", 42.2),
    M(476.8, 584.3, "Doublure GABRIEL,", 69.3),
    M(432.4, 575, "JULES - Doublure", 60),
    M(125.7, 564.6, "R", 5.7),
    M(131.4, 564.6, "ô", 4.2),
    M(135.7, 564.6, "les: 1 - GABRIEL, 2 - OLIVIER", 120),
    M(125.7, 555, "Costumes: Blousons Olivier", 100),
    M(125.7, 545.9, "Fu Panda", 34.7),
    M(137.2, 520, "2", 4.5),
    M(141.7, 520, "è", 4.5),
    M(146.2, 520, "me jour de tournage: mar. 16/02/2027 - Pages: 2", 180),
    M(432.4, 500, "Doublures:", 42.2),
    M(476.8, 500, "Doublue GABRIEL", 69.3),
    M(432.4, 480, "2 Silhouettes:", 50),
    M(484.6, 480, "MÈRE DE FAMILLE", 60),
    M(432.4, 470.5, "NOIRE , PÈRE DE FAMILLE NOIR", 100),
  ];
  const d = lireDepouillement([page1]);
  assert.deepEqual(d.jours.map((j) => [j.date, j.besoins]), [
    ["2027-02-15", [{ fonction: "Passant", quantite: 2 }, { fonction: "Doublure Gabriel", quantite: 1 }, { fonction: "Doublure Jules", quantite: 1 }]],
    ["2027-02-16", [{ fonction: "Doublure Gabriel", quantite: 1 }]],
  ]);
  assert.deepEqual(
    d.lignes.map((l) => [l.type, l.nom, l.jours.join(" ")]),
    [
      ["role", "GABRIEL", "2027-02-15"],
      ["role", "OLIVIER", "2027-02-15"],
      ["silhouette", "MÈRE DE FAMILLE NOIRE", "2027-02-16"],
      ["silhouette", "PÈRE DE FAMILLE NOIR", "2027-02-16"],
      ["doublure", "Doublure Gabriel", "2027-02-15 2027-02-16"],
      ["doublure", "Doublure Jules", "2027-02-15"],
    ]
  );
  assert.equal(nomDoublure("JULES - Doublure pieds"), "Doublure Jules (pieds)");
  assert.equal(nomDoublure("Doublure cascade LUCIE ?"), "Doublure cascade Lucie");

  // Au Casting : « Doublure Gabriel » n'est pas la fiche du rôle « Gabriel » ; une fiche Doublure déjà là est datée,
  // les autres doublures sont proposées à la création.
  const plan = preparerImport(d, {
    journees: [],
    fonctions: [],
    roles: [
      { id: "r1", nom: "Gabriel", categorie: "role", date_tournage: null, date_tournage_fin: null },
      { id: "r2", nom: "Doublure Jules", categorie: "doublure", date_tournage: null, date_tournage_fin: null },
    ],
  });
  assert.equal(plan.roles.find((r) => r.id === "r1").propose, "r:1");
  assert.equal(plan.roles.find((r) => r.id === "r2").propose, "d:doublure jules");
  assert.deepEqual(plan.nouvellesDoublures.map((n) => [n.nom, n.jours.join(" ")]), [["Doublure Gabriel", "2027-02-15 2027-02-16"]]);
});

test("une même doublure écrite de deux façons ne fait qu'une fiche", () => {
  const M = (x, y, t) => ({ x, y, t, h: 7.9 });
  const d = lireDepouillement([
    [
      M(25, 700, "lun. 15/02/2027 - 1er jour de tournage"),
      M(432, 680, "Doublures: Doublure SUZANNE"),
      M(25, 600, "mar. 16/02/2027 - 2ème jour de tournage"),
      M(432, 580, "Doublures: Doublure SUZANNE"),
      M(25, 500, "mer. 17/02/2027 - 3ème jour de tournage"),
      M(432, 480, "Doublures: Doublure SUSANNE"),
    ],
  ]);
  assert.deepEqual(d.lignes.map((l) => [l.nom, l.jours.length]), [["Doublure Suzanne", 3]]);
  assert.deepEqual(d.jours[2].besoins, [{ fonction: "Doublure Suzanne", quantite: 1 }]);
});

test("le guide explique les doublures de l'import", () => {
  assert.match(lire("src/app/aide/page.tsx"), /proposées à l&apos;ajout au Casting, dans la catégorie\s+Doublure/);
});

test("les doublures cascade ne sont pas reprises", () => {
  const M = (x, y, t) => ({ x, y, t, h: 7.9 });
  const d = lireDepouillement([
    [
      M(25, 700, "lun. 15/02/2027 - 1er jour de tournage"),
      M(432, 680, "Doublures: Doublure SUZANNE,"),
      M(432, 671, "Doublure cascade LUCIE ?"),
      M(25, 600, "mar. 16/02/2027 - 2ème jour de tournage"),
      M(432, 580, "Doublures: Doublure cascade"),
    ],
  ]);
  assert.deepEqual(d.lignes.map((l) => l.nom), ["Doublure Suzanne"]);
  assert.deepEqual(d.jours.map((j) => j.besoins.map((b) => b.fonction)), [["Doublure Suzanne"], []]);
});
