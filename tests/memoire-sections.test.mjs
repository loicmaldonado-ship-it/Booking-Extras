import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../src/lib/memoire-sections.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const lib = {};
new Function('exports', 'window', 'URLSearchParams', 'Date', code)(lib, globalThis.window, URLSearchParams, Date);

const HREFS = ['/', '/figurants', '/casting', '/annonces', '/candidatures'];

test('section : la page appartient à la section du menu la plus précise, l’accueil n’en a pas', () => {
  assert.equal(lib.sectionDe('/casting', HREFS), '/casting');
  assert.equal(lib.sectionDe('/casting/trombis', HREFS), '/casting');
  assert.equal(lib.sectionDe('/castingue', HREFS), null);
  assert.equal(lib.sectionDe('/', HREFS), null);
  assert.equal(lib.sectionDe('/aide', HREFS), null);
});

test('adresse mémorisée : filtres conservés, création vide et changement de projet ignorés', () => {
  assert.equal(lib.urlAMemoriser('/casting', 'cat=silhouette'), '/casting?cat=silhouette');
  assert.equal(lib.urlAMemoriser('/casting', ''), '/casting');
  assert.equal(lib.urlAMemoriser('/annonces/nouveau', ''), null);
  assert.equal(lib.urlAMemoriser('/casting', 'switch=1'), null);
});

function avecStockage(fn) {
  const donnees = new Map();
  const window = { localStorage: { getItem: (k) => donnees.get(k) ?? null, setItem: (k, v) => donnees.set(k, v) } };
  const l = {};
  new Function('exports', 'window', 'URLSearchParams', 'Date', code)(l, window, URLSearchParams, Date);
  return fn(l, donnees);
}

test('dernière page : relue pour le même compte, refusée pour un autre, périmée ou extérieure au site', () => {
  avecStockage((l, donnees) => {
    l.memoriserSection('u1', '/casting', '/casting?cat=silhouette');
    assert.equal(l.derniereUrl('u1', '/casting'), '/casting?cat=silhouette');
    assert.equal(l.derniereUrl('u2', '/casting'), null);
    assert.equal(l.derniereUrl('u1', '/annonces'), null);
    donnees.set('section-derniere:u1:/casting', JSON.stringify({ t: Date.now() - 13 * 3600 * 1000, url: '/casting' }));
    assert.equal(l.derniereUrl('u1', '/casting'), null);
    donnees.set('section-derniere:u1:/casting', JSON.stringify({ t: Date.now(), url: '//autre.example' }));
    assert.equal(l.derniereUrl('u1', '/casting'), null);
    donnees.set('section-derniere:u1:/casting', 'pas du json');
    assert.equal(l.derniereUrl('u1', '/casting'), null);
  });
});

// 14/12/2026, Loïc : « pour la mémoire de là où on était, ne l'applique pas à Base Profils, c'est chiant, et idem pour
// un profil dans Casting : pas la peine qu'on revienne sur le profil en mémoire. Sur le rôle oui, mais pas le profil. »
test('Base Profils : jamais de mémoire, la section rouvre sur son accueil', () => {
  avecStockage((l, donnees) => {
    l.memoriserSection('u1', '/figurants', '/figurants/abc?liste=1');
    assert.equal(donnees.size, 0);
    // Une adresse gardée avant ce changement n'est plus relue.
    donnees.set('section-derniere:u1:/figurants', JSON.stringify({ t: Date.now(), url: '/figurants?vue=liste' }));
    assert.equal(l.derniereUrl('u1', '/figurants'), null);
    assert.deepEqual(l.SECTIONS_SANS_MEMOIRE, ['/figurants']);
  });
});

test('Casting : le profil visé n’est pas mémorisé, la catégorie et les filtres le sont', () => {
  assert.equal(lib.urlAMemoriser('/casting', 'profil=123'), '/casting');
  assert.equal(lib.urlAMemoriser('/casting', 'cat=silhouette&profil=123'), '/casting?cat=silhouette');
  // « profil » a un autre sens ailleurs (catégorie de la Base Profils) : on n'y touche pas.
  assert.equal(lib.urlAMemoriser('/annonces', 'profil=comediens'), '/annonces?profil=comediens');
  avecStockage((l, donnees) => {
    // Une adresse gardée avant ce changement est relue sans le profil.
    donnees.set('section-derniere:u1:/casting', JSON.stringify({ t: Date.now(), url: '/casting?cat=role&profil=123' }));
    assert.equal(l.derniereUrl('u1', '/casting'), '/casting?cat=role');
    donnees.set('section-derniere:u1:/casting', JSON.stringify({ t: Date.now(), url: '/casting/trombis' }));
    assert.equal(l.derniereUrl('u1', '/casting'), '/casting/trombis');
  });
  // Les rôles ouverts restent ouverts : c'est la mémoire de l'écran du Casting, pas celle de l'adresse.
  const liste = readFileSync(new URL('../src/components/casting/casting-roles-liste.tsx', import.meta.url), 'utf8');
  assert.match(liste, /ouverts: \[\.\.\.ouverts\]/);
});
