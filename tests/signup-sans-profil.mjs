// Audit de sécurité du 29/11/2026 : un compte Supabase Auth qui s'inscrit seul (API publique /auth/v1/signup) ne doit
// obtenir ni profil équipe, ni lecture de données de plus qu'un simple visiteur. Un compte invité par l'admin, lui,
// reçoit bien son profil (c'est le seul chemin utilisé par le site). Migration 20261201000002.
// Base locale uniquement (BOOKING_TEST_MODE=1) ; comptes fictifs créés puis supprimés. Usage : node tests/signup-sans-profil.mjs
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const DB = process.env.SUPABASE_DB_CONTAINER || "supabase_db_BOOKING_EXTRAS";
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
assert.equal(process.env.BOOKING_TEST_MODE || env.BOOKING_TEST_MODE, "1", "BOOKING_TEST_MODE=1 requis");
assert.match(env.NEXT_PUBLIC_SUPABASE_URL, /^http:\/\/(127\.0\.0\.1|localhost)/, "Base locale uniquement");

const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
const psql = (q) => execFileSync("docker", ["exec", "-i", DB, "psql", "-U", "postgres", "-d", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1"], { input: q, encoding: "utf8" }).trim();
const json = (r) => r.json().catch(() => ({}));

const stamp = Date.now().toString(36);
const mdp = "Test-" + stamp + "-Aa1!";
const ids = [];

// Lignes lisibles par table avec un jeton donné (ou, sans jeton, la clé publique seule = visiteur anonyme).
async function lignesVisibles(table, jeton) {
  const r = await fetch(`${URL_}/rest/v1/${table}?select=*&limit=1000`, { headers: { apikey: ANON, Authorization: `Bearer ${jeton || ANON}` } });
  if (!r.ok) return 0; // accès refusé : rien de lisible
  const corps = await json(r);
  return Array.isArray(corps) ? corps.length : 0;
}

try {
  // ---- 1. Inscription publique : compte créé chez Supabase Auth, mais sans profil équipe ----
  const email = `signup-${stamp}@test-audit.example`;
  const signup = await fetch(`${URL_}/auth/v1/signup`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: mdp }) });
  const corpsSignup = await json(signup);
  assert.equal(signup.status, 200, "l'inscription locale doit aboutir (config.toml : enable_signup = true)");
  const uid = corpsSignup.user?.id || corpsSignup.id;
  assert.ok(uid, "identifiant du compte inscrit");
  ids.push(uid);
  assert.equal(psql(`select count(*) from public.profiles where id='${uid}'`), "0", "un compte inscrit seul ne doit PAS avoir de profil équipe");

  // Connexion de ce compte (e-mail confirmé à la main si la config locale l'exige).
  psql(`update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id='${uid}'`);
  const connexion = await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: mdp }) });
  const { access_token: jeton } = await json(connexion);
  assert.ok(jeton, "le compte inscrit peut se connecter (c'est justement pourquoi il ne doit rien pouvoir lire)");

  // ---- 2. Aucune table lisible de plus qu'un visiteur, y compris les fiches de candidat·es ----
  assert.ok(Number(psql("select count(*) from public.figurants")) > 0, "données de test absentes : le contrôle serait vide de sens");
  const tables = psql("select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1").split("\n").filter(Boolean);
  assert.ok(tables.includes("figurants") && tables.includes("candidatures") && tables.includes("bookings"));
  const enPlus = [];
  for (const t of tables) {
    const [visiteur, inscrit] = [await lignesVisibles(t, null), await lignesVisibles(t, jeton)];
    if (inscrit > visiteur) enPlus.push(`${t} (${inscrit} lignes au lieu de ${visiteur})`);
  }
  assert.deepEqual(enPlus, [], "un compte inscrit seul lit plus qu'un visiteur : " + enPlus.join(", "));
  assert.equal(await lignesVisibles("figurants", jeton), 0, "fiches des candidat·es illisibles");

  // ---- 3. Invitation par l'admin : le profil équipe est bien créé ----
  const invEmail = `invite-${stamp}@test-audit.example`;
  const inv = await fetch(`${URL_}/auth/v1/invite`, { method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" }, body: JSON.stringify({ email: invEmail }) });
  const corpsInv = await json(inv);
  assert.equal(inv.status, 200, "invitation : " + JSON.stringify(corpsInv).slice(0, 200));
  ids.push(corpsInv.id);
  assert.equal(psql(`select role from public.profiles where id='${corpsInv.id}'`), "assistant", "un compte invité reçoit son profil");

  // ---- 4. Insertion directe en SQL (seed, tests, éditeur SQL) : profil créé comme avant ----
  const direct = psql(`insert into auth.users(id,email,aud,role) values (gen_random_uuid(),'direct-${stamp}@test-audit.example','authenticated','authenticated') returning id`).split("\n")[0];
  ids.push(direct);
  assert.equal(psql(`select count(*) from public.profiles where id='${direct}'`), "1", "insertion SQL directe : profil créé");

  console.log("OK  signup-sans-profil : inscription seule = aucun profil, rien de lisible en plus ; invitation et SQL direct = profil créé");
} finally {
  for (const id of ids.filter(Boolean)) {
    psql(`delete from public.profiles where id='${id}'; delete from auth.users where id='${id}'`);
  }
}
