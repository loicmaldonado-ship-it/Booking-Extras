// Pièces jointes des modèles de message et de la convocation (01/12/2026) : ajout réservé à l'équipe propriétaire,
// fichiers vérifiés sur leur contenu, lien de téléchargement par jeton, expiration à 21 jours puis nettoyage nocturne.
// Base et application locales uniquement (BOOKING_TEST_MODE=1), données fictives créées puis supprimées.
// Usage : node tests/pieces-jointes.mjs (application lancée sur le port 3000)
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";

const BASE = process.env.BASE || "http://localhost:3000";
const DB = process.env.SUPABASE_DB_CONTAINER || "supabase_db_BOOKING_EXTRAS";
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
assert.equal(process.env.BOOKING_TEST_MODE || env.BOOKING_TEST_MODE, "1", "BOOKING_TEST_MODE=1 requis");
assert.match(env.NEXT_PUBLIC_SUPABASE_URL, /^http:\/\/(127\.0\.0\.1|localhost)/, "Base locale uniquement");

const psql = (q) => execFileSync("docker", ["exec", "-i", DB, "psql", "-U", "postgres", "-d", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1"], { input: q, encoding: "utf8" }).trim();
const svc = (q) => psql(`set request.jwt.claim.role='service_role';\n${q}`);
const one = (q) => svc(q).split("\n").filter(Boolean).pop();

const CHEF = "00000000-0000-4000-8000-00000000c0c0";
const PROJET = one("select id from projets where owner_id='" + CHEF + "' limit 1;");
const M = "Pieces" + Date.now().toString(36);

// Connexion de la cheffe fictive du seed : même cookie de session que le navigateur.
async function cookieSession(email) {
  const r = await fetch(env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/token?grant_type=password", {
    method: "POST", headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "booking-test" }),
  });
  assert.equal(r.status, 200, "connexion de test impossible");
  const nom = `sb-${new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
  return `${nom}=base64-${Buffer.from(JSON.stringify(await r.json())).toString("base64url")}`;
}

const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");
function png() {
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xffffffff; for (const x of b) r = t[(r ^ x) & 0xff] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4); len.writeUInt32BE(data.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(8, 0); ihdr.writeUInt32BE(8, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.concat(Array.from({ length: 8 }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(24, 120)])));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
function envoyer(cookie, cible, fichier, nom, type, origin = BASE) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(cible)) fd.set(k, v);
  fd.set("fichier", new File([fichier], nom, { type }));
  return fetch(BASE + "/api/pieces", { method: "POST", headers: { cookie, origin }, body: fd });
}

let modele, autre, journee;
try {
  const cookie = await cookieSession("cheffe.test@test-chat-charge.fr");
  modele = one(`insert into message_templates(nom,sujet,corps,equipe_id) values('${M}','Sujet','Corps','${CHEF}') returning id;`);
  // Modèle d'une autre équipe : la cheffe n'a pas le droit d'y ajouter de fichier.
  autre = one(`insert into message_templates(nom,sujet,corps,equipe_id) values('${M}-autre','Sujet','Corps','00000000-0000-4000-8000-00000000a551') returning id;`);
  journee = one(`insert into journees(projet_id,date) values('${PROJET}',(current_date+400)) on conflict(projet_id,date) do update set date=excluded.date returning id;`);

  // Sans connexion : refus.
  const anonyme = await fetch(BASE + "/api/pieces", { method: "POST", headers: { origin: BASE }, body: new FormData(), redirect: "manual" });
  assert.ok([307, 401, 403].includes(anonyme.status), "ajout sans connexion accepté : " + anonyme.status);
  // Depuis un autre site : refus.
  assert.equal((await envoyer(cookie, { modele }, pdf, "a.pdf", "application/pdf", "http://evil.example")).status, 403);
  // Contenu qui n'est pas un PDF / une image : refus.
  assert.equal((await envoyer(cookie, { modele }, Buffer.from("bonjour"), "faux.pdf", "application/pdf")).status, 400);
  assert.equal((await envoyer(cookie, { modele }, Buffer.from("<script>alert(1)</script>"), "x.png", "image/png")).status, 400);
  assert.equal((await envoyer(cookie, { modele }, pdf, "x.txt", "text/plain")).status, 400);
  // Modèle d'une autre équipe, modèle prêt à l'emploi, cible absente ou double : refus.
  assert.equal((await envoyer(cookie, { modele: autre }, pdf, "a.pdf", "application/pdf")).status, 404);
  const base = one("select id from message_templates where equipe_id is null limit 1;");
  assert.equal((await envoyer(cookie, { modele: base }, pdf, "a.pdf", "application/pdf")).status, 404);
  assert.equal((await envoyer(cookie, {}, pdf, "a.pdf", "application/pdf")).status, 400);
  assert.equal((await envoyer(cookie, { modele, journee }, pdf, "a.pdf", "application/pdf")).status, 400);

  // Ajouts valides : PDF et photo sur le modèle, PDF sur la journée.
  const r1 = await envoyer(cookie, { modele }, pdf, "moodboard.pdf", "application/pdf");
  assert.equal(r1.status, 200);
  const p1 = (await r1.json()).piece;
  assert.equal(p1.mime, "application/pdf");
  assert.equal((await envoyer(cookie, { modele }, png(), "look.png", "image/png")).status, 200);
  assert.equal((await envoyer(cookie, { journee }, pdf, "plan.pdf", "application/pdf")).status, 200);
  // Cinq fichiers au maximum par modèle.
  for (let i = 0; i < 3; i++) assert.equal((await envoyer(cookie, { modele }, pdf, `m${i}.pdf`, "application/pdf")).status, 200);
  assert.equal((await envoyer(cookie, { modele }, pdf, "de-trop.pdf", "application/pdf")).status, 400);

  // Expiration prévue 21 jours après l'ajout.
  const jours = Number(one(`select round(extract(epoch from (expire_le - now())) / 86400) from pieces_jointes where id='${p1.id}';`));
  assert.ok(jours >= 20 && jours <= 21, "expiration attendue à 21 jours : " + jours);

  // Téléchargement par le lien : sans connexion, bon contenu, en-têtes de sécurité ; faux jetons refusés.
  const dl = await fetch(`${BASE}/piece/${p1.token}`);
  assert.equal(dl.status, 200);
  assert.equal(dl.headers.get("content-type"), "application/pdf");
  assert.equal(dl.headers.get("x-content-type-options"), "nosniff");
  assert.equal(dl.headers.get("referrer-policy"), "no-referrer");
  assert.ok((await dl.text()).startsWith("%PDF-"));
  assert.equal((await fetch(`${BASE}/piece/${"a".repeat(64)}`)).status, 404);
  assert.equal((await fetch(`${BASE}/piece/abc`)).status, 404);

  // Expirée : le lien ne marche plus (410), puis le nettoyage de nuit supprime ligne et fichier.
  svc(`update pieces_jointes set expire_le = now() - interval '1 hour' where id='${p1.id}';`);
  assert.equal((await fetch(`${BASE}/piece/${p1.token}`)).status, 410);
  assert.equal((await fetch(BASE + "/api/cron/nettoyer-pieces")).status, 401);
  const chemin = one(`select chemin from pieces_jointes where id='${p1.id}';`);
  const cron = await fetch(BASE + "/api/cron/nettoyer-pieces", { headers: { authorization: `Bearer ${process.env.CRON_SECRET || env.CRON_SECRET}` } });
  assert.equal(cron.status, 200);
  assert.equal(one(`select count(*) from pieces_jointes where id='${p1.id}';`), "0");
  assert.equal(one(`select count(*) from storage.objects where bucket_id='pieces-messages' and name='${chemin}';`), "0");

  // Supprimer un modèle supprime ses lignes ; leurs fichiers deviennent orphelins et partent au nettoyage suivant
  // (on vieillit les fichiers d'un jour pour passer le délai de sécurité).
  const fichiers = svc(`select chemin from pieces_jointes where template_id='${modele}';`).split("\n").filter(Boolean);
  assert.ok(fichiers.length >= 4);
  svc(`delete from message_templates where id='${modele}';`);
  assert.equal(one(`select count(*) from pieces_jointes where template_id='${modele}';`), "0");
  svc(`update storage.objects set created_at = now() - interval '2 days' where bucket_id='pieces-messages' and name in (${fichiers.map((f) => `'${f}'`).join(",")});`);
  const cron2 = await fetch(BASE + "/api/cron/nettoyer-pieces", { headers: { authorization: `Bearer ${process.env.CRON_SECRET || env.CRON_SECRET}` } });
  assert.equal(cron2.status, 200);
  assert.equal(one(`select count(*) from storage.objects where bucket_id='pieces-messages' and name in (${fichiers.map((f) => `'${f}'`).join(",")});`), "0");
  console.log("PASS: pièces jointes (ajout, refus, lien, expiration, nettoyage).");
} finally {
  const ids = (...v) => v.filter(Boolean).map((x) => `'${x}'`).join(",") || "null";
  svc(`delete from pieces_jointes where template_id in (${ids(modele, autre)}) or journee_id in (${ids(journee)}); delete from message_templates where id in (${ids(modele, autre)}); delete from journees where id in (${ids(journee)});`);
}
