// Message de relance du casting : nouvelles indications + lien de dépôt, avec un passage à remplacer qui bloque l'envoi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const js = ts.transpileModule(readFileSync(new URL('../src/lib/casting/message-template.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const ex = {};
new Function('require', 'exports', js)((n) => { throw new Error('require ' + n); }, ex);
const { defaultCastingRelanceMessage, defaultCastingInviteMessage, MARQUE_A_REMPLIR } = ex;
const role = { nom: 'BodyGuard', date_tournage: '2026-12-19', date_limite_envoi: null, nb_videos: 1, photo_labels: [], demande_bande_demo: false, message_corps: null };

test('la relance contient le lien, le prénom, la signature et le passage à remplacer', () => {
  const m = defaultCastingRelanceMessage(role);
  for (const t of ['{prenom}', '{lien}', '{role}', '{projet}', '{signature}', MARQUE_A_REMPLIR]) assert.ok(m.includes(t), t);
  assert.ok(m.endsWith('{signature}'), 'la signature reste en dernier');
});

test('la ligne « répondre avant » n\'apparaît que s\'il y a une date limite', () => {
  assert.doesNotMatch(defaultCastingRelanceMessage(role), /\{deadline\}/);
  assert.match(defaultCastingRelanceMessage({ ...role, date_limite_envoi: '2026-12-30' }), /\{deadline\}/);
});

test('l\'invitation par défaut contient aussi le lien (le garde « Déjà envoyé » s\'applique aux deux)', () => {
  assert.ok(defaultCastingInviteMessage(role).includes('{lien}'));
});

test('le passage à remplacer est repérable (l\'interface bloque l\'envoi tant qu\'il reste)', () => {
  assert.ok(MARQUE_A_REMPLIR.length > 10 && !MARQUE_A_REMPLIR.includes('{'));
});
