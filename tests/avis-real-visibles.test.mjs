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

// Lien réal (27/12/2026) : les profils se rangent d'après les avis, et chaque réal voit l'avis des autres.
test('lien réal : Oui, puis Peut-être, puis sans avis, puis que des Non — ordre de l’équipe gardé à rang égal', () => {
  const avisDe = { a: [], b: ['non'], c: ['peut_etre'], d: ['oui', 'non'], e: [], f: ['peut_etre', 'non'], g: ['oui'] };
  assert.deepEqual(lib.trierParAvis(Object.keys(avisDe), (k) => avisDe[k]), ['d', 'g', 'c', 'f', 'a', 'e', 'b']);
  const page = lire('../src/app/partage/casting/[token]/page.tsx');
  assert.match(page, /options\.avis \? await getAvisDuLien\(token\)/);
  assert.match(page, /trierParAvis\(\s+\(entriesByRole\.get\(role\.id\) \?\? \[\]\)\.filter\(\(e\) => e\.statut !== "valide"\)/);
});

test('lien réal : l’avis des autres est montré avec leur prénom, jamais leur identifiant', () => {
  const reel = lire('../src/lib/casting/reel.ts');
  const fn = reel.slice(reel.indexOf('export async function lireAvisDesAutres'), reel.indexOf('// null retire l'));
  assert.match(fn, /if \(a\.visiteur_id === visiteurId\) continue;/);
  assert.match(fn, /push\(\{ nom: a\.visiteur_nom, role: a\.visiteur_role, avis: a\.avis \}\)/, 'pas d’identifiant renvoyé');
  assert.match(fn, /\.eq\("lien_id", lien\.id\)/, 'seulement les avis de ce lien');
  const carte = lire('../src/components/casting/casting-real-entry-card.tsx');
  assert.match(carte, /\{def\.symbole\} \{t\(lang, def\.cle\)\} <span className="font-medium">· \{a\.nom\}<\/span>/, 'symbole + mot + prénom');
  assert.match(carte, /<AvisDesAutres avis=\{avisAutres\} lang=\{lang\} \/>/);
  assert.match(carte, /t\(lang, "avis_des_autres"\)/);
  assert.match(carte, /monAvis \? \[\{ nom: t\(lang, "avis_moi"\), role: "", avis: monAvis \}\] : \[\]/, 'mon avis écrit aussi sous le nom');
});
