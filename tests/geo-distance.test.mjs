// Distances et alerte « loin du décor » (ciblage par lieu des annonces figurant·es / silhouettes).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

function charger(chemin, mocks = {}) {
  const code = ts.transpileModule(readFileSync(new URL(chemin, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function('require', 'exports', code)((n) => { if (!(n in mocks)) throw new Error('import non prévu : ' + n); return mocks[n]; }, exports);
  return exports;
}

const geo = charger('../src/lib/geo/distance.ts');
const PARIS = { lat: 48.859, lng: 2.347 };
const LYON = { lat: 45.764, lng: 4.835 };

test('distance Paris–Lyon : environ 390 km à vol d\'oiseau', () => {
  const km = geo.distanceKm(PARIS, LYON);
  assert.ok(km > 385 && km < 400, String(km));
  assert.equal(geo.distanceKm(PARIS, PARIS), 0);
});

test('alerte : seulement au-delà du rayon, et seulement si les deux positions sont connues', () => {
  assert.equal(geo.alerteDistance(PARIS, 100, { lat: 48.9, lng: 2.4 }), null); // banlieue : dans le rayon
  const a = geo.alerteDistance(PARIS, 100, LYON);
  assert.ok(a && a.km > 385 && a.rayonKm === 100);
  assert.equal(geo.alerteDistance(null, 100, LYON), null);   // annonce sans lieu de décor localisé
  assert.equal(geo.alerteDistance(PARIS, 100, null), null);  // profil non localisé : on ne devine pas
});

test('point invalide refusé, km arrondi', () => {
  assert.equal(geo.pointValide(NaN, 2), null);
  assert.equal(geo.pointValide(91, 2), null);
  assert.equal(geo.pointValide(null, 2), null);
  assert.deepEqual(geo.pointValide(48, 2), { lat: 48, lng: 2 });
  assert.equal(geo.formatKm(131.6), '132 km');
});

// Géocodage : on remplace fetch ; aucun appel réseau.
const dist = geo;
const geocode = charger('../src/lib/geo/geocode.ts', { 'server-only': {}, './distance': dist });
function faux(reponses) {
  const appels = [];
  globalThis.fetch = async (url) => {
    appels.push(String(url));
    const r = reponses.shift();
    if (r === 'panne') throw new Error('réseau');
    return { ok: true, json: async () => ({ features: r ? [{ geometry: { coordinates: [r.lng, r.lat] }, properties: { score: r.score } }] : [] }) };
  };
  return appels;
}

test('adresse bien reconnue : on garde le point exact', async () => {
  const appels = faux([{ lat: 48.85, lng: 2.39, score: 0.9 }]);
  assert.deepEqual(await geocode.geocoderAdresse({ adresse: '1 rue de Nice', code_postal: '75011', ville: 'Paris' }), { lat: 48.85, lng: 2.39 });
  assert.equal(appels.length, 1);
  assert.match(appels[0], /postcode=75011/);
});

test('adresse mal reconnue : repli sur le centre de la commune', async () => {
  const appels = faux([{ lat: 1, lng: 1, score: 0.2 }, { lat: 48.86, lng: 2.35, score: 0.8 }]);
  assert.deepEqual(await geocode.geocoderAdresse({ adresse: 'xyz', code_postal: '75001', ville: 'Paris' }), { lat: 48.86, lng: 2.35 });
  assert.equal(appels.length, 2);
});

test('service indisponible ou adresse vide : pas de position, jamais d\'erreur', async () => {
  faux(['panne']);
  assert.equal(await geocode.geocoderLieu('75001'), null);
  assert.equal(await geocode.geocoderAdresse({ adresse: '', code_postal: '', ville: '' }), null);
  assert.equal(await geocode.geocoderLieu('   '), null);
});

test('clé d\'adresse : insensible à la casse et aux espaces, change si l\'adresse change', () => {
  const a = geocode.cleAdresse({ adresse: ' 1 Rue  de Nice ', code_postal: '75011', ville: 'PARIS' });
  assert.equal(a, geocode.cleAdresse({ adresse: '1 rue de nice', code_postal: '75011', ville: 'Paris' }));
  assert.notEqual(a, geocode.cleAdresse({ adresse: '2 rue de nice', code_postal: '75011', ville: 'Paris' }));
});

test('service en panne : lève une panne (jamais « introuvable »), adresse vide : rien à localiser', async () => {
  faux(['panne']);
  await assert.rejects(() => geocode.geocoderAdresse({ adresse: '1 rue de Nice', code_postal: '75011', ville: 'Paris' }), geocode.PanneGeocodage);
  assert.equal(geocode.adresseRenseignee({ adresse: ' ', code_postal: null, ville: '' }), false);
  assert.equal(geocode.adresseRenseignee({ adresse: null, code_postal: null, ville: 'Lyon' }), true);
});

test('position à jour : ancienne position trouvée conservée, ancien « introuvable » réessayé', () => {
  const adr = { adresse: '1 rue de Nice', code_postal: '75011', ville: 'Paris' };
  const cle = geocode.cleAdresse(adr);
  const ancienne = cle.slice(3);
  assert.equal(geocode.geoAJour({ ...adr, lat: 48.8, lng: 2.3, geo_cle: ancienne }), true);
  assert.equal(geocode.geoAJour({ ...adr, lat: null, lng: null, geo_cle: ancienne }), false);
  assert.equal(geocode.geoAJour({ ...adr, lat: null, lng: null, geo_cle: cle }), true);
  assert.equal(geocode.geoAJour({ ...adr, lat: 48.8, lng: 2.3, geo_cle: 'autre' }), false);
});
