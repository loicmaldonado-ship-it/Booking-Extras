// Véhicule à part (10/12/2026, demande de Loïc) : section « Véhicule » dans la fiche, photo du véhicule hors des
// galeries, et rien sur le véhicule dans une candidature si l'annonce ne le demande pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { galeriePartenaire } from '../src/lib/candidatures/galerie-partenaire.ts';
import { toGalleryPhotos } from '../src/lib/figurants/photo-labels.ts';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const photos = [
  { type: 'vehicule', url: 'u-voiture', projet_id: null },
  { type: 'pied', url: 'u-pied', projet_id: null },
  { type: 'portrait', url: 'u-portrait', projet_id: null },
];

test('galeries : la photo du véhicule n’y est pas, sauf si l’annonce demande le véhicule (alors en dernier, nommée)', () => {
  assert.deepEqual(galeriePartenaire(photos, null).map((p) => p.src), ['u-portrait', 'u-pied']);
  assert.deepEqual(galeriePartenaire(photos, null, { vehicule: true }), [
    { src: 'u-portrait', alt: 'Portrait' },
    { src: 'u-pied', alt: 'En pied' },
    { src: 'u-voiture', alt: 'Véhicule' },
  ]);
  assert.deepEqual(toGalleryPhotos(photos).map((p) => p.src), ['u-pied', 'u-portrait']);
  assert.equal(toGalleryPhotos(photos, { vehicule: true }).length, 3);
});

test('annonce : case « Demander le véhicule », décochée par défaut ; anciennes annonces de figuration gardées', () => {
  assert.match(lire('src/components/annonces/annonce-form.tsx'), /name="demande_vehicule"\s+defaultChecked=\{annonce\?\.demande_vehicule \?\? false\}/);
  assert.match(lire('src/lib/annonces/actions.ts'), /demande_vehicule: fd\.get\("demande_vehicule"\) === "on",/);
  const migration = lire('supabase/migrations/20261210000005_annonce_demande_vehicule.sql');
  assert.match(migration, /add column if not exists demande_vehicule boolean not null default false;/);
  assert.match(migration, /set demande_vehicule = true\s+where types_cachet && array\['Figurant', 'Silhouette', 'Silhouette parlante'\]::text\[\]/);
});

test('candidature : question, marque et photo du véhicule seulement si l’annonce le demande ; la fiche n’est pas écrasée', () => {
  const form = lire('src/components/candidatures/postuler-form.tsx');
  assert.match(form, /\{demandeVehicule && \(\s+<div className="flex flex-col gap-2">\s+<span[^>]*>As-tu un véhicule \? \*<\/span>/);
  assert.match(lire('src/app/postuler/[token]/page.tsx'), /demandeVehicule=\{annonce\.demande_vehicule === true\}/);
  const actions = lire('src/lib/candidatures/actions.ts');
  assert.match(actions, /if \(demandeVehicule && aVehiculeRaw !== "oui" && aVehiculeRaw !== "non"\)/);
  assert.match(actions, /\.\.\.\(demandeVehicule\s+\? \{\s+a_vehicule: aVehicule,/);
  assert.match(actions, /\.filter\(\(e\) => demandeVehicule \|\| e\.type !== "vehicule"\)/);
});

test('candidatures : photo et mention du véhicule masquées si l’annonce ne le demande pas (liste, tri rapide, fiche)', () => {
  assert.match(lire('src/app/candidatures/page.tsx'), /c\.annonces\?\.projet_id, \{ vehicule: annonce\?\.demande_vehicule === true \}\)/);
  const actions = lire('src/lib/candidatures/actions.ts');
  assert.match(actions, /\.filter\(\(p\) => p\.type !== "vehicule" \|\| demandeVehicule\)/);
  assert.match(actions, /!demandeVehicule \|\| f\.a_vehicule === null/);
  const fiche = lire('src/app/candidatures/[id]/page.tsx');
  assert.match(fiche, /photosResultat\.data\.filter\(\(p\) => p\.type !== "vehicule" \|\| demandeVehicule\)/);
  assert.match(fiche, /\{demandeVehicule && \(\s+<div>\s+<span className="text-text-muted">Véhicule : <\/span>/);
});

test('fiche profil : section Véhicule à part, avec sa photo ; plus de case Véhicule parmi les photos de la personne', () => {
  const fiche = lire('src/app/figurants/[id]/page.tsx');
  assert.match(fiche, /<PhotoDropzones figurantId=\{id\} photos=\{photos\} partie="personne" \/>/);
  assert.match(fiche, /<section className=\{BLOC\} aria-label="Véhicule">[\s\S]{0,900}<PhotoDropzones figurantId=\{id\} photos=\{photos\} partie="vehicule" \/>/);
  assert.doesNotMatch(fiche, /<dt className=\{LIBELLE\}>Véhicule<\/dt>/);
  const zones = lire('src/components/figurants/photo-dropzones.tsx');
  assert.match(zones, /TOUS_LES_SLOTS\.filter\(\(slot\) => duVehicule\(slot\.type\) === \(partie === "vehicule"\)\)/);
});
