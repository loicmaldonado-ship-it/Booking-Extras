import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const sansCommentaires = (sql) => sql.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');

// 10/12/2026, Loïc : le contact de certains profils ne doit être vu « de personne d'autre que nous » (lui, Mathieu,
// Marie, Jodie, sans les assistant·es). Le contact quitte la fiche pour une table réservée.
const m = sansCommentaires(lire('supabase/migrations/20261210000007_profils_sensibles.sql'));

test('comptes désignés : colonne protégée comme le rôle, jamais modifiable par le compte lui-même', () => {
  assert.match(m, /add column if not exists voit_profils_sensibles boolean not null default false/);
  assert.match(m, /or new\.voit_profils_sensibles is distinct from old\.voit_profils_sensibles/);
  // Le reste de la protection n'est pas perdu en la réécrivant.
  for (const champ of ['acces_complet', 'role', 'is_owner', 'comedien_pool_id', 'sections_autorisees', 'email']) {
    assert.match(m, new RegExp(`new\\.${champ} is distinct from old\\.${champ}`));
  }
  // La désignation est faite avant que la colonne ne soit protégée.
  assert.ok(m.indexOf('set voit_profils_sensibles = true') < m.indexOf('create or replace function public.prevent_profile_privilege_escalation'));
  assert.match(m, /staff_session_is_current\(\)\s+and exists \(select 1 from public\.profiles p where p\.id = auth\.uid\(\) and p\.voit_profils_sensibles\)/);
});

test('coffre : fermé à tous sauf aux comptes désignés, en lecture comme en écriture', () => {
  assert.match(m, /alter table public\.figurant_contacts_reserves enable row level security/);
  assert.match(m, /revoke all on public\.figurant_contacts_reserves from public, anon/);
  assert.match(m, /for all to authenticated\s+using \(\(select public\.voit_profils_sensibles\(\)\)\)\s+with check \(\(select public\.voit_profils_sensibles\(\)\)\)/);
  assert.equal((m.match(/create policy/g) ?? []).length, 1);
});

test('fiche sensible : aucun parcours ne peut y réécrire un contact, ni lui donner un compte', () => {
  assert.match(m, /before insert or update on public\.figurants\s+for each row execute function public\.vider_contact_profil_sensible\(\)/);
  for (const champ of ['email', 'telephone', 'adresse', 'email_myrole', 'lat', 'lng', 'geo_cle']) {
    assert.match(m, new RegExp(`new\\.${champ} := null;`));
  }
  assert.match(m, /if new\.sensible then\s+if new\.acces_compte then\s+raise exception/);
});

test('réserver / rendre : vérifié par la base, d\'un seul tenant, refusé si la fiche a un compte', () => {
  const f = m.slice(m.indexOf('create or replace function public.reserver_contact_profil'));
  assert.match(f, /if not public\.voit_profils_sensibles\(\) then\s+raise exception/);
  assert.match(f, /if f\.acces_compte then\s+raise exception[^;]+hint = 'a_un_compte'/);
  assert.ok(f.indexOf('insert into public.figurant_contacts_reserves') < f.indexOf('update public.figurants set sensible = true'));
  assert.ok(f.indexOf('set sensible = false, email = c.email') < f.indexOf('delete from public.figurant_contacts_reserves'));
  assert.match(f, /revoke all on function public\.reserver_contact_profil\(uuid, boolean\) from public, anon/);
});

test('application : le coffre est toujours lu avec la session de la personne connectée', () => {
  const s = lire('src/lib/figurants/sensibles.ts');
  const lecture = s.slice(s.indexOf('export async function contactsReserves'), s.indexOf('export function avecContactReserve'));
  assert.match(lecture, /createServerSupabaseClient\(\)/);
  assert.doesNotMatch(lecture, /createAdminClient/);
  // Seule exception : retrouver une fiche par email dans un lien de casting, qui ne renvoie que l'identifiant.
  const parEmail = s.slice(s.indexOf('export async function ficheSensibleParEmail'));
  assert.match(parEmail, /\.select\("figurant_id"\)/);
  assert.match(parEmail, /\.select\("id, prenom"\)/);
  assert.match(parEmail, /\.eq\("sensible", true\)\s*\.eq\("est_comedien", true\)\s*\.eq\("comedien_pool_id", equipeId\)/);
});

test('fiche et formulaire : contact remis en place pour un compte désigné, champs fermés pour les autres', () => {
  const page = lire('src/app/figurants/[id]/page.tsx');
  assert.match(page, /ficheRole\.sensible && voitSensibles \? avecContactReserve\(ficheRole, \(await contactsReserves\(\[id\]\)\)\.get\(id\)\) : ficheRole/);
  assert.match(page, /\{voitSensibles && !figurant\.acces_compte && \(\s*<ContactReserve/);
  const form = lire('src/components/figurants/figurant-form.tsx');
  assert.equal((form.match(/disabled=\{contactMasque\}/g) ?? []).length, 4);
  const a = lire('src/lib/figurants/actions.ts');
  assert.match(a, /if \(actuel\.sensible && formData\.has\("email"\) && \(await voitProfilsSensibles\(\)\)\) \{/);
  assert.match(a, /await createServerSupabaseClient\(\)\)\.from\("figurant_contacts_reserves"\)\.upsert\(/);
});

test('envois : mail et texto retrouvent le contact réservé pour un compte désigné ; les autres sont prévenus', () => {
  const msg = lire('src/lib/candidats/messaging.ts');
  assert.match(msg, /if \(reserve\) \{\s*person\.email = reserve;\s*if \(sansDestinataire\) emailDemande = reserve;\s*\} else if \(sansDestinataire\) \{\s*return \{ error:/);
  assert.match(msg, /MESSAGE_CONTACT_RESERVE/);
  const fiche = lire('src/lib/figurants/messages-actions.ts');
  assert.match(fiche, /figurant\.email = \(await contactsReserves\(\[figurantId\]\)\)\.get\(figurantId\)\?\.email \?\? null;/);
  const textos = lire('src/lib/textos/actions.ts');
  assert.match(textos, /lignesTextos\(profile\.id, await avecNumerosReserves\(destinataires\)\)/);
});

test('liens de casting : l\'email d\'un profil sensible reprend sa fiche au lieu d\'en créer une seconde', () => {
  assert.match(lire('src/lib/casting/rejoindre-actions.ts'), /const existante = trouvee \?\? \(await ficheSensibleParEmail\(supabase, email, poolId\)\);/);
  assert.match(lire('src/lib/casting/ajout-rapide-actions.ts'), /existante\?\.id \?\? \(await ficheSensibleParEmail\(supabase, email, poolId\)\)\?\.id \?\? null/);
});
