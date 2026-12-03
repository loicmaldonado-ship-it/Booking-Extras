// Rouvrir l'envoi d'un profil dont le lien répondrait « Déjà envoyé » : qui est rouvert, qui est refusé, et quel statut.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const js = ts.transpileModule(readFileSync(new URL('../src/lib/casting/rouvrir-envoi.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const ex = {};
new Function('require', 'exports', js)((n) => { throw new Error('require ' + n); }, ex);
const { decisionReouverture, STATUTS_DEPOT_FERME } = ex;
const plain = (x) => JSON.parse(JSON.stringify(x));
const d = (submitted_at, statut) => plain(decisionReouverture({ submitted_at, statut }));
const ENVOYE = '2026-11-20T10:00:00Z';

test('selftape déjà transmise, statut « À traiter » : rouvert et repasse en Incomplet', () => {
  assert.deepEqual(d(ENVOYE, 'envoyé'), { action: 'rouvrir', statut: 'proposé' });
});
test('transmis et « Complet » : rouvert, repasse en Incomplet (le dépôt serait fermé sinon)', () => {
  assert.deepEqual(d(ENVOYE, 'attente_validation'), { action: 'rouvrir', statut: 'proposé' });
});
test('transmis avec un autre statut (à relancer, à rappeler…) : rouvert, statut conservé', () => {
  for (const s of ['a_relancer', 'doit_rappeler', 'a_rappeler', 'attente_reponse_booking', 'proposé', 'a_rebooker', 'a_annuler'])
    assert.deepEqual(d(ENVOYE, s), { action: 'rouvrir', statut: null }, s);
});
test('validé, confirmé, indisponible, annulé : jamais rouverts d\'office, avec la raison', () => {
  for (const s of ['valide', 'confirmé', 'indisponible', 'annulé']) {
    const r = d(ENVOYE, s);
    assert.equal(r.action, 'refuser', s);
    assert.match(r.raison, /change d'abord son statut/);
    assert.equal(d(null, s).action, 'refuser', s + ' sans envoi');
  }
});
test('lien déjà ouvert (rien transmis, statut qui ne ferme pas) : rien à faire', () => {
  for (const s of ['proposé', 'envoyé', 'a_relancer', 'doit_rappeler']) assert.deepEqual(d(null, s), { action: 'rien' }, s);
});
test('« Complet » sans envoi : le dépôt est quand même fermé par le statut, il est rouvert', () => {
  assert.deepEqual(d(null, 'attente_validation'), { action: 'rouvrir', statut: 'proposé' });
});
test('la liste des statuts fermés correspond à celle du verrou de la base', () => {
  assert.deepEqual([...STATUTS_DEPOT_FERME].sort(), ['annulé', 'attente_validation', 'confirmé', 'indisponible', 'valide']);
});
