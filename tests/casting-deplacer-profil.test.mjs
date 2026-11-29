// Casting : déplacer un profil d'un rôle à un autre du même projet (la même entrée change de role_id).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const src = readFileSync(new URL('../src/lib/casting/actions.ts', import.meta.url), 'utf8');
const file = ts.createSourceFile('actions.ts', src, ts.ScriptTarget.Latest, true);
const code = ts.transpileModule(
  file.statements.filter((s) => ts.isFunctionDeclaration(s) && s.name?.text === 'deplacerCastingEntry').map((s) => s.getText(file).replace(/^export /, '')).join('\n'),
  { compilerOptions: { module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2022 } }
).outputText;

// Tables simulées : le profil, les rôles, et ce que la base répond aux lectures/écritures.
function montage({ entry = { id: 'e1', projet_id: 'p1', role_id: 'chauffeur', figurant_id: 'louis' }, roles = { boulanger: { id: 'boulanger', nom: 'Boulanger', projet_id: 'p1' } }, dejaLa = null, accesRefuse = null, erreurMaj = null, majVide = false, erreurLecture = false } = {}) {
  const ecritures = [], revalidations = [];
  const db = {
    from(table) {
      let filtres = {}, op = 'read', valeur = null;
      const q = {
        select() { return q; },
        eq(col, val) { filtres[col] = val; return q; },
        update(v) { op = 'update'; valeur = v; return q; },
        maybeSingle: async () => {
          if (table === 'casting_entries' && filtres.id) return { data: entry, error: null };
          if (table === 'casting_roles') return { data: roles[filtres.id] ?? null, error: null };
          if (table === 'casting_entries' && filtres.role_id) return { data: dejaLa, error: erreurLecture ? { message: 'x' } : null };
          return { data: null, error: null };
        },
        then(ok, bad) {
          if (op === 'update') ecritures.push({ table, valeur, filtres });
          return Promise.resolve({ data: erreurMaj || majVide ? (majVide ? [] : null) : [{ id: filtres.id }], error: erreurMaj }).then(ok, bad);
        },
      };
      return q;
    },
  };
  const action = new Function('createAdminClient', 'checkProjetAccess', 'revalidatePath', code + ';return deplacerCastingEntry;')(
    () => db, async () => accesRefuse, (p) => revalidations.push(p)
  );
  return { action, ecritures, revalidations };
}

test('déplacement normal : la même entrée change de rôle, la page casting est rafraîchie', async () => {
  const m = montage();
  const res = await m.action('e1', 'boulanger');
  assert.deepEqual(JSON.parse(JSON.stringify(res)), { success: true, roleNom: 'Boulanger' });
  assert.equal(m.ecritures.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(m.ecritures[0].valeur)), { role_id: 'boulanger' });
  // L'écriture ne vise que cette entrée, et seulement tant qu'elle est encore dans son rôle d'origine.
  assert.equal(m.ecritures[0].filtres.id, 'e1');
  assert.equal(m.ecritures[0].filtres.role_id, 'chauffeur');
  assert.deepEqual(m.revalidations, ['/casting']);
});

test('refusé sans droit sur le projet : rien n\'est écrit', async () => {
  const m = montage({ accesRefuse: 'Non autorisé.' });
  const res = await m.action('e1', 'boulanger');
  assert.equal(res.error, 'Non autorisé.');
  assert.equal(m.ecritures.length, 0);
});

test('refusé : rôle d\'un autre projet, rôle inconnu, ou même rôle', async () => {
  const autre = montage({ roles: { x: { id: 'x', nom: 'Autre', projet_id: 'AUTRE' } } });
  assert.match((await autre.action('e1', 'x')).error, /introuvable dans ce projet/);
  assert.match((await montage().action('e1', 'inconnu')).error, /introuvable dans ce projet/);
  assert.match((await montage().action('e1', 'chauffeur')).error, /déjà dans ce rôle/);
  assert.equal(autre.ecritures.length, 0);
});

test('refusé : le profil est déjà dans le rôle visé, avec son nom dans le message', async () => {
  const m = montage({ dejaLa: { id: 'autre-entree' } });
  const res = await m.action('e1', 'boulanger');
  assert.match(res.error, /déjà dans « Boulanger »/);
  assert.equal(m.ecritures.length, 0);
});

test('lecture impossible, conflit à l\'écriture ou profil déjà déplacé : message clair, jamais un faux succès', async () => {
  assert.match((await montage({ erreurLecture: true }).action('e1', 'boulanger')).error, /Vérification impossible/);
  assert.match((await montage({ erreurMaj: { code: '23505', message: 'dup' } }).action('e1', 'boulanger')).error, /déjà dans « Boulanger »/);
  assert.match((await montage({ erreurMaj: { code: 'XX', message: 'boom' } }).action('e1', 'boulanger')).error, /a échoué/);
  assert.match((await montage({ majVide: true }).action('e1', 'boulanger')).error, /vient de changer de rôle/);
});

test('profil introuvable', async () => {
  const m = montage({ entry: null });
  assert.equal((await m.action('e1', 'boulanger')).error, 'Profil introuvable.');
});
