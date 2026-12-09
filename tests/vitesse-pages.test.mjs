// Vitesse, suite (09/12/2026, demande de Loïc) : contrôle d'entrée de chaque page en un aller-retour, disponibilités
// d'une annonce en un seul appel, liste des profils des boutons « + Ajouter un profil » chargée seulement au clic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const MIGRATION = lire('../supabase/migrations/20261209000002_vitesse_pages.sql');
const transpiler = (src) =>
  ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

test('disponibilités : le bloc renvoyé par la base est relu en positions de jours', () => {
  const lib = {};
  new Function('require', 'exports', transpiler(lire('../src/lib/candidatures/dispos-annonce.ts')))(() => ({}), lib);
  assert.deepEqual(lib.lireBlocDispos({ a: '1,3,75', b: '2' }), [
    { candidature_id: 'a', positions: [1, 3, 75] },
    { candidature_id: 'b', positions: [2] },
  ]);
  assert.deepEqual(lib.lireBlocDispos({}), []);
  assert.deepEqual(lib.lireBlocDispos(null), []);
  assert.deepEqual(lib.lireBlocDispos({ a: 'x,0,2' }), [{ candidature_id: 'a', positions: [2] }]);
});

test('disponibilités : une seule fonction, réservée au serveur, même requête que dispos_par_candidature', () => {
  assert.match(MIGRATION, /create or replace function public\.dispos_annonce\(p_annonce_id uuid, p_dates uuid\[\]\)\s+returns jsonb/);
  assert.match(MIGRATION, /join public\.candidatures c on c\.id = d\.candidature_id and c\.annonce_id = p_annonce_id/);
  assert.match(MIGRATION, /where d\.disponible/);
  assert.match(MIGRATION, /revoke all on function public\.dispos_annonce\(uuid, uuid\[\]\) from public, anon, authenticated;/);
  assert.match(MIGRATION, /grant execute on function public\.dispos_annonce\(uuid, uuid\[\]\) to service_role;/);
  // L'ancienne fonction reste en place (code encore en ligne pendant le déploiement) et n'est plus réécrite.
  assert.doesNotMatch(MIGRATION, /function public\.dispos_par_candidature/);
  for (const f of ['../src/app/candidatures/page.tsx', '../src/lib/candidatures/actions.ts']) {
    const src = lire(f);
    assert.match(src, /lireDisposAnnonce\(supabase, annonceId, /, f);
    assert.doesNotMatch(src, /rpc\("dispos_par_candidature"/, f);
  }
});

test('session_equipe : session valable, compte non supprimé ni suspendu, réservée aux comptes connectés', () => {
  assert.match(MIGRATION, /create or replace function public\.session_equipe\(\)\s+returns jsonb/);
  assert.match(MIGRATION, /select case when public\.staff_session_is_current\(\) then/);
  assert.match(MIGRATION, /where u\.id = auth\.uid\(\)\s+and u\.deleted_at is null\s+and \(u\.banned_until is null or u\.banned_until <= now\(\)\)/);
  assert.match(MIGRATION, /revoke all on function public\.session_equipe\(\) from public, anon;/);
  assert.match(MIGRATION, /grant execute on function public\.session_equipe\(\) to authenticated;/);
  for (const champ of ['id', 'email', 'role', 'sections_autorisees', 'is_owner', 'comedien_pool_id', 'acces_complet', 'last_seen_at']) {
    assert.match(MIGRATION, new RegExp(`'${champ}', `), champ);
  }
});

test('contrôle d’entrée et getCurrentProfile : jeton vérifié sur place, session revérifiée en base', () => {
  for (const f of ['../src/middleware.ts', '../src/lib/auth/session.ts']) {
    const src = lire(f);
    assert.match(src, /supabase\.auth\.getClaims\(\)/, f);
    assert.match(src, /supabase\.rpc\("session_equipe"\)/, f);
    assert.doesNotMatch(src, /auth\.getUser\(\)/, f);
    assert.doesNotMatch(src, /rpc\("staff_session_is_current"\)/, f);
  }
  const mw = lire('../src/middleware.ts');
  // Session finie → déconnexion et retour à la connexion ; assistant·e hors de ses sections → accueil.
  assert.match(mw, /if \(sessionError \|\| !etat\) \{\s+await supabase\.auth\.signOut\(\);/);
  assert.match(mw, /etat\?\.role === "assistant" &&\s+!hasSectionAccess\(\{ role: "assistant", sectionsAutorisees: etat\.sections_autorisees \}/);
});

test('« + Ajouter un profil » : liste chargée au clic, avec les mêmes règles de confidentialité', () => {
  for (const f of ['../src/app/casting/page.tsx', '../src/app/bookings/documents/page.tsx', '../src/app/essayages/journee/page.tsx']) {
    assert.doesNotMatch(lire(f), /from\("figurants"\)\.select\("id, prenom, nom/, f);
  }
  for (const f of [
    '../src/components/casting/quick-add-figurant-casting.tsx',
    '../src/components/bookings/quick-add-figurant.tsx',
    '../src/components/essayages/quick-add-figurant-essayage.tsx',
  ]) {
    const src = lire(f);
    assert.match(src, /const choix = useChoixProfils\(\);/, f);
    assert.match(src, /choix\.charger\(\);/, f);
    assert.doesNotMatch(src, /figurants: FigurantOption\[\]/, f);
  }
  const action = lire('../src/lib/figurants/choix-actions.ts');
  assert.match(action, /^"use server";/);
  assert.match(action, /if \(!profile\) return \{ error:/);
  // Client soumis à la RLS (pas le client administrateur) + comédien·nes des autres équipes exclu·es.
  assert.match(action, /createServerSupabaseClient\(\)/);
  assert.doesNotMatch(action, /createAdminClient/);
  assert.match(action, /comedienPoolClause\(profile\)/);
  assert.match(action, /completerChoix\(data, profile,/);
});
