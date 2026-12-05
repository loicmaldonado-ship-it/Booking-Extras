// Espace perso : messages rangés par projet puis par type, repliés sauf ce qui reste à cocher (chantier 3, 05/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const charger = (f, deps) => {
  const mod = {};
  const require = (n) => deps[n];
  new Function('exports', 'require', ts.transpileModule(lire(f), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(mod, require);
  return mod;
};
const types = charger('src/lib/candidats/types.ts', {});
const { grouperMessagesEspacePerso } = charger('src/lib/candidats/messages-groupes.ts', { '@/lib/candidats/types': types });

let n = 0;
const msg = (projet_id, categorie, created_at, extra = {}) => ({
  id: `m${++n}`, figurant_id: 'f', projet_id, categorie, created_at, sender: 'staff', corps: '…', bien_recu: true, ...extra,
});
const infos = { a: { label: 'Terrae Motus', archive: false }, b: { label: 'Heureux Gagnants', archive: false }, z: { label: 'Vieux projet', archive: true } };

test('par projet : en cours (plus récent en haut), puis archivés, puis messages généraux', () => {
  const g = grouperMessagesEspacePerso([
    msg('z', 'booking', '2026-12-04'),
    msg(null, 'espace_perso', '2026-12-05'),
    msg('a', 'booking', '2026-11-01'),
    msg('b', 'convocation', '2026-12-01'),
  ], infos);
  assert.deepEqual(g.map((x) => x.label), ['Heureux Gagnants', 'Terrae Motus', 'Vieux projet', 'Booking Extras']);
});

test('par type, dans l\'ordre des catégories ; messages du plus récent au plus ancien', () => {
  const [g] = grouperMessagesEspacePerso([
    msg('a', 'essayage', '2026-12-01'),
    msg('a', 'booking', '2026-11-01'),
    msg('a', 'booking', '2026-11-20'),
  ], infos);
  assert.deepEqual(g.types.map((t) => t.label), ['Booking', 'Essayage']);
  assert.deepEqual(g.types[0].messages.map((m) => m.created_at), ['2026-11-20', '2026-11-01']);
  assert.equal(g.total, 3);
});

test('tout replié sauf ce qui reste à cocher « BIEN REÇU »', () => {
  const g = grouperMessagesEspacePerso([
    msg('a', 'booking', '2026-12-05'),
    msg('a', 'convocation', '2026-12-01'),
    msg('b', 'essayage', '2026-11-01', { bien_recu: false }),
    msg('b', 'booking', '2026-11-02'),
  ], infos);
  const [a, b] = [g.find((x) => x.label === 'Terrae Motus'), g.find((x) => x.label === 'Heureux Gagnants')];
  assert.equal(a.ouvert, false);
  assert.equal(b.ouvert, true);
  assert.equal(b.nonLus, 1);
  assert.deepEqual(b.types.map((t) => [t.label, t.ouvert, t.nonLus]), [['Booking', false, 0], ['Essayage', true, 1]]);
});

test('rien à cocher : seul le projet le plus récent est ouvert ; un seul type est ouvert d\'office ; mes propres messages ne comptent pas', () => {
  const g = grouperMessagesEspacePerso([
    msg('a', 'booking', '2026-12-05'),
    msg('b', 'booking', '2026-11-01', { sender: 'figurant', bien_recu: false }),
  ], infos);
  assert.deepEqual(g.map((x) => [x.label, x.ouvert, x.nonLus]), [['Terrae Motus', true, 0], ['Heureux Gagnants', false, 0]]);
  assert.equal(g[0].types[0].ouvert, true);
});

test('l\'espace perso utilise ce rangement', () => {
  assert.match(lire('src/components/candidats/message-thread.tsx'), /grouperMessagesEspacePerso\(messages, projetInfoById\)/);
});
