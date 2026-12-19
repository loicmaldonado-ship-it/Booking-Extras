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

test('Base Profils : onglet Rôle = fiches du pool + profils castés par l\'équipe ; onglet Profils = toute la base commune', () => {
  const q = lire('src/lib/figurants/query.ts');
  assert.match(q, /and\(est_comedien\.eq\.true,comedien_pool_id\.eq\.\$\{pool\}\),and\(est_comedien\.eq\.false,acces_compte\.eq\.true,equipes_comedien\.cs\.\{\$\{pool\}\}\)/);
  // 10/12/2026 : un profil casté par une autre équipe reste dans la base commune.
  assert.match(q, /\} else \{\s*query = query\.eq\("est_comedien", false\);\s*\}/);
  assert.doesNotMatch(q, /aussi_comedien/);
});

test('fiche : pastilles Profil + Rôle, case dans le formulaire', () => {
  assert.match(lire('src/app/figurants/[id]/page.tsx'), /estComedienDeLEquipe\(figurant, comedienPoolIdFor\(profile\)\)/);
  assert.match(lire('src/components/figurants/figurant-form.tsx'), /name="aussi_comedien"/);
  assert.match(lire('src/components/figurants/figurant-form.tsx'), /useState\(figurant\?\.comedien_de_mon_equipe \?\? false\)/);
  assert.match(lire('src/components/figurants/figurant-form.tsx'), /checked=\{aussiComedien\}/);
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
  // 10/12/2026 : toujours reprise, même castée par une autre équipe (elle est visible de toutes).
  assert.doesNotMatch(f, /equipes_comedien/);
  const rapide = lire('src/lib/casting/ajout-rapide-actions.ts');
  assert.match(rapide, /const ficheCompte = await ficheAvecCompteParEmail\(supabase, email\);/);
  assert.match(rapide, /if \(ficheCompte && role\.categorie_cachet === "role"\) await marquerComedienEquipe\(supabase, ficheCompte\.id, equipe\);/);
  assert.match(rapide, /if \(!ficheCompte && photo instanceof File/);
  const rejoindre = lire('src/lib/casting/rejoindre-actions.ts');
  assert.match(rejoindre, /const ficheCompte = await ficheAvecCompteParEmail\(supabase, email\);/);
  assert.match(rejoindre, /ficheCompte \? \{ data: ficheCompte \} : await existanteQuery\.maybeSingle\(\)/);
});

test('comédien·ne de l\'équipe : colonne, fonction réservée au serveur ; la règle « privée à l\'équipe » du 07/12 est levée le 10/12', () => {
  const m = lire('supabase/migrations/20261207000003_comedien_prive_equipe.sql');
  assert.match(m, /add column if not exists equipes_comedien uuid\[\]/);
  assert.match(m, /acces_compte and public\.voit_base_profils\(\)\s*and \(equipes_comedien is null or public\.equipe_session\(\) = any \(equipes_comedien\)\)/);
  assert.equal((m.match(/f\.equipes_comedien is null or public\.equipe_session\(\) = any \(f\.equipes_comedien\)/g) ?? []).length, 2);
  assert.match(m, /revoke all on function public\.marquer_comedien_equipe\(uuid, uuid, boolean\) from public, anon, authenticated;/);
  assert.match(m, /and \(f\.equipes_comedien is null or new\.comedien_pool_id = any \(f\.equipes_comedien\)\)/);
  // Les équipes d'une fiche ne partent jamais au navigateur.
  assert.match(lire('src/lib/figurants/edit.ts'), /const \{ equipes_comedien, \.\.\.reste \} = /);
});

// 19/12/2026 (Loïc) : la section Agent apparaît aussi quand « Fait aussi des rôles » est cochée.
test('fiche : section Agent pour une fiche Rôle OU « Fait aussi des rôles », tranche d\'âge pour une fiche Rôle seulement', () => {
  const f = lire('src/components/figurants/figurant-form.tsx');
  assert.match(f, /\{\(estComedien \|\| aussiComedien\) && \(/);
  assert.match(f, /\{estComedien && \(\s*<Field label="Tranche d'âge \(optionnel\)">/);
});

test('modifier une fiche : un agent caché à cette équipe n\'est jamais écrasé par des champs vides', () => {
  const a = lire('src/lib/figurants/actions.ts');
  assert.match(a, /const agentCache =\s*!voitPartieRole\(actuel, actor\) &&/);
  assert.match(a, /if \(!formData\.has\("agent_nom"\) \|\| agentCache\) \{/);
  assert.match(a, /select\("email, est_comedien, acces_compte, sensible, equipes_comedien, agent_nom, agent_email, agent_telephone, agent_agence"\)/);
});

test('créer une fiche avec « Fait aussi des rôles » la met dans l\'onglet Rôle de l\'équipe', () => {
  assert.match(lire('src/lib/figurants/actions.ts'), /if \(!payload\.est_comedien && formData\.get\("aussi_comedien"\) === "on"\) \{\s*await marquerComedienEquipe\(supabase, data\.id, comedienPoolIdFor\(await getCurrentProfile\(\)\)\);/);
});
