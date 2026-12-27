// Avis du réal (lien réal) bien visibles dans le Casting (27/12/2026) : carte repliée, carte du profil, filtre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const code = ts.transpileModule(lire('../src/lib/casting/avis.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const lib = {};
new Function('require', 'exports', code)(() => ({}), lib);
const av = (...l) => l.map((avis, i) => ({ nom: `R${i}`, role: '', avis }));

test('compte les profils par sorte d’avis (deux réal en désaccord : le profil compte des deux côtés)', () => {
  assert.deepEqual(lib.compterAvisProfils([]), { oui: 0, peut_etre: 0, non: 0 });
  assert.deepEqual(
    lib.compterAvisProfils([av('peut_etre'), av('peut_etre', 'peut_etre'), av('oui', 'non'), av()]),
    { oui: 1, peut_etre: 2, non: 1 }
  );
});

test('symbole + mot pour chaque avis (jamais la couleur seule)', () => {
  assert.deepEqual(lib.AVIS_SYMBOLES, { oui: '✓', peut_etre: '?', non: '✕' });
});

test('les trois endroits branchés', () => {
  assert.match(lire('../src/app/casting/page.tsx'), /avisReel: compterAvisProfils\(/);
  assert.match(lire('../src/components/casting/casting-roles-liste.tsx'), /<ResumeAvisReel compte=\{it\.avisReel\} \/>/);
  assert.match(lire('../src/components/casting/casting-entry-manage-card.tsx'), /<AvisReelProfil avis=\{avisReel\} \/>/);
  assert.match(lire('../src/components/casting/casting-role-section.tsx'), /aria-label="Filtrer sur l'avis du réal"/);
});
