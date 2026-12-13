import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const sansCommentaires = (sql) => sql.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');

// 10/12/2026, Loïc : « dans le cas où un agent nous propose un talent et il est déjà dans la base, ça fait quoi ? »
// La proposition crée une fiche de rôle sans compte ; si elle porte le nom d'un profil de la base, la carte du
// Casting le signale et une cheffe tranche. Jamais de fusion automatique sur un nom.
const m = sansCommentaires(lire('supabase/migrations/20261210000008_homonyme_fiche_role.sql'));
const fusion = m.slice(m.indexOf('function public.fusionner_fiche_role'));
const homonymes = m.slice(m.indexOf('function public.homonymes_base'), m.indexOf('function public.fusionner_fiche_role'));

test('homonymes : lus avec les droits de la personne connectée, entre une fiche de rôle sans compte et un profil avec compte', () => {
  assert.match(homonymes, /security invoker/);
  assert.match(homonymes, /m\.est_comedien and not m\.acces_compte and m\.cree_via_casting and not m\.sensible/);
  assert.match(homonymes, /k\.acces_compte and not k\.est_comedien/);
  // Prénom ET nom, sans accents ni majuscules ; un nom vide ne correspond à personne.
  assert.match(homonymes, /nom_normalise\(k\.nom\) = public\.nom_normalise\(m\.nom\)/);
  assert.match(homonymes, /nom_normalise\(k\.prenom\) = public\.nom_normalise\(m\.prenom\)/);
  assert.match(homonymes, /nom_normalise\(m\.nom\) <> ''/);
  // « Ce n'est pas elle » est retenu.
  assert.match(homonymes, /not \(k\.id = any \(m\.homonymes_ecartes\)\)/);
  assert.match(m, /revoke all on function public\.homonymes_base\(uuid\[\]\) from public, anon/);
});

test('fusion : réservée aux chef·fes, sur une fiche de rôle sans compte de leur équipe, vers un profil du même nom', () => {
  assert.match(fusion, /security definer set search_path = ''/);
  assert.match(fusion, /not public\.staff_session_is_current\(\)/);
  assert.match(fusion, /p\.id = auth\.uid\(\) and \(p\.is_owner or p\.role = 'chef'\)/);
  assert.match(fusion, /if not \(m\.est_comedien and not m\.acces_compte and m\.cree_via_casting\)/);
  assert.match(fusion, /if not \(public\.is_owner\(\) or m\.comedien_pool_id = public\.equipe_session\(\)\)/);
  assert.match(fusion, /if not \(k\.acces_compte and not k\.est_comedien\)/);
  assert.match(fusion, /nom_normalise\(m\.nom\) <> public\.nom_normalise\(k\.nom\)\s+or public\.nom_normalise\(m\.prenom\) <> public\.nom_normalise\(k\.prenom\)/);
  assert.match(m, /revoke all on function public\.fusionner_fiche_role\(uuid, uuid\) from public, anon/);
  assert.match(m, /grant execute on function public\.fusionner_fiche_role\(uuid, uuid\) to authenticated;/);
});

test('fusion : les cas délicats restent au compte propriétaire', () => {
  // Contact réservé, effacement en cours, compte, dossier de mineur·e, photo hors casting (elle irait dans la galerie
  // personnelle du profil, visible de toutes les équipes).
  assert.match(fusion, /if m\.sensible then/);
  assert.match(fusion, /m\.anonymise or m\.anonymisation_en_cours_at is not null or k\.anonymise/);
  assert.match(fusion, /from public\.figurant_comptes c where c\.figurant_id = m\.id/);
  assert.match(fusion, /public\.minor_dossiers d where d\.figurant_id in \(m\.id, k\.id\)/);
  assert.match(fusion, /public\.figurant_photos ph where ph\.figurant_id = m\.id and ph\.projet_id is null/);
});

test('fusion : le profil reste dans la base commune, l’équipe est notée, l’agent n’écrase rien', () => {
  // Les vérifications passent avant le moindre changement.
  assert.ok(fusion.indexOf('ph.projet_id is null') < fusion.indexOf('update public.casting_entries'));
  assert.match(fusion, /sans_agent := coalesce\(k\.agent_nom, k\.agent_email, k\.agent_telephone, k\.agent_agence\) is null/);
  assert.match(fusion, /agent_nom = case when sans_agent then m\.agent_nom else f\.agent_nom end/);
  assert.match(fusion, /unnest\(coalesce\(f\.equipes_comedien, '\{\}'::uuid\[\]\) \|\| m\.comedien_pool_id\)/);
  // Ni est_comedien ni comedien_pool_id ne sont touchés sur le profil gardé.
  const maj = fusion.slice(fusion.indexOf('update public.figurants f'), fusion.indexOf('delete from public.figurants where id = m.id'));
  assert.doesNotMatch(maj, /est_comedien\s*=|comedien_pool_id\s*=|acces_compte\s*=/);
  // Un seul lien par libellé : celui du profil reste, l'autre est gardé dans les notes du rôle.
  assert.match(fusion, /kl\.label = l\.label or kl\.url = l\.url/);
  assert.match(fusion, /' \(fiche proposée\) : '/);
});

test('page : alerte sur la carte, deux réponses, confirmation avant de réunir', () => {
  const alerte = lire('src/components/casting/alerte-homonyme.tsx');
  assert.match(alerte, /Même nom qu&apos;un profil de la base/);
  assert.match(alerte, /C&apos;est la même personne/);
  assert.match(alerte, /Ce n&apos;est pas elle/);
  // Réunir passe par une fenêtre de confirmation ; le bouton de la carte ne fait qu'ouvrir la fenêtre.
  assert.match(alerte, /<Modale\s+titre="Réunir les deux fiches \?"/);
  assert.match(alerte, /onClick=\{\(\) => \{ setErreur\(null\); setAConfirmer\(p\); \}\}/);
  assert.match(alerte, /homonymes\.peutFusionner &&/);
  assert.match(alerte, /On ne peut pas revenir en arrière/);
  const actions = lire('src/lib/casting/homonymes-actions.ts');
  assert.match(actions, /!profile\.isOwner && profile\.role !== "chef"/);
  // La fusion passe par la session de la personne (la base revérifie tout), jamais par le client administrateur.
  assert.match(actions, /\(await createServerSupabaseClient\(\)\)\.rpc\("fusionner_fiche_role"/);
  assert.match(lire('src/lib/casting/homonymes.ts'), /createServerSupabaseClient\(\);[\s\S]*rpc\("homonymes_base"/);
  assert.match(lire('src/components/casting/casting-entry-manage-card.tsx'), /\{homonymes && <AlerteHomonyme homonymes=\{homonymes\} \/>\}/);
});

test('page d’agence : cachée aux équipes qui ne voient pas la partie rôle', async () => {
  const { sansLienDeRole, LIEN_PAGE_COMEDIEN } = await import('../src/lib/figurants/comedien-privacy.ts');
  const liens = [{ label: LIEN_PAGE_COMEDIEN, url: 'a' }, { label: 'Bande démo', url: 'b' }];
  assert.deepEqual(sansLienDeRole(liens, true), liens);
  assert.deepEqual(sansLienDeRole(liens, false), [{ label: 'Bande démo', url: 'b' }]);
  // Même libellé que celui posé par la proposition d'agent.
  assert.match(lire('src/lib/casting/agents-fiche.ts'), /label: "Page comédien·ne", url: p\.lien_page/);
  assert.equal(LIEN_PAGE_COMEDIEN, 'Page comédien·ne');
  for (const f of ['src/app/figurants/[id]/page.tsx', 'src/app/figurants/[id]/modifier/page.tsx', 'src/lib/figurants/edit.ts']) {
    assert.match(lire(f), /sansLienDeRole\(/, f);
  }
});

test('aide : le chapitre des propositions d’agent explique l’alerte', () => {
  const aide = lire('src/app/aide/page.tsx');
  assert.match(aide, /Même nom qu&apos;un profil de la base/);
  assert.match(aide, /Rien n&apos;est jamais réuni tout seul/);
});

test('fusion : les photos hors casting de la fiche proposée deviennent des photos de casting de son rôle (11/12)', () => {
  const n = sansCommentaires(lire('supabase/migrations/20261211000010_fusion_photos_en_casting.sql'));
  assert.doesNotMatch(n, /fusion à faire par le compte propriétaire\.' using errcode = '23514', hint = 'proprietaire';\s*end if;\s*-- /);
  assert.match(n, /set type = 'casting', projet_id = e\.projet_id, casting_entry_id = e\.id/);
  assert.match(n, /where ce\.figurant_id = m\.id order by ce\.created_at desc/);
  assert.match(n, /hint = 'photos_sans_role'/);
  assert.ok(n.indexOf("set type = 'casting'") < n.indexOf('for relation in'), 'photos rangées avant le transfert');
});

// 13/12/2026 : sur le vrai site, la page Casting mettait 6,6 s pour 330 profils. Avec les règles d'accès de la table,
// Postgres ne peut pas se servir de l'index sur nom_normalise() et relisait toute la base pour chaque fiche.
test('homonymes : la base est lue une seule fois par appel, pas une fois par fiche de rôle', () => {
  const rapide = sansCommentaires(lire('supabase/migrations/20261213000001_homonymes_rapides.sql'));
  // Mêmes droits, même périmètre, même résultat qu'à l'origine.
  assert.match(rapide, /language sql stable security invoker set search_path = '' set enable_nestloop = off/);
  assert.match(rapide, /m\.est_comedien and not m\.acces_compte and m\.cree_via_casting and not m\.sensible/);
  assert.match(rapide, /k\.acces_compte and not k\.est_comedien/);
  assert.match(rapide, /not \(k\.id = any \(m\.homonymes_ecartes\)\)/);
  assert.match(rapide, /nom_normalise\(m\.nom\) <> ''/);
  // Le nom des fiches demandées est calculé une fois, puis rapproché de la base par hachage.
  assert.match(rapide, /with fiches as materialized \(/);
  assert.match(rapide, /nom_normalise\(k\.nom\) = m\.cle_nom\s+and public\.nom_normalise\(k\.prenom\) = m\.cle_prenom/);
  assert.match(rapide, /revoke all on function public\.homonymes_base\(uuid\[\]\) from public, anon;/);
  assert.match(rapide, /grant execute on function public\.homonymes_base\(uuid\[\]\) to authenticated;/);
  // La vitesse et les résultats sont vérifiés sur une vraie base par tests/homonymes-rapides-local.sql.
  assert.match(lire('tests/homonymes-rapides-local.sql'), /assert duree < interval '2 seconds'/);
  // Côté page : les lots partent ensemble.
  assert.match(lire('src/lib/casting/homonymes.ts'), /await Promise\.all\(lots\.map\(\(lot\) => supabase\.rpc\("homonymes_base", \{ p_ids: lot \}\)\)\)/);
});
