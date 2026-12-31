import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";
import * as regles from "../src/lib/push/equipe-regles.ts";
import { TYPES_A_FAIRE } from "../src/lib/notifications/rangement.ts";
import { estIphone } from "../src/lib/push/appareil-client.ts";

const { enSilence, tropTot, endpointAutorise, porteeDuCompte, phraseAFaire, phraseReponses, phraseEquipe, ouvertureEquipe, MARGE_MS } = regles;
const lire = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const noms = new Map([[P1, "HG"], [P2, "Le Phare"]]);

test("silence de 21 h à 8 h, heure de Paris, été comme hiver", () => {
  assert.equal(enSilence(new Date("2026-12-31T19:59:00Z")), false); // 20 h 59
  assert.equal(enSilence(new Date("2026-12-31T20:00:00Z")), true); // 21 h
  assert.equal(enSilence(new Date("2026-12-31T06:59:00Z")), true); // 7 h 59
  assert.equal(enSilence(new Date("2026-12-31T07:00:00Z")), false); // 8 h
  assert.equal(enSilence(new Date("2026-07-01T06:00:00Z")), false); // 8 h en été
  assert.equal(enSilence(new Date("2026-07-01T19:00:00Z")), true); // 21 h en été
  assert.equal(enSilence(new Date("2026-12-31T23:00:00Z")), true); // minuit
});

test("dix avis d'affilée ne font pas dix notifications", () => {
  const maintenant = new Date("2026-12-31T10:00:00Z");
  assert.equal(tropTot(null, "a_faire", maintenant), false);
  assert.equal(tropTot("2026-12-31T09:55:00Z", "a_faire", maintenant), true);
  assert.equal(tropTot("2026-12-31T09:50:00Z", "a_faire", maintenant), false);
  assert.equal(tropTot("2026-12-31T09:54:00Z", "equipe", maintenant), false);
});

test("le serveur n'écrit qu'aux services de notifications connus", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/abc", "https://web.push.apple.com/Q1", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-par02p.notify.windows.com/w/?token=x"]) assert.equal(endpointAutorise(ok), true, ok);
  for (const non of ["http://fcm.googleapis.com/x", "https://localhost/x", "https://169.254.169.254/", "https://fcm.googleapis.com.exemple.test/x", "https://exemple.test/?a=.push.apple.com", "https://fcm.googleapis.com:8443/x", "https://a@fcm.googleapis.com/x", "", null, 3]) assert.equal(endpointAutorise(non), false, String(non));
});

test("jamais de nom ni de texte de message sur l'écran verrouillé", () => {
  const titres = [
    ["casting", "Marie DUPONT a envoyé sa vidéo/photos pour « Chauffeur »"],
    ["casting", "🤝 Agence Martin propose Marie DUPONT pour « Chauffeur »"],
    ["partage", "Paul MARTIN : « Peut-être » pour Marie DUPONT (Chauffeur)"],
    ["partage", "💬 Paul MARTIN sur Marie DUPONT (Chauffeur) : trop grande"],
    ["partage", "🧥 Marie DUPONT a déposé ses 3 propositions de tenues (19/12)"],
    ["validation", "Paul MARTIN a validé Marie DUPONT · Lien MES"],
    ["reponse", "Marie DUPONT a répondu"],
  ].map(([type, titre]) => ({ type, titre, lien: "/casting", projet_id: P1 }));
  for (const envoi of [...titres.map((n) => phraseAFaire([n], noms)), phraseAFaire(titres, noms)]) {
    assert.doesNotMatch(`${envoi.title} ${envoi.body}`, /DUPONT|MARTIN|Marie|Paul|Agence|Chauffeur|grande/);
    assert.match(envoi.body, /HG/);
  }
});

test("des mots justes, au singulier comme au pluriel", () => {
  const tape = { type: "casting", titre: "X a envoyé sa vidéo", lien: "/casting/aller?profil=1", projet_id: P1 };
  const avis = { type: "partage", titre: "P : « Oui » pour X (R)", lien: "/casting", projet_id: P2 };
  assert.deepEqual(phraseAFaire([tape], noms), { title: "🎬 1 selftape reçue", body: "HG", url: "/casting/aller?profil=1" });
  assert.deepEqual(phraseAFaire([tape, tape], noms), { title: "🎬 2 selftapes reçues", body: "HG", url: "/notifs" });
  assert.deepEqual(phraseAFaire([tape, tape, avis], noms), { title: "⚡ 3 nouveautés à regarder", body: "2 selftapes reçues, 1 avis du réal · HG, Le Phare", url: "/notifs" });
  assert.equal(phraseAFaire([], noms), null);
  // Un lien vers un autre site n'est jamais suivi.
  assert.equal(phraseAFaire([{ ...tape, lien: "//exemple.test" }], noms).url, "/notifs");
  // Deux mails de la même personne : un seul profil.
  assert.equal(phraseReponses([{ figurant_id: "a", projet_id: P1 }, { figurant_id: "a", projet_id: P1 }], noms).title, "💬 1 profil a répondu");
  assert.equal(phraseReponses([{ figurant_id: "a", projet_id: P1 }, { figurant_id: "b", projet_id: P1 }], noms).title, "💬 2 profils ont répondu");
  assert.deepEqual(phraseEquipe([{ cle: P1 }, { cle: "general" }], [], noms), { title: "👥 2 messages de l'équipe", body: "HG, Général", url: `/notifs?equipe=${P1}` });
  assert.deepEqual(phraseEquipe([], [{ cle: "general" }], noms), { title: "✅ 1 rappel pour toi", body: "Général", url: "/notifs?equipe=rappels" });
  assert.equal(phraseEquipe([{ cle: P1 }], [{ cle: P1 }], noms).title, "👥 1 message de l'équipe et 1 rappel pour toi");
});

test("chacun·e ne reçoit que ses projets et le fil de son équipe", () => {
  const projets = [{ id: P1, nom: "HG", owner_id: "cheffe" }, { id: P2, nom: "Le Phare", owner_id: "autre" }];
  const adhesions = [{ profile_id: "assist", projet_id: P2, created_at: "2026-02-01" }, { profile_id: "assist", projet_id: P1, created_at: "2026-01-01" }];
  const cheffes = new Map([[P1, "pool"], [P2, "autre"]]);
  const cheffe = porteeDuCompte({ id: "cheffe", role: "chef", comedien_pool_id: "pool" }, projets, [], cheffes);
  assert.deepEqual([[...cheffe.projets], cheffe.equipeId], [[P1], "pool"]);
  const assist = porteeDuCompte({ id: "assist", role: "assistant", comedien_pool_id: null }, projets, adhesions, cheffes);
  assert.deepEqual([[...assist.projets].sort(), assist.equipeId], [[P1, P2], "pool"]);
  // Projet archivé (absent de la liste) : plus rien.
  assert.equal(porteeDuCompte({ id: "assist", role: "assistant", comedien_pool_id: null }, [], adhesions, cheffes).projets.size, 0);
});

test("ouverture : seulement un fil, les rappels, ou rien", () => {
  for (const ok of ["general", "rappels", P1]) assert.equal(ouvertureEquipe(ok), ok);
  for (const non of ["//x", "autre", "", null, ["general"], `${P1}&x=1`]) assert.equal(ouvertureEquipe(non), null);
});

test("iPhone et iPad reconnus, pas un Mac", () => {
  assert.equal(estIphone({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 27_0)" }), true);
  assert.equal(estIphone({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 5 }), true);
  assert.equal(estIphone({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 0 }), false);
});

// ——— Le passage de chaque minute, avec une petite base en mémoire. ———
const code = ts.transpileModule(lire("../src/lib/push/equipe.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const MAINTENANT = new Date("2026-12-31T10:00:00.000Z");
const ilYA = (s) => new Date(MAINTENANT.getTime() - s * 1000).toISOString();

function monde({ actifs = ["moi"], test: modeTest = false, ...tables } = {}) {
  const base = {
    equipe_appareils: [{ id: "tel", profile_id: "moi", endpoint: "https://web.push.apple.com/x", p256dh: "p", auth: "a", a_faire: true, reponses: true, equipe: true,
      a_faire_jusqua: ilYA(600), reponses_jusqua: ilYA(600), equipe_jusqua: ilYA(600), a_faire_envoye_le: null, reponses_envoye_le: null, equipe_envoye_le: null }],
    profiles: [{ id: "moi", role: "chef", comedien_pool_id: null }],
    projets: [{ id: P1, nom: "HG", owner_id: "moi", archive: false }, { id: P2, nom: "Le Phare", owner_id: "autre", archive: false }],
    projet_membres: [], equipe_vues: [], notifications: [], figurant_messages: [], equipe_messages: [], equipe_rappels: [], ...tables,
  };
  const from = (table) => {
    let filtres = [], maj = null, supprime = false;
    const val = (l, c) => l[c] ?? null;
    const q = {
      select: () => q, order: () => q, returns: () => q, range: (a, b) => ((q.plage = [a, b]), q),
      update: (v) => ((maj = v), q), delete: () => ((supprime = true), q),
      eq: (c, v) => (filtres.push((l) => val(l, c) === v), q), in: (c, v) => (filtres.push((l) => v.includes(val(l, c))), q),
      is: (c, v) => (filtres.push((l) => val(l, c) === v), q), not: (c, _o, v) => (filtres.push((l) => val(l, c) !== v), q),
      gt: (c, v) => (filtres.push((l) => val(l, c) > v), q), gte: (c, v) => (filtres.push((l) => val(l, c) >= v), q), lte: (c, v) => (filtres.push((l) => val(l, c) <= v), q),
      then(ok, ko) {
        const trouves = base[table].filter((l) => filtres.every((f) => f(l)));
        const copie = trouves.map((l) => ({ ...l }));
        if (maj) trouves.forEach((l) => Object.assign(l, maj));
        if (supprime) base[table] = base[table].filter((l) => !trouves.includes(l));
        return Promise.resolve({ data: q.plage ? copie.slice(q.plage[0], q.plage[1] + 1) : copie, error: null }).then(ok, ko);
      },
    };
    return q;
  };
  const mocks = {
    "server-only": {}, "web-push": {}, "./equipe-regles": regles, "./send": { pushConfigure: () => true },
    "@/lib/communications-test": { communicationsDesactivees: () => modeTest },
    "@/lib/supabase/admin": { createAdminClient: () => ({ from, rpc: async (_n, { p_ids }) => ({ data: p_ids.filter((i) => actifs.includes(i)), error: null }) }) },
    "@/lib/supabase/fetch-all": { fetchAll: async (p) => p(0, 999) },
    "@/lib/equipe-fil/activite": { FIL_GENERAL: "general", lienNotification: (n) => n.lien },
    "@/lib/notifications/rangement": { TYPES_A_FAIRE },
  };
  const exports = {};
  new Function("require", "exports", code)((n) => mocks[n], exports);
  const recus = [];
  const passer = (quand = MAINTENANT, resultat = "envoye") => exports.passageNotifsEquipe(quand, async (_c, envoi) => (recus.push(envoi), resultat));
  return { base, recus, passer };
}
const notif = (x = {}) => ({ type: "casting", titre: "X a envoyé sa vidéo", lien: "/casting", projet_id: P1, figurant_id: "f", created_at: ilYA(60), lu_at: null, traite_at: null, ...x });

test("une selftape : une seule notification, jamais deux fois", async () => {
  const m = monde({ notifications: [notif()] });
  assert.deepEqual(await m.passer(), { envoyees: 1, echecs: 0 });
  assert.equal(m.recus[0].title, "🎬 1 selftape reçue");
  await m.passer(new Date(MAINTENANT.getTime() + 20 * 60_000));
  assert.equal(m.recus.length, 1);
});

test("deux passages en même temps n'envoient qu'une fois", async () => {
  const m = monde({ notifications: [notif()] });
  await Promise.all([m.passer(), m.passer()]);
  assert.equal(m.recus.length, 1);
});

test("ce qui arrive juste après un envoi est regroupé dix minutes plus tard, sans rien perdre", async () => {
  const m = monde({ notifications: [notif()] });
  await m.passer();
  for (const s of [-60, -120, -180]) m.base.notifications.push(notif({ created_at: ilYA(s) }));
  await m.passer(new Date(MAINTENANT.getTime() + 5 * 60_000));
  assert.equal(m.recus.length, 1);
  await m.passer(new Date(MAINTENANT.getTime() + 10 * 60_000));
  assert.equal(m.recus[1].title, "🎬 3 selftapes reçues");
});

test("la nuit rien ne part, tout arrive au passage de 8 h", async () => {
  const nuit = new Date("2026-12-31T23:00:00Z");
  const m = monde({ notifications: [notif({ created_at: "2026-12-31T22:00:00.000Z" }), notif({ created_at: "2027-01-01T02:00:00.000Z" })] });
  await m.passer(nuit);
  assert.equal(m.recus.length, 0);
  await m.passer(new Date("2027-01-01T07:00:30Z"));
  assert.equal(m.recus[0].title, "🎬 2 selftapes reçues");
});

test("rien pour : déjà lu, traité, candidature, autre équipe, sorte coupée, compte suspendu, site d'essai", async () => {
  const muets = {
    lu: { notifications: [notif({ lu_at: ilYA(30) })] },
    traite: { notifications: [notif({ traite_at: ilYA(30) })] },
    candidature: { notifications: [notif({ type: "candidature" }), notif({ type: "compte_cree" })] },
    autre: { notifications: [notif({ projet_id: P2 })], equipe_messages: [{ equipe_id: "autre", projet_id: null, auteur_id: "x", created_at: ilYA(60) }] },
    suspendu: { actifs: [], notifications: [notif()] },
    essai: { test: true, notifications: [notif()] },
    tropFrais: { notifications: [notif({ created_at: ilYA(MARGE_MS / 1000 - 5) })] },
  };
  for (const [nom, tables] of Object.entries(muets)) {
    const m = monde(tables);
    await m.passer();
    assert.equal(m.recus.length, 0, nom);
  }
  const coupee = monde({ notifications: [notif()] });
  coupee.base.equipe_appareils[0].a_faire = false;
  await coupee.passer();
  assert.equal(coupee.recus.length, 0);
});

test("réponses : à leur arrivée sur le site ; les textos relevés à la main ne sonnent pas", async () => {
  const r = (x) => ({ sender: "figurant", figurant_id: "f1", projet_id: P1, reviewed_at: null, mail_message_id: "<a@b>", arrive_le: ilYA(60), ...x });
  const m = monde({ figurant_messages: [r(), r({ figurant_id: "f2", mail_message_id: "sms:1" }), r({ figurant_id: "f3", sender: "staff" }), r({ figurant_id: "f4", reviewed_at: ilYA(20) })] });
  await m.passer();
  assert.deepEqual(m.recus, [{ title: "💬 1 profil a répondu", body: "HG", url: "/figurants/f1" }]);
});

test("équipe : ni mes messages, ni ceux déjà vus, ni les rappels des autres", async () => {
  const msg = (x) => ({ equipe_id: "moi", projet_id: null, auteur_id: "collegue", created_at: ilYA(60), ...x });
  const rap = (x) => ({ equipe_id: "moi", projet_id: null, cree_par: "collegue", assigne_a: "moi", fait_at: null, created_at: ilYA(60), ...x });
  const m = monde({ equipe_messages: [msg(), msg({ auteur_id: "moi" })], equipe_rappels: [rap(), rap({ assigne_a: "autre" }), rap({ cree_par: "moi" }), rap({ fait_at: ilYA(1) })] });
  await m.passer();
  assert.equal(m.recus[0].title, "👥 1 message de l'équipe et 1 rappel pour toi");
  const vu = monde({ equipe_messages: [msg()], equipe_rappels: [rap()], equipe_vues: [{ profile_id: "moi", cle: "chat:general", vu_at: ilYA(20) }, { profile_id: "moi", cle: "rappels", vu_at: ilYA(20) }] });
  await vu.passer();
  assert.equal(vu.recus.length, 0);
});

test("rappels à faire aujourd'hui : le matin, une seule fois, seulement les miens", async () => {
  const rap = (id, x) => ({ id, equipe_id: "moi", projet_id: null, cree_par: "moi", assigne_a: "moi", fait_at: null, echeance: "2027-01-01", created_at: "2026-12-20T10:00:00.000Z", ...x });
  const m = monde({ equipe_rappels: [
    rap("a"), rap("b", { cree_par: "collegue", created_at: "2026-12-31T22:00:00.000Z" }), // écrit dans la nuit : compté une fois
    rap("c", { assigne_a: "autre" }), rap("d", { assigne_a: null }), rap("e", { fait_at: ilYA(1) }), rap("f", { echeance: "2027-01-02" }),
  ], equipe_vues: [{ profile_id: "moi", cle: "rappels", vu_at: "2026-12-31T19:00:00.000Z" }] });
  m.base.equipe_appareils[0].equipe_jusqua = "2026-12-31T19:30:00.000Z";
  await m.passer(new Date("2027-01-01T06:59:00Z")); // 7 h 59
  assert.equal(m.recus.length, 0);
  await m.passer(new Date("2027-01-01T07:01:00Z"));
  assert.deepEqual(m.recus, [{ title: "⏰ 2 rappels à faire aujourd'hui", body: "Général", url: "/notifs?equipe=rappels" }]);
  // Ajouté dans la journée par soi-même, pour le jour même : pas de second envoi.
  m.base.equipe_rappels.push(rap("g", { created_at: "2027-01-01T09:00:00.000Z" }));
  await m.passer(new Date("2027-01-01T10:00:00Z"));
  assert.equal(m.recus.length, 1);
  // Matin sans rien à faire : aucun envoi, mais le repère avance.
  const vide = monde();
  vide.base.equipe_appareils[0].equipe_jusqua = "2026-12-31T19:30:00.000Z";
  await vide.passer(new Date("2027-01-01T07:01:00Z"));
  assert.equal(vide.recus.length, 0);
  assert.equal(vide.base.equipe_appareils[0].equipe_jusqua, "2027-01-01T07:00:45.000Z");
});

test("8 h à Paris, été comme hiver", () => {
  assert.equal(new Date(regles.matinParis(new Date("2027-01-01T12:00:00Z"))).toISOString(), "2027-01-01T07:00:00.000Z");
  assert.equal(new Date(regles.matinParis(new Date("2027-07-01T12:00:00Z"))).toISOString(), "2027-07-01T06:00:00.000Z");
  assert.equal(regles.jourParis(new Date("2026-12-31T23:30:00Z")), "2027-01-01");
});

test("téléphone désabonné : retiré ; panne passagère : réessayé plus tard ; refus : pas de boucle", async () => {
  const perdu = monde({ notifications: [notif()] });
  await perdu.passer(MAINTENANT, "perdu");
  assert.equal(perdu.base.equipe_appareils.length, 0);
  const panne = monde({ notifications: [notif()] });
  await panne.passer(MAINTENANT, "a_refaire");
  await panne.passer(new Date(MAINTENANT.getTime() + 11 * 60_000));
  assert.equal(panne.recus.length, 2);
  const refus = monde({ notifications: [notif()] });
  await refus.passer(MAINTENANT, "refuse");
  await refus.passer(new Date(MAINTENANT.getTime() + 11 * 60_000));
  assert.equal(refus.recus.length, 1);
});

test("branchements : tâche chaque minute, table fermée, réglage dans la cloche, retour après connexion", () => {
  const crons = JSON.parse(lire("../vercel.json")).crons;
  assert.deepEqual(crons.find((c) => c.path === "/api/cron/notifs-telephone"), { path: "/api/cron/notifs-telephone", schedule: "* * * * *" });
  const sql = lire("../supabase/migrations/20261231000001_notifications_telephone.sql");
  assert.match(sql, /revoke all on table public\.equipe_appareils from public, anon, authenticated;/);
  assert.match(sql, /grant all on public\.equipe_appareils to service_role;/);
  assert.match(sql, /revoke all on function public\.comptes_equipe_actifs\(uuid\[\]\) from public, anon, authenticated;/);
  assert.match(lire("../src/components/notifications-bell.tsx"), /📱 Sur mon téléphone/);
  assert.match(lire("../src/app/aide/page.tsx"), /📱 Sur mon téléphone/);
  // La page d'arrivée passe par la connexion : elle ne doit jamais devenir publique.
  assert.doesNotMatch(lire("../src/middleware.ts"), /"\/notifs/);
  // Réponses des profils : coupées tant que la personne ne les demande pas.
  assert.match(lire("../src/lib/push/equipe-actions.ts"), /insert\(\{ profile_id: profile\.id, endpoint, p256dh, auth, reponses: false \}\)/);
  // Chaque action vérifie le compte avant tout.
  const actions = lire("../src/lib/push/equipe-actions.ts").split("export async function ").slice(1);
  assert.equal(actions.length, 5);
  for (const a of actions) assert.match(a, /const profile = await getCurrentProfile\(\);\n  if \(!profile/);
});
