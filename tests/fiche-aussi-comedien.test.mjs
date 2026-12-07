import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('migration : aussi_comedien remplacée par equipes_comedien, rattrapée puis supprimée', () => {
  const m = lire('supabase/migrations/20261207000004_supprimer_aussi_comedien.sql');
  assert.ok(m.indexOf('set equipes_comedien') < m.indexOf('drop column if exists aussi_comedien'));
  assert.match(m, /f\.aussi_comedien and not f\.est_comedien and f\.equipes_comedien is null/);
});

test('envoi vers un rôle : la personne reste sur SA fiche, cochée aussi comédien·ne (plus de deuxième fiche)', () => {
  const a = lire('src/lib/casting/actions.ts');
  assert.match(a, /const targetFigurantId = figurantId;/);
  assert.match(a, /marquerComedienEquipe\(supabase, figurantId, await cleEquipeProjet\(supabase, projetId\)\)/);
  assert.doesNotMatch(a, /findOrCreateComedienTwin/);
  assert.match(lire('src/lib/casting/rejoindre-actions.ts'), /marquerComedienEquipe\(supabase, figurantId, await cleEquipeProjet\(supabase, role\.projet_id\)\)/);
  assert.match(lire('src/app/candidatures/[id]/page.tsx'), /const bookingFigurantId = f\.id;/);
  assert.equal(existsSync(new URL('../src/lib/figurants/comedien-twin.ts', import.meta.url)), false);
});

test('Base Profils : onglet Comédien·nes = fiches du pool + figurant·es castées par l\'équipe ; onglet Figurant·es sans les fiches privées d\'une autre équipe', () => {
  const q = lire('src/lib/figurants/query.ts');
  assert.match(q, /and\(est_comedien\.eq\.true,comedien_pool_id\.eq\.\$\{pool\}\),and\(est_comedien\.eq\.false,acces_compte\.eq\.true,equipes_comedien\.cs\.\{\$\{pool\}\}\)/);
  assert.match(q, /query = query\.eq\("est_comedien", false\);\s*if \(pool\) query = query\.or\(`equipes_comedien\.is\.null,equipes_comedien\.cs\.\{\$\{pool\}\}`\);/);
  assert.doesNotMatch(q, /aussi_comedien/);
});

test('fiche : badges Figurant·e + Comédien·ne, case dans le formulaire', () => {
  assert.match(lire('src/app/figurants/[id]/page.tsx'), /estComedienDeLEquipe\(figurant, comedienPoolIdFor\(profile\)\)/);
  assert.match(lire('src/components/figurants/figurant-form.tsx'), /name="aussi_comedien"/);
  assert.match(lire('src/components/figurants/figurant-form.tsx'), /defaultChecked=\{figurant\?\.comedien_de_mon_equipe \?\? false\}/);
  assert.match(lire('src/lib/figurants/actions.ts'), /marquerComedienEquipe\(supabase, id, comedienPoolIdFor\(actor\), formData\.get\("aussi_comedien"\) === "on"\)/);
});

test('archivage d\'un projet : les fichiers des profils temporaires repris sur une autre fiche restent au stockage', () => {
  const src = lire('src/lib/projets/actions.ts');
  assert.match(src, /\.neq\("figurant_id", figurant\.id\)/);
  assert.match(src, /const aEffacer = chemins\.filter\(\(c\) => !gardes\.has\(c\)\)/);
});

test('garde-fou : la base refuse une fiche comédien·ne qui porte l\'email d\'une fiche avec compte', () => {
  const m = lire('supabase/migrations/20261207000002_garde_fou_fiche_comedien.sql');
  assert.match(m, /before insert or update of email, est_comedien on public\.figurants/);
  assert.match(m, /f\.acces_compte and not f\.est_comedien and lower\(f\.email\) = lower\(btrim\(new\.email\)\)/);
  assert.match(m, /new\.email is not distinct from old\.email and new\.est_comedien is not distinct from old\.est_comedien/);
  assert.match(m, /security definer/);
});

test('ajout rapide et lien public : un email avec compte reprend la fiche avec compte (aussi comédien·ne)', () => {
  const f = lire('src/lib/figurants/fiche-compte.ts');
  assert.match(f, /\.eq\("acces_compte", true\)\s*\.eq\("est_comedien", false\)/);
  assert.match(f, /if \(data\.equipes_comedien && !\(equipeId && data\.equipes_comedien\.includes\(equipeId\)\)\) return null;/);
  const rapide = lire('src/lib/casting/ajout-rapide-actions.ts');
  assert.match(rapide, /const ficheCompte = await ficheAvecCompteParEmail\(supabase, email, equipe\);/);
  assert.match(rapide, /if \(ficheCompte && role\.categorie_cachet === "role"\) await marquerComedienEquipe\(supabase, ficheCompte\.id, equipe\);/);
  assert.match(rapide, /if \(!ficheCompte && photo instanceof File/);
  const rejoindre = lire('src/lib/casting/rejoindre-actions.ts');
  assert.match(rejoindre, /const ficheCompte = await ficheAvecCompteParEmail\(supabase, email, poolId\);/);
  assert.match(rejoindre, /ficheCompte \? \{ data: ficheCompte \} : await existanteQuery\.maybeSingle\(\)/);
});

test('comédien·ne privé·e à l\'équipe : colonne, règles de lecture, listes de choix, fonction réservée au serveur', () => {
  const m = lire('supabase/migrations/20261207000003_comedien_prive_equipe.sql');
  assert.match(m, /add column if not exists equipes_comedien uuid\[\]/);
  assert.match(m, /acces_compte and public\.voit_base_profils\(\)\s*and \(equipes_comedien is null or public\.equipe_session\(\) = any \(equipes_comedien\)\)/);
  assert.equal((m.match(/f\.equipes_comedien is null or public\.equipe_session\(\) = any \(f\.equipes_comedien\)/g) ?? []).length, 2);
  assert.match(m, /revoke all on function public\.marquer_comedien_equipe\(uuid, uuid, boolean\) from public, anon, authenticated;/);
  assert.match(m, /and \(f\.equipes_comedien is null or new\.comedien_pool_id = any \(f\.equipes_comedien\)\)/);
  // Listes en service_role (Base Profils, recherche, carte) : même filtre via la clause partagée.
  assert.match(lire('src/lib/figurants/comedien-privacy.ts'), /and\(est_comedien\.eq\.false,or\(equipes_comedien\.is\.null,equipes_comedien\.cs\.\{\$\{poolId\}\}\)\),comedien_pool_id\.eq\.\$\{poolId\}/);
  // Les équipes d'une fiche ne partent jamais au navigateur.
  assert.match(lire('src/lib/figurants/edit.ts'), /const \{ equipes_comedien, \.\.\.reste \} = figurant;/);
});
