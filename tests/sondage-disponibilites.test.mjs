import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const m = {};
new Function('exports', ts.transpileModule(lire('src/lib/sondages/sondage-regles.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m);

// 30/12/2026, Loïc : « 1 3 4 tu peux les lancer » — 1 = sondage de disponibilités : des profils, des dates, un lien
// personnel, et les réponses rangées par date avec de quoi les ajouter à une journée.
const dest = (prenom, nom, repondu, dispos = []) => ({
  id: `d-${nom}`, figurantId: `f-${nom}`, prenom, nom, email: 'x@example.test', envoyeLe: '2026-12-30T10:00:00Z', erreur: null, relances: 0,
  reponduLe: repondu ? '2026-12-30T12:00:00Z' : null, dispos,
});
const SONDAGE = {
  id: 's1', projetId: 'p1', dates: ['2027-01-14', '2027-01-15'], message: null, createdAt: '2026-12-30T10:00:00Z',
  destinataires: [dest('Ana', 'ALPHA', true, ['2027-01-14', '2027-01-15']), dest('Bob', 'BETA', true, ['2027-01-15']), dest('Cléo', 'GAMMA', true, []), dest('Dan', 'DELTA', false)],
};

test('dates : au bon format, sans doublon, dans l\'ordre', () => {
  assert.deepEqual(m.datesValides(['2027-01-15', '2027-01-14', '2027-01-15', 'demain', '2027-13-40']), ['2027-01-14', '2027-01-15']);
  assert.equal(m.jourEcrit('2027-01-14'), 'Jeudi 14/01/2027');
  assert.equal(m.titreSondage(['2027-01-14']), '14/01/2027');
  assert.equal(m.titreSondage(['2027-01-14', '2027-01-15']), '14/01/2027 et 15/01/2027');
  assert.equal(m.titreSondage(['2027-01-14', '2027-01-15', '2027-01-20']), '3 dates du 14/01/2027 au 20/01/2027');
});

test('les réponses rangées par date, et qui n\'a pas répondu', () => {
  const { parDate, sansReponse } = m.reponsesParDate(SONDAGE);
  assert.deepEqual(parDate.map((d) => [d.date, d.disponibles.map((x) => x.nom), d.indisponibles.map((x) => x.nom)]), [
    ['2027-01-14', ['ALPHA'], ['BETA', 'GAMMA']],
    ['2027-01-15', ['ALPHA', 'BETA'], ['GAMMA']],
  ]);
  // Sans réponse : jamais compté « pas disponible ».
  assert.deepEqual(sansReponse.map((x) => x.nom), ['DELTA']);
  assert.equal(m.resumeSondage(SONDAGE), '3 réponses sur 4');
});

test('la réponse d\'une personne : une réponse par date, seules les dates demandées comptent', () => {
  assert.deepEqual(m.reponseValide(['2027-01-14', '2027-01-15'], { '2027-01-14': true, '2027-01-15': false, '2030-01-01': true }), { ok: true, dispos: ['2027-01-14'] });
  assert.equal(m.reponseValide(['2027-01-14', '2027-01-15'], { '2027-01-14': true }).ok, false);
  assert.equal(m.reponseValide(['2027-01-14'], { '2027-01-14': 'oui' }).ok, false);
});

test('le mail : vouvoiement, les dates en clair, le lien, et « pas encore une convocation »', () => {
  const { sujet, corps } = m.mailSondage('Tess', 'Projet X', ['2027-01-14', '2027-01-15'], 'https://exemple.test/sondage/abc', 'Journée de raccord.');
  assert.equal(sujet, 'Projet X — êtes-vous disponible ?');
  assert.match(corps, /^Bonjour Tess,/);
  assert.match(corps, /• Jeudi 14\/01\/2027\n• Vendredi 15\/01\/2027/);
  assert.match(corps, /Journée de raccord\./);
  assert.match(corps, /https:\/\/exemple\.test\/sondage\/abc/);
  assert.match(corps, /Ce n'est pas encore une convocation/);
  // Pas de tutoiement (« êtes » ne compte pas : on regarde les mots entiers, lettres accentuées comprises).
  assert.doesNotMatch(corps, /(?<![\p{L}])(tu|ton|tes|toi)(?![\p{L}])/iu);
  assert.match(m.mailSondage('Tess', 'Projet X', ['2027-01-14'], 'x', null).corps, /à la date suivante/);
});

test('le bilan d\'un envoi, en mots', () => {
  assert.equal(m.bilanEnvoiSondage({ envoyes: 12, sansEmail: 0, echecs: 0 }), '12 demandes envoyées.');
  assert.equal(m.bilanEnvoiSondage({ envoyes: 1, sansEmail: 2, echecs: 1 }), '1 demande envoyée · 2 profils sans email · ⚠️ 1 envoi en échec.');
});

test('les mails partent par paquets de 10 ; un paquet coupé ne bloque pas les suivants', async () => {
  const ids = Array.from({ length: 23 }, (_, i) => `d${i}`);
  const vus = [];
  const total = await m.envoyerParPaquets(ids, async (paquet) => {
    vus.push(paquet.length);
    if (vus.length === 2) throw new Error('coupure');
    return { bilan: { envoyes: paquet.length, sansEmail: 0, echecs: 0 } };
  });
  assert.deepEqual(vus, [10, 10, 3]);
  assert.deepEqual(total, { envoyes: 13, sansEmail: 0, echecs: 10 });
});

test('la base : deux tables fermées au public, lues par le serveur seulement', () => {
  const sql = lire('supabase/migrations/20261230000004_sondages_dispos.sql');
  for (const t of ['sondages_dispos', 'sondage_dispos_destinataires']) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security;`));
    assert.match(sql, new RegExp(`revoke all on table public\\.${t} from public, anon, authenticated;`));
    assert.match(sql, new RegExp(`grant all on public\\.${t} to service_role;`));
  }
  assert.match(sql, /token uuid not null unique default gen_random_uuid\(\)/);
  assert.match(sql, /unique \(sondage_id, figurant_id\)/);
});

test('les actions : accès au projet vérifié, jamais de fiche « Rôle », réponse publique bornée au lien', () => {
  const a = lire('src/lib/sondages/sondage-actions.ts');
  assert.match(a, /^"use server";/);
  // Chaque action de l'équipe vérifie l'accès au projet.
  assert.equal((a.match(/await checkProjetAccess\(/g) ?? []).length, 4);
  assert.match(a, /\.in\("id", ids\)\.eq\("est_comedien", false\)/);
  // Le mail part comme un message ordinaire : il est gardé dans l'historique de la fiche.
  assert.match(a, /recordFigurantMessage\(\{ figurantId: l\.figurant_id, corps, categorie: "libre", email, subject: sujet, projetId: sondage\.projet_id \}\)/);
  // Envoi et relance : par paquets, seulement les personnes sans réponse.
  assert.match(a, /ids\.length > SONDAGE_PAQUET/);
  assert.match(a, /\.eq\("sondage_id", sondageId\)\s+\.in\("id", ids\)\s+\.is\("repondu_le", null\)/);
  // Réponse publique : jeton vérifié, dates relues en base, « pas disponible » noté au calendrier de la fiche.
  const rep = a.slice(a.indexOf('export async function repondreSondage'));
  assert.match(rep, /if \(!UUID\.test\(token\)\) return \{ error: "Lien invalide\." \};/);
  assert.match(rep, /reponseValide\(dates, reponses \?\? \{\}\)/);
  assert.match(rep, /\.from\("figurant_indisponibilites"\)\s+\.upsert\(/);
  assert.doesNotMatch(rep, /checkProjetAccess|getCurrentProfile/);
});

test('les écrans : page publique sans compte, boutons francs, fenêtres de l\'équipe, guide', () => {
  assert.match(lire('src/middleware.ts'), /"\/sondage\/",/);
  const page = lire('src/app/sondage/[token]/page.tsx');
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /Ce n&apos;est pas encore une convocation\./);
  const rep = lire('src/components/sondages/reponse-sondage.tsx');
  assert.match(rep, /aria-pressed=\{reponses\[d\] === true\}/);
  assert.match(rep, /aria-pressed=\{reponses\[d\] === false\}/);
  assert.match(rep, /disabled=\{enCours \|\| !complet\}/);
  // Envoi en groupe : la fenêtre montre le mail avant l'envoi.
  assert.match(lire('src/components/sondages/demander-dispos.tsx'), /mailSondage\("Prénom", projetNom, choisies, "\(son lien personnel de réponse\)", message\)/);
  const reponses = lire('src/components/sondages/bouton-sondages.tsx');
  assert.match(reponses, /＋ Ajouter à une journée \(\{d\.disponibles\.length\}\)/);
  assert.match(reponses, /`🔔 Relancer les \$\{sansReponse\.length\} sans réponse` : "🔔 Relancer la personne sans réponse"/);
  // Retirer une demande passe par la fenêtre de confirmation du site.
  assert.match(reponses, /const ok = await confirmer\(\{\s+titre: `Retirer la demande du/);
  assert.match(lire('src/components/bookings/entete-projet.tsx'), /<BoutonSondages projetId=\{projetId\} projetNom=\{projet\.nom\} \/>/);
  assert.match(lire('src/components/figurants/figurants-trombi-grid.tsx'), /📅 Demander les disponibilités \(\{selected\.size\}\)/);
  assert.match(lire('src/components/bookings/bookings-table.tsx'), /onClick=\{\(\) => ouvrirOutil\("dispos"\)\}/);
  assert.match(lire('src/app/aide/page.tsx'), /<strong className="text-text">Demander les disponibilités<\/strong>/);
});
