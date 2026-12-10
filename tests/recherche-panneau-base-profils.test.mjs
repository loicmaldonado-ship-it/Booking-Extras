// Base Profils (10/12/2026) : panneau de recherche en barre compacte au lieu de la pile de onze champs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adresseRecherche, compterCriteres } from '../src/lib/figurants/recherche-panneau.ts';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('adresse de recherche : critères remplis seulement, type de profil et vue gardés, retour en page 1', () => {
  assert.equal(
    adresseRecherche({ q: '  emma ', ville: '', genre: 'Femme', age_min: '30', page: '4', profil: 'figurants' }, { profil: 'comediens', vue: 'liste' }),
    '/figurants?q=emma&genre=Femme&age_min=30&profil=comediens&lancee=1&vue=liste'
  );
  assert.equal(adresseRecherche({}, {}), '/figurants?lancee=1');
});

test('compte des critères : une plage « de … à … » compte une fois, le type de profil et la vue ne comptent pas', () => {
  const valeurs = { q: 'emma', age_min: '30', age_max: '40', poids_max: '80', profil: 'figurants', vue: 'liste', ville: ' ' };
  assert.equal(compterCriteres(valeurs, Object.keys(valeurs)), 3);
  assert.equal(compterCriteres(valeurs, ['code_postal', 'pointure_min', 'pointure_max']), 0);
});

test('panneau : ce qui se clique s’applique tout de suite, ce qui se tape part avec Entrée ou « Rechercher »', () => {
  const panneau = lire('src/components/figurants/recherche-profils.tsx');
  assert.match(panneau, /onClick=\{\(\) => lancer\(\{ genre: g\.value \}\)\}/);
  assert.match(panneau, /onChange=\{\(e\) => lancer\(\{ \[m\.param\]: e\.target\.value \}\)\}/);
  assert.match(panneau, /<form\s+autoComplete="off"\s+onSubmit=\{envoyer\}\s+role="search"/);
  // État en cours : couleur pleine ET état annoncé (jamais la couleur seule), recherche en cours écrite.
  assert.match(panneau, /aria-pressed=\{actif\}/);
  assert.match(panneau, /Recherche en cours…/);
  assert.match(panneau, /Tout effacer \(\{total\}\)/);
  for (const nom of ['Âge', 'Taille', 'Poids']) assert.match(panneau, new RegExp(`nom="${nom}"`));
});

test('page Base Profils : le panneau reçoit les critères de l’adresse et repart à neuf quand elle change', () => {
  const page = lire('src/app/figurants/page.tsx');
  assert.match(page, /<RechercheProfils\s+key=\{query\}/);
  assert.match(page, /field\.key !== "taille" && field\.key !== "poids"/);
  assert.doesNotMatch(page, /<form autoComplete="off" key=\{query\}/);
});
