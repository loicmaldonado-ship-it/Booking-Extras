import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const regles = {};
new Function('exports', ts.transpileModule(lire('src/lib/corbeille/regles.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(regles);

// 29/12/2026, Loïc : « Les 6 sont de bonnes idées » — 2. Corbeille de 30 jours : un rôle, une journée ou une fiche
// supprimé·e se restaure d'un clic au lieu de disparaître (le rôle « Chauffeur de taxi » du 15/12).
test('corbeille : 30 jours, décompte et libellés', () => {
  const maintenant = new Date('2026-12-29T12:00:00Z');
  assert.equal(regles.CORBEILLE_JOURS, 30);
  assert.equal(regles.limiteCorbeille(maintenant), '2026-11-29T12:00:00.000Z');
  assert.equal(regles.joursRestants('2026-12-29T11:00:00Z', maintenant), 30);
  assert.equal(regles.joursRestants('2026-12-01T12:00:00Z', maintenant), 2);
  assert.equal(regles.joursRestants('2026-11-29T13:00:00Z', maintenant), 1);
  assert.equal(regles.joursRestants('2026-11-01T00:00:00Z', maintenant), 0);
  assert.equal(regles.libelleReste(12), 'encore 12 jours pour restaurer');
  assert.equal(regles.libelleReste(1), 'dernier jour pour restaurer');
  assert.equal(regles.dateCourte('2026-12-19'), '19/12/2026');
  // Le genre est dit par un emoji et un mot, pas par une couleur.
  for (const g of ['role', 'journee', 'bookings', 'fiche']) assert.ok(regles.GENRES_CORBEILLE[g].emoji && regles.GENRES_CORBEILLE[g].nom);
});

test('corbeille : titres des retraits et messages de restauration', () => {
  assert.deepEqual(regles.titreRetrait(['Alex MARTIN'], ['2026-12-19']), { titre: 'Alex MARTIN — retiré·e du 19/12/2026', detail: null });
  const trois = regles.titreRetrait(['A UN', 'B DEUX', 'C TROIS'], ['2026-12-19']);
  assert.equal(trois.titre, '3 personnes retirées du 19/12/2026');
  assert.equal(trois.detail, 'A UN, B DEUX, C TROIS');
  const huit = regles.titreRetrait(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], ['2026-12-19', '2026-12-20']);
  assert.equal(huit.titre, '8 personnes retirées de 2 journées');
  assert.equal(huit.detail, 'a, b, c, d, e, f et 2 de plus');

  assert.match(regles.messageRestauration('bookings', { racines: 3, lignes: 5, laissees: 0 }), /^♻️ 3 personnes remises dans la journée/);
  assert.match(regles.messageRestauration('bookings', { racines: 2, lignes: 2, laissees: 1 }), /1 élément n'a pas pu revenir/);
  assert.match(regles.messageRestauration('role', { racines: 1, lignes: 17, laissees: 0 }), /Rôle restauré avec 16 éléments/);
  assert.match(regles.messageEchec('role', 'doublon'), /Un rôle du même nom existe déjà/);
  assert.match(regles.messageEchec('journee', 'doublon'), /Une journée existe déjà à cette date/);
  assert.match(regles.messageEchec('bookings', 'lien'), /n'existe plus/);
  assert.match(regles.messageEchec('fiche', 'autre'), /Rien n'a été modifié/);
  assert.equal(regles.causeEchec('ERROR: corbeille_rien:doublon'), 'doublon');
  assert.equal(regles.causeEchec('autre chose'), null);
});

test('corbeille : table fermée, fonctions réservées au serveur, copie par le catalogue', () => {
  const m = lire('supabase/migrations/20261229000004_corbeille.sql');
  assert.match(m, /genre text not null check \(genre in \('role', 'journee', 'bookings', 'fiche'\)\)/);
  assert.match(m, /projet_id uuid references public\.projets\(id\) on delete cascade/);
  assert.match(m, /alter table public\.corbeille enable row level security;/);
  assert.match(m, /grant all on public\.corbeille to service_role;/);
  assert.doesNotMatch(m, /create policy/);
  for (const f of ['corbeille_capturer(text, uuid[])', 'corbeille_restaurer(uuid)']) {
    assert.ok(m.includes(`revoke all on function public.${f} from public, anon, authenticated;`), f);
    assert.ok(m.includes(`grant execute on function public.${f} to service_role;`), f);
  }
  assert.equal((m.match(/security definer\s+set search_path = public, pg_temp/g) ?? []).length, 2);
  // Tables liées lues dans le catalogue : « cascade » = lignes copiées, « set null » = liens à renouer.
  assert.match(m, /and c\.confdeltype in \('c', 'n'\)/);
  // Noms de tables et de colonnes toujours passés par %I, et tables vérifiées avant usage.
  assert.doesNotMatch(m, /public\.%s/);
  assert.match(m, /if to_regclass\(format\('public\.%I', v_table\)\) is null then/);
  // Rien de principal ne revient : tout est annulé, la copie reste.
  assert.match(m, /if v_racines = 0 then[\s\S]{0,200}raise exception 'corbeille_rien:%'/);
  assert.match(m, /delete from public\.corbeille where id = p_id;\s*return jsonb_build_object\('racines'/);
});

test('corbeille : chaque suppression copie d\'abord, et annule la copie si la suppression échoue', () => {
  const role = lire('src/lib/casting/actions.ts');
  const corps = role.slice(role.indexOf('export async function deleteCastingRole'), role.indexOf('// Crée juste l\'entrée'));
  assert.ok(corps.indexOf('mettreALaCorbeille(supabase, {') < corps.indexOf('.from("casting_roles").delete()'));
  assert.match(corps, /if \(copie\.error\) return \{ error: `\$\{copie\.error\} Rien n'a été supprimé ; réessaie\.` \};/);
  assert.match(corps, /if \(deleteError\) \{\s*await oublierCorbeille\(supabase, copie\.id\);/);
  // Les vidéos et le PDF ne sont plus effacés à la suppression : ils partent avec la copie, à la purge.
  assert.doesNotMatch(corps, /storage\.from\(/);
  assert.match(corps, /\{ bucket: "casting-videos", chemins: allPaths \}/);
  // La sécurité du 15/12 (écrire le nom du rôle) est toujours là, avant la copie.
  assert.ok(corps.indexOf('nomDeRoleConfirme(nomSaisi, role.nom)') < corps.indexOf('mettreALaCorbeille'));

  const b = lire('src/lib/bookings/actions.ts');
  const retrait = b.slice(b.indexOf('export async function retirerBookings'), b.indexOf('export async function bulkUpdateBookings'));
  assert.ok(retrait.indexOf('mettreALaCorbeille(supabase, {') < retrait.indexOf('.from("bookings").delete()'));
  assert.match(retrait, /if \(copie\.error\) return \{ retires: 0, error: `\$\{copie\.error\} Personne n'a été retiré\.` \};/);
  assert.match(retrait, /await oublierCorbeille\(supabase, copie\.id\);/);
  const journee = b.slice(b.indexOf('export async function deleteJournee'), b.indexOf('export async function updateTotalJournee'));
  assert.ok(journee.indexOf('mettreALaCorbeille(supabase, {') < journee.indexOf('.from("journees").delete()'));
  assert.match(journee, /sauf: \["pieces_jointes"\]/);
  const un = b.slice(b.indexOf('export async function deleteBooking'), b.indexOf('async function checkDropCandidatureReferences'));
  assert.ok(un.indexOf('mettreALaCorbeille(supabase, {') < un.indexOf('.from("bookings").delete()'));

  const f = lire('src/lib/figurants/actions.ts');
  const fiche = f.slice(f.indexOf('async function deleteUnusedFigurantSecurely'), f.indexOf('export async function deleteFigurant'));
  assert.ok(fiche.indexOf('mettreALaCorbeille(admin, {') < fiche.indexOf('rpc("delete_unused_figurant"'));
  assert.match(fiche, /if \(error\) \{\s*await oublierCorbeille\(admin, copie\.id\);/);
  // Toujours réservé au compte propriétaire, avant toute copie.
  assert.ok(fiche.indexOf('if (!actor?.isOwner)') < fiche.indexOf('mettreALaCorbeille'));
});

test('corbeille : droits, fenêtre, purge de nuit, guide', () => {
  const a = lire('src/lib/corbeille/actions.ts');
  // Projet : accès au projet. Fiche (sans projet) : compte propriétaire.
  assert.match(a, /if \(projetId\) return checkProjetAccess\(projetId\);\s*return profile\.isOwner \? null : "Non autorisé\.";/);
  for (const action of ['restaurerDeLaCorbeille', 'effacerDeLaCorbeille']) {
    const corps = a.slice(a.indexOf(`export async function ${action}`));
    assert.match(corps.slice(0, 300), /const ctx = await element\(id\);\s*if \("error" in ctx\) return \{ error: ctx\.error \};/, action);
  }
  assert.match(a, /const refus = await droitSur\(data\.projet_id\);/);
  assert.match(a, /\.gt\("supprime_le", limiteCorbeille\(new Date\(\)\)\)/);
  // Effacer définitivement : les fichiers d'abord, la copie ensuite.
  assert.match(a, /if \(!\(await effacerFichiersCorbeille\(supabase, ligne\.fichiers\)\)\) return \{ error:/);

  const c = lire('src/components/corbeille/bouton-corbeille.tsx');
  assert.match(c, /🗑 Corbeille/);
  assert.match(c, /♻️ Restaurer/);
  assert.match(c, /titre: `Effacer définitivement « \$\{e\.titre\} » \?`/);
  assert.match(c, /useConfirmation\(\)/);
  assert.doesNotMatch(c, /router\.refresh|[^.]confirm\(/);
  // Lue à l'ouverture seulement : aucune lecture ajoutée aux pages.
  assert.match(c, /function ouvrir\(\) \{[\s\S]{0,300}await lireCorbeille\(\{ projetId, fiches \}\)/);

  assert.match(lire('src/components/bookings/entete-projet.tsx'), /\{voitBookings && <BoutonCorbeille projetId=\{projetId\} /);
  assert.match(lire('src/app/casting/page.tsx'), /<BoutonCorbeille projetId=\{currentProjetId\} /);
  assert.match(lire('src/app/figurants/page.tsx'), /\{profile\?\.isOwner && <BoutonCorbeille fiches /);

  const cron = lire('src/app/api/cron/nettoyer-pieces/route.ts');
  assert.match(cron, /\.lte\("supprime_le", limiteCorbeille\(new Date\(\)\)\)/);
  assert.match(cron, /if \(!\(await effacerFichiersCorbeille\(admin, copie\.fichiers\)\)\) continue;/);

  // Les fenêtres de confirmation ne disent plus « ne peut pas être annulée » pour ce que la corbeille rattrape.
  assert.match(lire('src/components/casting/supprimer-role.tsx'), /sousTitre="Il part dans la corbeille : restaurable pendant 30 jours\."/);
  assert.match(lire('src/components/bookings/bookings-table.tsx'), /« 🗑 Corbeille » \(bandeau du projet\)[\s\S]{0,260}reversible: true,/);
  // Date dite en clair : « 29/12 à 11h47 ».
  assert.match(c, /\.replace\(":", "h"\)/);

  const aide = lire('src/app/aide/page.tsx');
  assert.match(aide, /Corbeille \(30 jours\)\./);
  assert.match(aide, /♻️ Restaurer/);
});
