// Couple (candidature à deux) : adresse du ou de la partenaire obligatoire, et ses photos visibles dans Candidatures,
// le Casting et le lien réal. Demande de Loïc du 06/12/2026.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(f, 'utf8');

test('formulaire : rue, code postal et ville du ou de la partenaire obligatoires', () => {
  const form = lire('src/components/candidatures/postuler-form.tsx');
  for (const n of ['partenaire_adresse', 'partenaire_code_postal', 'partenaire_ville']) {
    assert.match(form, new RegExp(`<Input name="${n}" required`), n);
  }
  const p = lire('src/lib/candidatures/partenaire.ts');
  assert.match(p, /if \(!p\.adresse \|\| !p\.code_postal \|\| !p\.ville\)/);
  // Nouvelle fiche : l'adresse est enregistrée.
  assert.match(p, /adresse: p\.adresse,\s*code_postal: p\.code_postal,\s*ville: p\.ville,/);
});

test('fiche existante : seule une adresse VIDE est complétée, rien n\'est écrasé', () => {
  const p = lire('src/lib/candidatures/partenaire.ts');
  assert.match(p, /\.\.\.\(existante\.adresse \? \{\} : \{ adresse: p\.adresse \}\)/);
  assert.match(p, /\.\.\.\(existante\.code_postal \? \{\} : \{ code_postal: p\.code_postal \}\)/);
  assert.match(p, /\.\.\.\(existante\.ville \? \{\} : \{ ville: p\.ville \}\)/);
});

test('photos : ajoutées à une fiche existante seulement si elle n\'en a aucune, et jamais supprimée en cas d\'échec', () => {
  const a = lire('src/lib/candidatures/actions.ts');
  assert.match(a, /if \(fiche\.creee \|\| photosExistantes === 0\)/);
  assert.match(a, /annulerCandidature\(photos\.error, fiche\.creee \? fiche\.id : undefined\)/);
});

test('ses photos : Candidatures, Casting et lien réal', () => {
  assert.match(lire('src/components/candidatures/candidatures-table.tsx'), /📷 Photos de \{s\.partenaire\.nom\.split\(" "\)\[0\]\}/);
  assert.match(lire('src/app/candidatures/page.tsx'), /galeriePartenaire\(/);
  assert.match(lire('src/components/casting/casting-entry-manage-card.tsx'), /📷 Photos de \{entry\.partenaire\.split\(" "\)\[0\]\}/);
  assert.match(lire('src/app/casting/page.tsx'), /photosPartenaireByEntry/);
  assert.match(lire('src/lib/casting/data.ts'), /partenaire_id: p\?\.id \?\? null/);
  const reel = lire('src/app/partage/casting/[token]/page.tsx');
  assert.match(reel, /partenairePhotos: entry\.partenaire_id\s+\? photosDuProfil\(/);
  const carteReel = lire('src/components/casting/casting-real-entry-card.tsx');
  assert.match(carteReel, /photosPartenaire\.map\(/);
  assert.match(carteReel, /src=\{item\.partenairePortraitUrl!\}/);
});

test('galerie du ou de la partenaire : pas les essayages d\'autres projets, portrait d\'abord', async () => {
  const src = lire('src/lib/candidatures/galerie-partenaire.ts');
  assert.match(src, /p\.type !== "tenue" \|\| p\.projet_id === projetId/);
});

test('/aide décrit l\'adresse obligatoire et les photos du ou de la partenaire', () => {
  const aide = lire('src/app/aide/page.tsx');
  assert.match(aide, /adresse avec code postal et ville/);
  assert.match(aide, /<UI>📷 Photos de Prénom<\/UI>/);
});

test('« 📷 Ses photos » sur chaque carte de Candidatures (trombi et liste), avec sa fiche et sa candidature', () => {
  const t = lire('src/components/candidatures/candidatures-table.tsx');
  assert.match(t, /📷 Ses photos \(\{photos\.length\}\)/);
  assert.equal(t.match(/<BoutonPhotos r=\{r\}/g)?.length, 2);
  const p = lire('src/app/candidatures/page.tsx');
  assert.match(p, /galerie: vue === "carte" \? \[\] : galeriePartenaire\(sansDoublon\(/);
  assert.match(lire('src/app/aide/page.tsx'), /<UI>📷 Ses photos<\/UI>\{" "\}\s+ouvre en grand toutes les photos de la personne/);
});

test('lien réal : photos des deux, retirables depuis l\'aperçu', () => {
  const apercu = lire('src/app/casting/apercu/page.tsx');
  assert.match(apercu, /partenaire: true,/);
  assert.match(lire('src/components/casting/apercu-reel.tsx'), /m\.type === "photo" && !m\.partenaire/);
  const reel = lire('src/app/partage/casting/[token]/page.tsx');
  assert.match(reel, /\.filter\(\(p\) => !masquesDe\.get\(entry\.id\)!\.has\(clePhotoReel\(p\.id\)\)\)/);
  assert.match(reel, /partenairePortraitUrl: portraitPartenaire\(entry\)/);
});
