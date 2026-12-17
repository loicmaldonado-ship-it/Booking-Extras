import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Casting (17/12/2026, demande de Loïc) : « plutôt que ça se déplie, une fenêtre pop-up, et dire ça c'est visible, ça
// c'est pas visible ». La carte ouvre la fiche de la vue globale dans sa forme « medias ».
const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

test('médias masqués : comptés parmi ceux qui existent encore, vidéos et photos à part', async () => {
  const { mediasMasques, clePhotoReel, cleVideoReel } = await import('../src/lib/casting/medias-masques.ts');
  assert.equal(clePhotoReel('abc'), 'p:abc');
  assert.equal(cleVideoReel('f1/e1-video-x.mp4'), 'v:f1/e1-video-x.mp4');
  const masques = ['v:f1/a.mp4', 'v:f1/supprimee.mp4', 'p:p1', 'p:p9'];
  assert.deepEqual(mediasMasques(masques, ['f1/a.mp4', 'f1/b.mp4'], ['p1', 'p2', 'p1']), { videos: 1, photos: 1 });
  assert.deepEqual(mediasMasques(null, ['f1/a.mp4'], ['p1']), { videos: 0, photos: 0 });
  // Les clés du lien réal sont les mêmes partout (lien public, aperçu, fiche) : une seule définition.
  assert.match(lire('../src/lib/casting/reel-affichage.ts'), /import \{ clePhotoReel, cleVideoReel \} from "\.\/medias-masques";/);
});

test('carte du Casting : « 🎬 Vidéos / photos » ouvre la fenêtre au lieu de déplier la carte', () => {
  const carte = lire('../src/components/casting/casting-entry-manage-card.tsx');
  assert.doesNotMatch(carte, /▾ Replier/);
  assert.doesNotMatch(carte, /aria-expanded=\{open\}/);
  assert.match(carte, /onClick=\{onOuvrirMedias\}\s+aria-haspopup="dialog"/);
  assert.match(carte, /🎬 Vidéos \/ photos/);
  // Ce que le·la réal ne voit pas se lit sur la carte, en toutes lettres (jamais la couleur seule).
  assert.match(carte, /mediasMasques\(\s*entry\.medias_masques/);
  assert.match(carte, /🙈 Pas visibles au réal :/);
});

test('page Casting : la fenêtre est tenue par le rôle, ses flèches suivent les cartes affichées', () => {
  const section = lire('../src/components/casting/casting-role-section.tsx');
  assert.match(section, /<FicheProfil\s+variante="medias"/);
  assert.match(section, /const personnesMedias = ordreAffiche\.map\(/);
  assert.match(section, /onOuvrirMedias=\{\(\) => setMedias\(\{ entryId: entry\.id/);
  assert.match(section, /aller=\{setMedias\}/);
});

test('fenêtre « medias » : visible / pas visible pour chaque vidéo et photo, suppression confirmée, cases du rôle', () => {
  const fiche = lire('../src/components/casting/vue-globale-fiche.tsx');
  assert.match(fiche, /export function FicheProfil</);
  assert.match(fiche, /variante\?: "fiche" \| "medias"/);
  // Statut, relance et notes restent sur la carte : la fenêtre n'en a pas besoin.
  assert.match(fiche, /\{!seulementMedias && \(\s*<section className="flex flex-wrap gap-4">/);
  assert.match(fiche, /\{!seulementMedias && \(\s*<section className="flex flex-col gap-2">\s*<h3 className="text-sm font-semibold">Notes de l&apos;équipe/);
  // Deux boutons en texte, l'état en cours marqué par le style du site (aria-pressed).
  assert.match(fiche, /\{visible \? "👁️ Visible" : "🙈 Pas visible"\}/);
  assert.match(fiche, /aria-pressed=\{actif\}/);
  assert.match(fiche, /basculerMediaReel\(entryId, m\.cle, !visible\)/);
  // Supprimer passe toujours par la confirmation ; les photos de sa fiche ne se suppriment pas d'ici.
  assert.match(fiche, /const \{ confirmer, fenetre \} = useConfirmation\(\);/);
  assert.match(fiche, /await removeCastingVideo\(entryId, m\.path!\)/);
  assert.match(fiche, /deleteCastingPhoto\(m\.photoId!\)/);
  assert.match(fiche, /\{p\.duRole && p\.photoId && \(/);
  // Les photos que le rôle demande et qui manquent : une case chacune, et la reprise depuis son profil.
  assert.match(fiche, /<PhotoUploadSlot key=\{`\$\{entryId\}-\$\{label\}`\} entryId=\{entryId\} label=\{label\} onAjout=\{apresAjout\} \/>/);
  assert.match(fiche, /<ReprisePhoto[\s\S]{0,400}onAjout=\{apresAjout\}/);
  assert.match(lire('../src/lib/casting/fiche-rapide.ts'), /photoLabels: e\.casting_roles\?\.photo_labels \?\? \[\]/);
  // Page Casting : les actions relisent déjà la page ; seul « Visible / Pas visible » attend la fermeture.
  assert.match(fiche, /if \(seulementMedias \? visibiliteChangee : modifie\) router\.refresh\(\);/);
});
