// 17/12/2026 — Loïc : « dès qu'on lance une vidéo y'a de l'attente ». Sur le vrai site, l'allègement automatique
// échouait presque toujours : (1) le verrou du stockage refusait le remplacement du fichier une fois l'envoi transmis
// (422 « Dépôt de casting fermé »), (2) la tâche de rattrapage demandait l'état de centaines de vidéos dans une seule
// adresse, la demande échouait et elle reprenait toujours la première vidéo (511 échecs jamais réessayés).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8");
const src = lire("src/lib/casting/allegement.ts");
const cron = lire("src/app/api/cron/alleger-videos/route.ts");
const migration = lire("supabase/migrations/20261217000001_allegement_apres_envoi.sql");
const essaiSql = lire("tests/casting-storage-state-local.sql");

// Charge allegement.ts avec une fausse base : `entrees` = profils et leurs vidéos, `etats` = lignes déjà connues,
// `panne` = la demande d'état échoue. Note chaque lot demandé.
function charger({ entrees, etats = [], panne = false }) {
  const lots = [];
  const client = {
    from(table) {
      const q = {
        select: () => q, not: () => q, order: () => q, limit: () => q,
        returns: async () => ({ data: entrees }),
        in: async (_colonne, chemins) => {
          lots.push(chemins.length);
          if (panne) return { data: null, error: { message: "URI too long" } };
          return { data: etats.filter((e) => chemins.includes(e.path)), error: null };
        },
      };
      assert.ok(["casting_entries", "casting_videos_allegees"].includes(table));
      return q;
    },
  };
  const code = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const out = {};
  new Function("require", "exports", code)((n) => (n === "server-only" ? {} : n.startsWith("node:") ? {} : { createAdminClient: () => client }), out);
  return { out, lots };
}
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const chemin = (n) => `${uuid(1)}/${uuid(2)}-video-0-${uuid(n)}.mp4`;

test("rattrapage : l'état des vidéos est demandé par lots, jamais des centaines de chemins d'un coup", async () => {
  const tous = Array.from({ length: 130 }, (_, i) => chemin(i + 10));
  const { out, lots } = charger({
    entrees: [{ video_storage_paths: tous }],
    etats: tous.slice(0, 129).map((path) => ({ path, statut: "ok", essais: 1, updated_at: new Date().toISOString() })),
  });
  assert.deepEqual(await out.prochainesAAlleger(3), [tous[129]]);
  assert.deepEqual(lots, [40, 40, 40, 10]);
});

test("rattrapage : une vidéo en erreur est réessayée (3 essais au plus), une vidéo faite ne l'est jamais", async () => {
  const [a, b, c, d] = [chemin(1), chemin(2), chemin(3), chemin(4)];
  const maintenant = new Date().toISOString();
  const { out } = charger({
    entrees: [{ video_storage_paths: [a, b, c, d] }],
    etats: [
      { path: a, statut: "ok", essais: 1, updated_at: maintenant },
      { path: b, statut: "erreur", essais: 1, updated_at: maintenant },
      { path: c, statut: "erreur", essais: 3, updated_at: maintenant },
      { path: d, statut: "ignore", essais: 1, updated_at: maintenant },
    ],
  });
  assert.deepEqual(await out.prochainesAAlleger(6), [b]);
});

test("rattrapage : si la demande d'état échoue, rien n'est traité (au lieu de reprendre la première vidéo)", async () => {
  const { out } = charger({ entrees: [{ video_storage_paths: [chemin(1), chemin(2)] }], panne: true });
  assert.deepEqual(await out.prochainesAAlleger(6), []);
});

test("un seul allègement à la fois par serveur, et les restes d'un allègement coupé sont vidés", () => {
  assert.match(src, /if \(allegementEnCours\) return \{ statut: "occupe" \};\s+allegementEnCours = true;\s+try \{\s+return await allegerSeule\(path\);\s+\} finally \{\s+allegementEnCours = false;/);
  assert.match(src, /await viderRestes\(\);\s+await mkdir\(dossier/);
  assert.match(src, /n\.startsWith\("allegement-"\)/);
});

test("tâche planifiée : plusieurs vidéos par passage, sans dépasser la durée de la fonction", () => {
  assert.match(cron, /export const maxDuration = 300;/);
  assert.match(cron, /const NOUVELLE_VIDEO_AVANT_MS = 60_000;/);
  assert.match(cron, /prochainesAAlleger\(VIDEOS_MAX_PAR_PASSAGE\)/);
  assert.match(cron, /if \(faits\.length > 0 && Date\.now\(\) - debut > NOUVELLE_VIDEO_AVANT_MS\) break;/);
  // 60 s + un allègement de 230 s au plus = 290 s < 300 s.
  assert.match(src, /const ENCODAGE_MAX_MS = 230_000;/);
});

test("verrou du stockage : seule la vidéo en cours d'allègement peut être remplacée après l'envoi", () => {
  assert.match(migration, /create or replace function public\.enforce_public_casting_storage_state\(\)/);
  assert.match(migration, /if new\.bucket_id='casting-videos' and exists\(\s+select 1 from public\.casting_videos_allegees a\s+where a\.path=new\.name and a\.statut='en_cours' and a\.updated_at>now\(\)-interval '10 minutes'\s+\) then\s+return new;/);
  // Le reste du verrou est toujours là : envoi transmis, date limite, droits de la fonction.
  assert.match(migration, /if not found or casting\.submitted_at is not null then\s+raise exception 'Dépôt de casting fermé : recharge le lien'/);
  assert.match(migration, /raise exception 'Date limite du dépôt dépassée'/);
  assert.match(migration, /casting\.date_limite_perso>deadline/);
  assert.match(migration, /revoke all on function public\.enforce_public_casting_storage_state\(\) from public,anon,authenticated;/);
  // L'allègement réserve bien la vidéo (« en_cours ») avant de la remplacer.
  assert.ok(src.indexOf("const place = await reserver(path);") < src.indexOf(".upload(path, contenu, { upsert: true"));
  // Essai en base (intégration) : refusé sans réservation, périmée ou terminée ; accepté pendant l'allègement.
  for (const cas of ["Remplacement vidéo tardif accepté", "Autre vidéo acceptée pendant un allègement", "Photo remplacée pendant un allègement", "Réservation périmée acceptée", "Remplacement accepté après la fin de l''allègement"]) {
    assert.ok(essaiSql.includes(cas), cas);
  }
});
