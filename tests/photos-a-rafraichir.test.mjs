import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const m = {};
new Function('exports', ts.transpileModule(lire('src/lib/figurants/photos-fraicheur-regles.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m);

// 30/12/2026, Loïc : « 1 3 4 tu peux les lancer » — 3 = photos à rafraîchir ; puis « pas besoin dans booking juste sur
// la fiche » : la mention et la demande sont sur la fiche du profil, nulle part ailleurs.
const AUJ = '2026-12-30';
const etat = (maj, dem = null) => ({ photos_maj_le: maj, photos_demandees_le: dem, refaites: !!(maj && dem && maj >= dem) });

test("plus d'un an : la dernière photo a été ajoutée avant le même jour de l'année d'avant", () => {
  assert.equal(m.seuilPhotosAnciennes(AUJ), '2025-12-30');
  assert.equal(m.photosAnciennes(etat('2025-12-29'), AUJ), true);
  assert.equal(m.photosAnciennes(etat('2025-12-30'), AUJ), false);
  assert.equal(m.photosAnciennes(etat(null), AUJ), false); // aucune photo : pas « anciennes »
  assert.equal(m.photosAnciennes(null, AUJ), false);
});

test('pas deux demandes en moins de 30 jours, sauf si les photos ont été refaites', () => {
  assert.equal(m.demandeRecente(etat('2024-05-01', '2026-12-10'), AUJ), true);
  assert.equal(m.demandeRecente(etat('2024-05-01', '2026-11-30'), AUJ), false); // 30 jours pile : on peut relancer
  assert.equal(m.demandeRecente(etat('2026-12-15', '2026-12-10'), AUJ), false); // refaites
  assert.equal(m.demandeRecente(etat('2024-05-01'), AUJ), false);
  assert.equal(m.demandeRecente(null, AUJ), false);
});

test('la phrase de la fiche : refaites, puis demandées, puis anciennes', () => {
  assert.equal(m.phrasePhotos(etat('2025-03-12'), AUJ), "📷 Photos de plus d'un an (dernière : 12/03/2025)");
  assert.equal(m.phrasePhotos(etat('2025-03-12', '2026-12-20'), AUJ), '📷 Nouvelles photos demandées le 20/12/2026 (dernière photo : 12/03/2025)');
  assert.equal(m.phrasePhotos(etat('2026-12-22', '2026-12-20'), AUJ), '✨ Photos refaites le 22/12/2026');
  assert.equal(m.phrasePhotos(etat('2026-06-01'), AUJ), null); // photos récentes, rien demandé : rien à dire
  assert.equal(m.phrasePhotos(null, AUJ), null);
});

test('le mail : vouvoiement, le lien, et la bonne phrase selon le compte', () => {
  const avec = m.mailDemandePhotos('Tess', 'https://exemple.test/compte/connexion', true, true);
  assert.match(avec.sujet, /merci de mettre vos photos à jour/);
  assert.match(avec.corps, /^Bonjour Tess,/);
  assert.match(avec.corps, /ont plus d'un an/);
  assert.match(avec.corps, /Connectez-vous à votre espace/);
  assert.match(avec.corps, /https:\/\/exemple\.test\/compte\/connexion/);
  assert.doesNotMatch(avec.corps, /\btu\b|\bton\b|\btes\b/);
  const sans = m.mailDemandePhotos('Tess', 'x', false, false);
  assert.doesNotMatch(sans.corps, /plus d'un an/);
  assert.match(sans.corps, /Créez votre compte/);
});

test('la base : table à part fermée au public, tenue à jour par un déclencheur, sans toucher « figurants »', () => {
  const sql = lire('supabase/migrations/20261230000003_photos_a_rafraichir.sql');
  assert.match(sql, /create table if not exists public\.figurant_photos_etat/);
  assert.match(sql, /revoke all on table public\.figurant_photos_etat from public, anon, authenticated;/);
  assert.match(sql, /grant all on public\.figurant_photos_etat to service_role;/);
  assert.match(sql, /security definer\s+set search_path = ''/);
  assert.match(sql, /revoke all on function public\.recalculer_photos_etat\(\) from public, anon, authenticated;/);
  // Photos de la galerie seulement : ni tenue de projet, ni véhicule, ni photos envoyées pour un rôle.
  assert.match(sql, /p\.type in \('portrait', 'pied', 'autre', 'selfie'\)\s+and p\.projet_id is null\s+and p\.casting_entry_id is null/);
  // « Fiche mise à jour le » ne doit pas bouger : aucune écriture dans figurants.
  assert.doesNotMatch(sql, /update public\.figurants|alter table public\.figurants/);
  // Fiche supprimée (cascade) : le déclencheur ne recrée pas de ligne.
  assert.match(sql, /if not exists \(select 1 from public\.figurants f where f\.id = v_id\) then\s+return null;/);
});

test("l'envoi : compte vérifié, une personne, fiche « Rôle » refusée, 30 jours entre deux demandes, trace sur la fiche", () => {
  const a = lire('src/lib/figurants/photos-demande-actions.ts');
  assert.match(a, /^"use server";/);
  assert.match(a, /demanderNouvellesPhotos\(figurantId: string\)/);
  assert.match(a, /if \(!acteur\) return \{ error: "Non autorisé\." \};/);
  assert.match(a, /if \(fiche\.est_comedien\) return \{ error:/);
  assert.match(a, /if \(demandeRecente\(etat \?\? null, aujourdhui\)\) return \{ error:/);
  assert.match(a, /sendEmail\(fiche\.email, sujet, corps, boiteSysteme\(\)\)/);
  assert.match(a, /corps: "Demande de nouvelles photos envoyée\."/);
  // La date n'est notée que si le mail est parti.
  assert.ok(a.indexOf('if (!parti) return') > 0 && a.indexOf('if (!parti) return') < a.indexOf('photos_demandees_le: aujourdhui'));
});

test('sur la fiche seulement : mention sous le nom, bouton dans le bloc Photos, mail montré avant envoi, guide', () => {
  const fiche = lire('src/app/figurants/[id]/page.tsx');
  assert.match(fiche, /phrasePhotos\(etatPhotos \?\? null, jourParis\)/);
  assert.match(fiche, /!figurant\.est_comedien && figurant\.email && \(\s+<div className="empty:hidden">\s+<DemanderPhotos/);
  const fenetre = lire('src/components/figurants/demander-photos.tsx');
  assert.match(fenetre, /mailDemandePhotos\(prenom, "\(lien vers son espace\)", anciennes, true\)/);
  // La page se relit après l'envoi : la fenêtre ouverte reste pour montrer le résultat.
  assert.match(fenetre, /if \(dejaDemandees && !ouverte\) return null;/);
  assert.match(lire('src/app/aide/page.tsx'), /<strong className="text-text">Photos à rafraîchir<\/strong>/);
  // Ni dans Bookings, ni dans la liste de la Base Profils.
  for (const f of ['src/components/bookings/bookings-table.tsx', 'src/app/bookings/documents/page.tsx', 'src/app/figurants/page.tsx', 'src/components/figurants/figurants-trombi-grid.tsx', 'src/lib/figurants/query.ts'])
    assert.doesNotMatch(lire(f), /figurant_photos_etat|DemanderPhotos|photosEtat|phrasePhotos/, f);
});
