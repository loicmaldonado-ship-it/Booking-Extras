// Safari refuse writeText après une attente : le texte attendu (requête) doit passer par ClipboardItem sous forme de
// promesse, la copie étant demandée avant l'attente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../src/lib/copier-texte.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const ex = {};
new Function('exports', code)(ex);

test('avec ClipboardItem : la copie est demandée tout de suite, avec la promesse du texte', async () => {
  const ecrits = [];
  globalThis.ClipboardItem = class { constructor(d) { this.d = d; } };
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { write: async (items) => { ecrits.push(items); await items[0].d['text/plain']; }, writeText: async () => { throw new Error('refusé'); } } }, configurable: true });
  let livre;
  const texte = new Promise((r) => { livre = r; });
  const copie = ex.copierTexte(texte);
  assert.equal(ecrits.length, 1); // demandée avant que le texte n'arrive
  livre('a@x.fr ; b@y.fr');
  await copie;
  assert.equal(await (await ecrits[0][0].d['text/plain']).text(), 'a@x.fr ; b@y.fr');
});

test('texte en erreur : la copie échoue (le bouton affiche « Erreur »)', async () => {
  globalThis.ClipboardItem = class { constructor(d) { this.d = d; } };
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { write: async (items) => { await items[0].d['text/plain']; } } }, configurable: true });
  await assert.rejects(() => ex.copierTexte(Promise.reject(new Error('403'))));
});

test('sans ClipboardItem : repli sur writeText', async () => {
  delete globalThis.ClipboardItem;
  const ecrits = [];
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async (t) => { ecrits.push(t); } } }, configurable: true });
  await ex.copierTexte('abc');
  assert.deepEqual(ecrits, ['abc']);
});
