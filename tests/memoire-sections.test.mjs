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
