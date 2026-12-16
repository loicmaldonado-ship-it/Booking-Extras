// Casting présentiel « comme au Casting » (08/12/2026, demande de Loïc) : suivi de la convocation et de la réponse,
// statut du rôle, barre de sélection avec message à modèles, → Booking et vCards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

const code = ts.transpileModule(lire('../src/lib/casting-presentiel/message-template.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const lib = {};
new Function('require', 'exports', code)(() => ({}), lib);

test('lien « Bien reçu » juste avant la signature, ou à la fin sans signature', () => {
  const lien = 'https://bookingextras.fr/recu/presentiel/abc';
  assert.equal(
    lib.avecLienBienRecu('Bonjour\n\n{signature}', lien),
    `Bonjour\n\n👍 Merci de confirmer la bonne réception en un clic : ${lien}\n\n{signature}`,
  );
  assert.equal(lib.avecLienBienRecu('Bonjour', lien), `Bonjour\n\n👍 Merci de confirmer la bonne réception en un clic : ${lien}`);
  assert.match(lib.defaultPresentielConvocationMessage(), /\{signature\}$/);
});

test('migration : convocation envoyée, réponse et jeton unique', () => {
  const sql = lire('../supabase/migrations/20261208000002_presentiel_suivi.sql');
  assert.match(sql, /convocation_envoyee_le timestamptz/);
  assert.match(sql, /reponse_recue_le timestamptz/);
  assert.match(sql, /reponse_token uuid not null default gen_random_uuid\(\)/);
  assert.match(sql, /create unique index if not exists casting_presentiel_entries_reponse_token_key/);
});

test('page « Bien reçu » publique : confirme sur clic, jamais à l\'ouverture', () => {
  const action = lire('../src/lib/casting-presentiel/recu-actions.ts');
  assert.match(action, /\.eq\("reponse_token", token\)/);
  assert.match(action, /if \(!ligne\.reponse_recue_le\)/);
  const page = lire('../src/app/recu/presentiel/[token]/page.tsx');
  assert.match(page, /<BienRecuBouton token=\{token\} dejaConfirme=\{!!ligne\.reponse_recue_le\} presentiel \/>/);
  assert.doesNotMatch(page, /confirmerConvocationPresentiel/);
  assert.match(lire('../src/middleware.ts'), /"\/recu\/"/);
});

test('→ Booking depuis la journée : seulement les « Validé » de la journée, dans le rôle, accès vérifié', () => {
  const src = lire('../src/lib/casting/booking-actions.ts');
  const fn = src.slice(src.indexOf('export async function envoyerPresentielEnBooking'));
  assert.match(fn, /checkProjetAccess\(role\.projet_id\)/);
  assert.match(fn, /\.from\("casting_presentiel_entries"\)[\s\S]*\.eq\("role_id", roleId\)/);
  assert.match(fn, /entries\.some\(\(e\) => e\.statut !== "valide"\)/);
  assert.match(fn, /partenaireDeLEntree/);
  // Un rôle ne va jamais en booking : silhouettes et doublures seulement.
  assert.match(fn, /role\.categorie_cachet !== "silhouette" && role\.categorie_cachet !== "doublure"/);
});

test('journée : suivi sur la carte et actions de la barre comme au Casting', () => {
  const src = lire('../src/components/casting-presentiel/presentiel-journee-table.tsx');
  for (const attendu of ['📨 Convoqué·e le', 'cocher Convoqué·e', '✓ Répondu le', 'Casting : ', '💬 Message', '📇 vCards', '→ Booking', 'Autres modèles…', 'Sélectionner les validés']) {
    assert.ok(src.includes(attendu), attendu);
  }
  assert.match(src, /genererVcardsCasting\(ids, "presentiel"\)/);
  assert.match(src, /envoyerAvec=\{envoyerPresentielEnBooking\}/);
  assert.match(src, /role\.categorie_cachet === "silhouette" \|\| role\.categorie_cachet === "doublure"/);
  assert.match(src, /if \(convocation\) await noterConvocationPresentiel\(r\.id\)/);
  // Un message qui donne l'horaire compte comme convocation ; sinon on coche « Convoqué·e » à la main (10/12/2026).
  assert.match(src, /modeMessage === "convocation" \|\| message\.includes\("\{horaire\}"\)/);
  assert.match(src, /marquerConvocationPresentiel\(r\.id, !r\.convocation_envoyee_le\)/);
  const section = (lire('../src/components/casting/casting-role-section.tsx') + lire('../src/components/casting/actions-selection-role.tsx'));
  assert.match(section, /bulkMessage\.includes\("\{horaire\}"\)/);
  assert.match(section, /noterConvocations\(cles\)/, 'textos notés aussi');
  // La convocation ne repart pas d'elle-même à qui l'a déjà reçue.
  assert.match(src, /!\(modeMessage === "convocation" && r\.convocation_envoyee_le\)/);
  const vcards = lire('../src/lib/casting/vcards-actions.ts');
  assert.match(vcards, /casting_roles!casting_presentiel_entries_role_id_fkey\(nom\)/);
});
