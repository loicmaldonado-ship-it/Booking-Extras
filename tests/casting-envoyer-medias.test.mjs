import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cheminCopieVideo, cheminCopiePhoto, libellesAlignes, statutApresReception } from '../src/lib/casting/envoyer-medias-regles.ts';
import { castingStaffVideoPathValid } from '../src/lib/casting/upload-paths.ts';

const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const FIG = '00000000-0000-4000-9000-000000000026';
const CARTE = '36a9a4cc-0c68-44e4-ae58-e869e994dcd8';
const UUID = '7d646e19-ab77-4b0a-a3f0-4fdec7eab208';

test('envoyer ailleurs (16/12) : la copie va dans le dossier de la personne visée, au nom de la carte visée', () => {
  const chemin = cheminCopieVideo(FIG, CARTE, UUID);
  assert.equal(chemin, `${FIG}/${CARTE}-video-${UUID}.mp4`);
  // Même forme qu'une vidéo ajoutée par l'équipe sur cette carte : les règles existantes la reconnaissent.
  assert.ok(castingStaffVideoPathValid(chemin, FIG, CARTE));
  assert.equal(cheminCopiePhoto(FIG, 'Pied', UUID, 'autre/staff-casting-Pied-x.JPG'), `${FIG}/staff-casting-Pied-${UUID}.jpg`);
  assert.equal(cheminCopiePhoto(FIG, 'Portrait', UUID, 'autre/casting-abc-Portrait-x.png'), `${FIG}/staff-casting-Portrait-${UUID}.png`);
  assert.equal(cheminCopiePhoto(FIG, 'photo', UUID, 'autre/sans-extension'), `${FIG}/staff-casting-photo-${UUID}.jpg`);
});

test('envoyer ailleurs : les vidéos gardent leur nom ; selftape comptée reçue comme un envoi de la personne', () => {
  assert.deepEqual(libellesAlignes(['a', 'b', 'c'], ['Scène 1']), ['Scène 1', 'Vidéo 2', 'Vidéo 3']);
  assert.deepEqual(libellesAlignes(['a'], null), ['Vidéo 1']);
  assert.equal(statutApresReception('proposé'), 'envoyé');
  for (const s of ['attente_selftape', 'valide', 'confirmé', 'envoyé']) assert.equal(statutApresReception(s), s);
});

test('envoyer ailleurs : accès vérifié, même projet, rien ne change si une copie échoue, original effacé seulement s’il est orphelin', () => {
  const a = lire('../src/lib/casting/envoyer-medias.ts');
  assert.match(a, /^"use server";/);
  assert.match(a, /const refus = await checkProjetAccess\(source\.projet_id\);\n  if \(refus\) return \{ error: refus \};\n  if \(cible\.projet_id !== source\.projet_id\)/);
  // Seulement ce qui est vraiment sur la carte de départ.
  assert.match(a, /videos\.some\(\(p\) => !cheminsSource\.includes\(p\)\)/);
  assert.match(a, /\.in\("id", photos\)\.eq\("casting_entry_id", entryId\)/);
  // Copie côté stockage (pas de téléchargement), annulée si quelque chose échoue avant de toucher la carte de départ.
  assert.match(a, /storage\.from\("casting-videos"\)\.copy\(p, chemin\)/);
  assert.match(a, /storage\.from\("figurant-photos"\)\.copy\(ph\.storage_path, chemin\)/);
  assert.ok(a.indexOf('await annulerCopies();') < a.indexOf('if (mode === "deplacer")'));
  // Déplacer : fichier d'origine effacé seulement si plus aucune carte ne s'en sert.
  assert.match(a, /contains\("video_storage_paths", \[p\]\)/);
  assert.match(a, /supprimerFichierPhotoSiOrphelin\(supabase, ph\.storage_path\)/);
  // Vignette et ordre des photos de la carte de départ nettoyés.
  assert.match(a, /maj\.photo_vignette_id = null/);
  // Selftape comptée reçue seulement sur demande et si rien n'était reçu.
  assert.match(a, /if \(args\.marquerRecue && !cible\.submitted_at\)/);
  // Plus de 1000 cartes dans un projet : lecture paginée.
  assert.match(a, /fetchAll<Ligne>/);
});

test('envoyer ailleurs : boutons dans la fenêtre « 🎬 Vidéos / photos » de la carte et dans la fiche rapide de la vue globale', () => {
  // Depuis le 17/12/2026, la carte du Casting ne se déplie plus : ses vidéos et photos s'ouvrent dans la même fenêtre
  // que la fiche rapide de la vue globale (FicheProfil, forme « medias »), avec les mêmes boutons.
  const fiche = lire('../src/components/casting/vue-globale-fiche.tsx');
  const fenetre = lire('../src/components/casting/envoyer-medias.tsx');
  assert.match(fiche, /onClick=\{\(\) => setEnvoi\(\{ videos: \[v\.path!\] \}\)\}/);
  assert.match(fiche, /onClick=\{\(\) => setEnvoi\(\{ photos: \[p\.photoId!\] \}\)\}/);
  assert.match(fiche, /↪ Envoyer des vidéos \/ photos vers une autre carte/);
  assert.match(fiche, /<EnvoyerMedias[\s\S]{0,250}depart=\{envoi\}/);
  // Dans la fiche rapide, seules les photos du rôle (pas celles du profil) partent.
  assert.match(fiche, /p\.duRole && p\.photoId/);
  // Déplacer / Copier en texte (jamais la couleur seule) ; ✓ du bouton choisi laissé au style du site.
  assert.match(fenetre, /↪ Déplacer \(retirées de cette carte\)/);
  assert.match(fenetre, /⧉ Copier \(gardées ici aussi\)/);
  assert.doesNotMatch(fenetre, /\? "✓ " : ""/);
  // La case « Compter la selftape comme reçue » n'est proposée qu'avec des vidéos : des photos seules ne comptent pas.
  assert.match(fenetre, /\{cible && !cible\.selftapeRecue && videosCochees\.size > 0 && \(/);
  assert.match(fenetre, /marquerRecue: marquerRecue && !cible\.selftapeRecue && videosCochees\.size > 0,/);
  assert.match(lire('../src/app/aide/page.tsx'), /Vidéos ou photos sur la mauvaise carte \? Envoie-les ailleurs\./);
});
