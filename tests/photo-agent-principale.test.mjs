import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const charger = (chemin, require) => {
  const code = ts.transpileModule(lire(chemin), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  new Function('require', 'exports', code)(require, exports);
  return exports;
};
// Même règle que pickPortrait du site : essayage du projet, sinon portrait.
const pickPortrait = (photos, projetId) => photos?.find((p) => p.type === 'tenue' && p.projet_id === projetId) ?? photos?.find((p) => p.type === 'portrait') ?? null;
const vignette = charger('../src/lib/casting/vignette.ts', () => ({ pickPortrait }));
// Les clés « p:… » / « v:… » des médias retirés du lien viennent de medias-masques.ts (sans import).
const masques = charger('../src/lib/casting/medias-masques.ts', () => ({}));
const reel = charger('../src/lib/casting/reel-affichage.ts', (m) => (m === './medias-masques' ? masques : vignette));

const A1 = 'f1/casting-11111111-1111-4111-8111-111111111111.jpg';
const A2 = 'f1/casting-22222222-2222-4222-8222-222222222222.jpg';
const portrait = { id: 'p-portrait', type: 'portrait', url: 'portrait', storage_path: 'f1/portrait-x.jpg', created_at: '2026-01-01' };
// Rangées exprès dans le désordre : la base les rend par identifiant, pas par date d'envoi.
const agent2 = { id: 'a-aaa', type: 'casting', url: 'agent-2', storage_path: A2, created_at: '2026-12-04T10:00:02Z', casting_entry_id: 'e1', label: 'Pied' };
const agent1 = { id: 'z-zzz', type: 'casting', url: 'agent-1', storage_path: A1, created_at: '2026-12-04T10:00:01Z', casting_entry_id: 'e1', label: 'Portrait' };
const selftape = { id: 's1', type: 'casting', url: 'selftape', storage_path: 'f1/casting-33333333-3333-4333-8333-333333333333-Portrait-44444444-4444-4444-8444-444444444444.jpg', created_at: '2026-12-01', casting_entry_id: 'e1' };
const equipe = { id: 'q1', type: 'casting', url: 'equipe', storage_path: 'f1/staff-casting-portrait-55555555-5555-4555-8555-555555555555.jpg', created_at: '2026-12-01', casting_entry_id: 'e1' };
const autreRole = { id: 'o1', type: 'casting', url: 'autre-role', storage_path: 'f1/casting-66666666-6666-4666-8666-666666666666.jpg', created_at: '2026-11-01', casting_entry_id: 'e9' };
const essayage = { id: 't1', type: 'tenue', url: 'essayage', storage_path: 'f1/tenue-x.jpg', created_at: '2026-12-10', projet_id: 'p' };
const e1 = { id: 'e1', photo_vignette_id: null };

test("la première photo de l'agent passe devant le portrait de la fiche", () => {
  assert.equal(vignette.vignetteCasting(e1, [portrait, agent2, agent1], 'p'), 'agent-1');
  assert.equal(vignette.photoCarteCasting(e1, [portrait, agent2, agent1], 'p'), 'agent-1');
  assert.deepEqual(vignette.photosAgent(e1, [agent2, autreRole, selftape, equipe, agent1]).map((p) => p.url), ['agent-1', 'agent-2']);
});

test("un choix à la main et l'essayage du projet restent prioritaires", () => {
  assert.equal(vignette.vignetteCasting({ id: 'e1', photo_vignette_id: 'p-portrait' }, [portrait, agent1], 'p'), 'portrait');
  assert.equal(vignette.vignetteCasting(e1, [portrait, agent1, essayage], 'p'), 'essayage');
});

test("ni une photo de selftape, ni une photo ajoutée par l'équipe, ni une photo d'agent d'un autre rôle ne remplacent le portrait", () => {
  assert.equal(vignette.vignetteCasting(e1, [portrait, selftape, equipe, autreRole], 'p'), 'portrait');
  // Sans portrait, une photo envoyée pour ce rôle sert toujours de photo de carte (règle du 10/12).
  assert.equal(vignette.photoCarteCasting(e1, [selftape], 'p'), 'selftape');
});

test("fenêtre de choix : les photos envoyées pour le rôle sont dans l'ordre d'envoi", () => {
  assert.deepEqual(vignette.photosPourVignette(e1, [agent2, portrait, agent1], 'p').map((p) => p.url), ['agent-1', 'agent-2', 'portrait']);
});

test("lien réal : une photo d'agent retirée du lien laisse la place à la suivante, puis au portrait", () => {
  assert.equal(reel.vignetteReel(e1, [portrait, agent1, agent2], 'p'), 'agent-1');
  assert.equal(reel.vignetteReel({ ...e1, medias_masques: ['p:z-zzz'] }, [portrait, agent1, agent2], 'p'), 'agent-2');
  assert.equal(reel.vignetteReel({ ...e1, medias_masques: ['p:z-zzz', 'p:a-aaa'] }, [portrait, agent1, agent2], 'p'), 'portrait');
  // Le portrait retiré du lien : toujours aucune photo plutôt qu'une autre choisie à sa place.
  assert.equal(reel.vignetteReel({ ...e1, medias_masques: ['p:p-portrait'] }, [portrait], 'p'), null);
});

test("documents du casting : même ordre, sans les photos exclues", () => {
  assert.equal(reel.photoDocument(e1, [portrait, agent2, agent1], 'p').url, 'agent-1');
  assert.equal(reel.photoDocument({ ...e1, photos_exclues_docs: ['z-zzz'] }, [portrait, agent2, agent1], 'p').url, 'agent-2');
  assert.equal(reel.photoDocument({ ...e1, photos_exclues_docs: ['z-zzz', 'a-aaa'] }, [portrait, agent2, agent1], 'p').url, 'portrait');
  assert.equal(reel.photoDocument(e1, [portrait, agent1, essayage], 'p').url, 'essayage');
});

test("le guide et la fenêtre de choix expliquent la règle", () => {
  assert.match(lire('../src/app/aide/page.tsx'), /première photo envoyée par l&apos;agent pour ce rôle qui sert de photo principale/);
  assert.match(lire('../src/components/casting/casting-entry-manage-card.tsx'), /sinon première photo de l'agent, sinon portrait/);
});
