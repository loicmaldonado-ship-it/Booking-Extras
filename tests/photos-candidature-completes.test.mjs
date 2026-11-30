// Candidature : portrait, pied et selfie doivent tous être rattachés (garde-fou à l'enregistrement), et une
// candidature déjà incomplète est complétée avec les photos de la fiche (affichage et réparation).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// ---- Garde-fou : extrait enregistrerPhotosCandidature de actions.ts, comme tests/candidature-existing-photos-errors ----
const src = readFileSync(new URL('../src/lib/candidatures/actions.ts', import.meta.url), 'utf8');
const file = ts.createSourceFile('actions.ts', src, ts.ScriptTarget.Latest, true);
const names = ['str', 'enregistrerPhotosCandidature'];
const code = ts.transpileModule(
  file.statements.filter((s) => ts.isFunctionDeclaration(s) && names.includes(s.name?.text)).map((s) => s.getText(file)).join('\n'),
  { compilerOptions: { module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2022 } }
).outputText;

function fixture(idsDuCompte) {
  const ecritures = [];
  let n = 0;
  const db = {
    from(table) {
      const q = {
        select() { return this; }, eq() { return this; }, in() { return this; },
        insert(valeur) { ecritures.push({ table, valeur }); return this; },
        then(ok, bad) { return Promise.resolve({ data: idsDuCompte.map((id) => ({ id })), error: null }).then(ok, bad); },
      };
      return q;
    },
  };
  const action = new Function('createAdminClient', 'insertFigurantPhoto', code + ';return enregistrerPhotosCandidature;')(() => db, async () => ({ id: `nouvelle-${++n}` }));
  return { action, ecritures };
}
const fichier = () => new File([new Uint8Array([1, 2, 3])], 'photo.jpg', { type: 'image/jpeg' });

test('trois emplacements remplis par trois photos différentes : tout est rattaché', async () => {
  const f = fixture(['a', 'b', 'c']);
  const form = new FormData();
  form.set('photo_portrait__existante', 'a'); form.set('photo_pied__existante', 'b'); form.set('photo_selfie__existante', 'c');
  const res = await f.action('fig', 'cand', form);
  assert.equal(res.error, undefined);
  assert.deepEqual(f.ecritures[0].valeur.map((l) => l.emplacement), ['portrait', 'pied', 'selfie']);
});

test('nouveaux fichiers pour deux emplacements + photo du compte pour le troisième : accepté', async () => {
  const f = fixture(['a']);
  const form = new FormData();
  form.append('photo_portrait', fichier()); form.append('photo_pied', fichier()); form.set('photo_selfie__existante', 'a');
  const res = await f.action('fig', 'cand', form);
  assert.equal(res.error, undefined);
  assert.equal(f.ecritures[0].valeur.length, 3);
});

test('la même photo du compte choisie pour deux emplacements : refusé, rien n\'est enregistré', async () => {
  const f = fixture(['a', 'c']);
  const form = new FormData();
  form.set('photo_portrait__existante', 'a'); form.set('photo_pied__existante', 'a'); form.set('photo_selfie__existante', 'c');
  const res = await f.action('fig', 'cand', form);
  assert.match(res.error, /manque : pied/);
  assert.equal(f.ecritures.length, 0);
});

test('un emplacement obligatoire absent : refusé avec son nom', async () => {
  const f = fixture([]);
  const form = new FormData();
  form.append('photo_selfie', fichier());
  const res = await f.action('fig', 'cand', form);
  assert.match(res.error, /manque : portrait, pied/);
  assert.equal(f.ecritures.length, 0);
});

// ---- Complétion avec la fiche ----
const lib = (() => {
  const js = ts.transpileModule(readFileSync(new URL('../src/lib/candidatures/photos-manquantes.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', js)(mod, mod.exports);
  return mod.exports;
})();
const plain = (x) => JSON.parse(JSON.stringify(x));
const fiche = [
  { id: 'p1', type: 'portrait', created_at: '2026-10-07' },
  { id: 'p2', type: 'portrait', created_at: '2026-11-01' },
  { id: 'd1', type: 'pied', created_at: '2026-10-07' },
  { id: 's1', type: 'selfie', created_at: '2026-10-07' },
  { id: 's2', type: 'selfie', created_at: '2026-11-29' },
  { id: 'a1', type: 'autre', created_at: '2026-10-07' },
];

test('emplacements manquants', () => {
  assert.deepEqual(plain(lib.emplacementsManquants([{ emplacement: 'selfie' }])), ['portrait', 'pied']);
  assert.deepEqual(plain(lib.emplacementsManquants([{ emplacement: 'portrait' }, { emplacement: 'pied' }, { emplacement: 'selfie' }, { emplacement: 'autre' }])), []);
});

test('complétion : la photo la plus récente de la fiche pour chaque emplacement manquant, sans reprendre une photo déjà rattachée', () => {
  const res = plain(lib.photosAComplete([{ id: 's2', emplacement: 'selfie' }], fiche));
  assert.deepEqual(res.map((r) => [r.emplacement, r.photo.id]), [['portrait', 'p2'], ['pied', 'd1']]);
  const sans = plain(lib.photosAComplete([], [{ id: 'd1', type: 'pied', created_at: '2026-10-07' }]));
  assert.deepEqual(sans.map((r) => r.emplacement), ['pied']);
});

test('complétion : candidature déjà complète, ou fiche sans photo pour l\'emplacement : rien à ajouter', () => {
  const complete = [{ id: 'x', emplacement: 'portrait' }, { id: 'y', emplacement: 'pied' }, { id: 'z', emplacement: 'selfie' }];
  assert.deepEqual(plain(lib.photosAComplete(complete, fiche)), []);
  assert.deepEqual(plain(lib.photosAComplete([{ id: 's1', emplacement: 'selfie' }], [{ id: 's1', type: 'selfie', created_at: '2026-10-07' }])), []);
});
