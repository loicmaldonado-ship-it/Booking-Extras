// Propositions de tenues (chantier 6, 05/12/2026) : états d'une demande, portes d'accès des actions sans compte et côté
// équipe, routes publiques, sécurité de la migration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const types = {};
new Function('exports', ts.transpileModule(lire('src/lib/tenues/types.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(types);

const photo = (statut) => ({ statut });

test('état d\'une demande : attente, incomplet, à regarder, à revoir, validé', () => {
  assert.equal(types.etatDemande({ minimum: 3, photos: [] }), 'attente');
  assert.equal(types.etatDemande({ minimum: 3, photos: [photo('a_voir')] }), 'incomplet');
  assert.equal(types.etatDemande({ minimum: 3, photos: [photo('a_voir'), photo('validee'), photo('a_voir')] }), 'a_regarder');
  // Un avertissement l'emporte, même minimum atteint.
  assert.equal(types.etatDemande({ minimum: 2, photos: [photo('validee'), photo('validee'), photo('a_revoir')] }), 'a_revoir');
  assert.equal(types.etatDemande({ minimum: 2, photos: [photo('validee'), photo('validee'), photo('a_voir')] }), 'validee');
});

test('la consigne par défaut suit le minimum demandé', () => {
  assert.match(types.consigneDefaut(5), /5 minimum/);
  assert.match(types.consigneDefaut(), /3 minimum/);
});

// Corps de chaque fonction exportée d'un fichier « use server ».
function fonctions(src) {
  const parties = src.split(/\nexport async function /).slice(1);
  return Object.fromEntries(parties.map((p) => [p.slice(0, p.indexOf('(')), p]));
}

test('actions sans compte : chaque appel revérifie le lien avant toute lecture ou écriture', () => {
  const f = fonctions(lire('src/lib/tenues/public-actions.ts'));
  for (const nom of ['deposerPhotoTenue', 'retirerPhotoTenue', 'ecrireFigurantTenue']) {
    assert.match(f[nom], /const demande = await demandeParJeton\(token\);\s*\n\s*if \(!demande\) return/, nom);
  }
  for (const nom of ['avisPhotoCostume', 'ecrireCostume']) {
    assert.match(f[nom], /const projet = await projetParLienCostume\(lienToken\);\s*\n\s*if \(!projet\) return/, nom);
    // Le lien costume ne touche qu'aux lignes de SON projet.
    assert.match(f[nom], /\.eq\("projet_id", projet\.id\)/, nom);
  }
  // La personne ne touche qu'à ses photos, et jamais à une photo validée ; rien après la clôture.
  assert.match(f.retirerPhotoTenue, /\.eq\("demande_id", demande\.id\)/);
  assert.match(f.retirerPhotoTenue, /photo\.statut === "validee"\) return \{ error/);
  assert.match(f.deposerPhotoTenue, /if \(demande\.close\) return \{ error/);
  assert.match(f.deposerPhotoTenue, />= PHOTOS_MAX\) return \{ error/);
  assert.match(f.deposerPhotoTenue, /validateImageUpload\(fichier, MAX_OCTETS_PHOTO\)/);
});

test('actions de l\'équipe : accès au projet vérifié à chaque appel', () => {
  const f = fonctions(lire('src/lib/tenues/actions.ts'));
  assert.deepEqual(Object.keys(f).sort(), [
    'ajouterImageMoodboard', 'avisPhotoEquipe', 'cloreDemande', 'demanderTenues', 'ecrireEquipe', 'getTenuesJournee', 'retirerImageMoodboard',
  ]);
  for (const [nom, corps] of Object.entries(f)) assert.match(corps, /checkProjetAccess\(/, nom);
  // Envoi : sélection limitée, réservée à la journée, jamais aux annulé·es / indisponibles.
  assert.match(f.demanderTenues, /bookingIds\.length > ENVOI_MAX/);
  assert.match(f.demanderTenues, /b\.projet_id !== projetId \|\| b\.date !== date/);
  assert.match(f.demanderTenues, /"annulé", "indisponible", "a_rebooker", "a_annuler"/);
  const ecran = lire('src/components/tenues/tenues-journee.tsx');
  assert.match(lire('src/lib/tenues/actions.ts'), /const ENVOI_MAX = 25;/);
  assert.match(ecran, /const PAQUET_ENVOI = 25;/);
  // Envoi groupé : toujours une fenêtre de confirmation.
  assert.match(ecran, /<Modale[\s\S]*Confirmer l'envoi/);
});

test('pages sans compte ouvertes, mais seulement elles', () => {
  for (const f of ['src/middleware.ts', 'src/components/app-shell.tsx']) {
    const src = lire(f);
    assert.match(src, /"\/tenues\/"/, f);
    assert.match(src, /"\/partage\/tenues"/, f);
  }
  for (const f of ['src/app/tenues/[token]/page.tsx', 'src/app/partage/tenues/[token]/page.tsx']) {
    assert.match(lire(f), /robots: \{ index: false, follow: false \}/, f);
  }
});

test('migration : RLS sur les 4 tables, stockage privé, lien de type « tenues »', () => {
  const sql = lire('supabase/migrations/20261205000005_propositions_tenues.sql');
  for (const t of ['tenue_demandes', 'tenue_photos', 'tenue_messages', 'tenue_moodboard']) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), t);
    assert.match(sql, new RegExp(`create policy "scoped by projet" on public\\.${t}`), t);
  }
  assert.match(sql, /values \('tenues', 'tenues', false, 10485760\)/);
  assert.match(sql, /'documents', 'essayages', 'casting', 'tenues'/);
  // Suppression d'un projet : les fichiers partent aussi.
  assert.match(lire('src/lib/projets/actions.ts'), /cheminsTenuesDuProjet\(id\)[\s\S]*storage\.from\(BUCKET_TENUES\)\.remove/);
});

test('archivage d\'un projet : photos de tenues et moodboard effacés (fichiers d\'abord, puis lignes)', () => {
  const projets = lire('src/lib/projets/actions.ts');
  const archiver = projets.slice(projets.indexOf('export async function archiverProjet'), projets.indexOf('export async function desarchiverProjet'));
  assert.match(archiver, /const tenues = await effacerPhotosTenues\(id\);\s*\n\s*if \(tenues\.error\)/);
  const data = lire('src/lib/tenues/data.ts');
  const effacer = data.slice(data.indexOf('export async function effacerPhotosTenues'));
  assert.ok(effacer.indexOf('.remove(') < effacer.indexOf('.delete()'), 'fichiers avant lignes');
  assert.match(effacer, /if \(error\) return \{ error/);
  assert.match(lire('src/components/projets/archiver-projet-button.tsx'), /photos de tenues et le moodboard du projet seront aussi effacés/);
});
