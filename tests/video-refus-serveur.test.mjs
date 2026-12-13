import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');
const compiler = (chemin) =>
  ts.transpileModule(lire(chemin), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function chargerEnvoi(evenements) {
  const erreurs = {};
  new Function('require', 'exports', compiler('src/lib/media/upload-error.ts'))(() => ({}), erreurs);
  const envoi = {};
  new Function('require', 'exports', compiler('src/lib/media/upload-video.ts'))(
    (nom) => (nom === '@/lib/casting/upload-actions' ? { logCastingUploadEvent: async (e) => evenements.push(e) } : erreurs),
    envoi
  );
  return envoi;
}

// 13/12/2026 : deux comédiens en statut « CONFIRMÉ » (dépôt fermé) voyaient « Envoi impossible pour le moment.
// Réessaie… » et réessayaient pour rien. Le refus de notre serveur s'affiche maintenant tel quel.
test('refus du serveur avant l’envoi : sa raison est affichée et notée, sans nouvel essai', async () => {
  const evenements = [];
  const { envoyerVideo } = chargerEnvoi(evenements);
  let demandes = 0;
  const raison = "L'envoi est fermé pour ce casting. Contacte l'équipe de casting pour qu'elle le rouvre.";
  await assert.rejects(
    envoyerVideo({
      file: { size: 10, type: 'video/mp4' },
      signal: new AbortController().signal,
      onProgress() {},
      createSlot: async () => (demandes++, { error: raison }),
      logContext: { source: 'candidat', requestToken: 'jeton' },
    }),
    (e) => e.message === raison
  );
  assert.equal(demandes, 1, 'un refus ne se réessaie pas tout seul');
  assert.equal(evenements.length, 1);
  assert.equal(evenements[0].outcome, 'erreur');
  assert.equal(evenements[0].errorMessage, raison, 'le journal des envois garde la vraie raison');
});

test('réponse du serveur sans raison ni emplacement : message général', async () => {
  const { envoyerVideo } = chargerEnvoi([]);
  await assert.rejects(
    envoyerVideo({
      file: { size: 10, type: 'video/mp4' },
      signal: new AbortController().signal,
      onProgress() {},
      createSlot: async () => ({}),
      logContext: { source: 'candidat', requestToken: 'jeton' },
    }),
    /Envoi impossible pour le moment/
  );
});

test('dépôt fermé : le message dit à qui s’adresser, aux deux étapes (emplacement et enregistrement)', () => {
  const actions = lire('src/lib/casting/upload-actions.ts');
  assert.match(actions, /const DEPOT_FERME = "L'envoi est fermé pour ce casting\. Contacte l'équipe de casting pour qu'elle le rouvre\.";/);
  assert.equal(actions.split('if (isCastingSubmissionLocked(entry)) return { error: DEPOT_FERME };').length - 1, 2);
  assert.doesNotMatch(actions, /déjà été transmis ou clôturé/);
});
