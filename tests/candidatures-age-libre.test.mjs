import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Copie de lireAge (src/lib/candidatures/filtres.ts), vérifiée identique ci-dessous.
function lireAge(valeur) {
  const propre = (valeur ?? '').trim();
  if (!/^\d{1,3}$/.test(propre)) return null;
  const n = Number(propre);
  return n <= 120 ? n : null;
}

test('lireAge keeps whole ages from 0 to 120 and ignores anything else', () => {
  assert.equal(lireAge('18'), 18);
  assert.equal(lireAge(' 55 '), 55);
  assert.equal(lireAge('0'), 0);
  assert.equal(lireAge('120'), 120);
  for (const v of ['', null, undefined, 'abc', '-3', '18.5', '121', '1e2', '1000']) assert.equal(lireAge(v), null, String(v));
  assert.match(src('src/lib/candidatures/filtres.ts'), /if \(!\/\^\\d\{1,3\}\$\/\.test\(propre\)\) return null;\n  const n = Number\(propre\);\n  return n <= 120 \? n : null;/);
});

test('the candidatures page filters age with lireAge and the bar offers typed age boxes', () => {
  const page = src('src/app/candidatures/page.tsx');
  assert.match(page, /const ageMin = lireAge\(params\.age_min\);/);
  assert.match(page, /const ageMax = lireAge\(params\.age_max\);/);
  const barre = src('src/components/candidatures/filtres-candidatures.tsx');
  assert.match(barre, /aria-label="Âge minimum"/);
  assert.match(barre, /aria-label="Âge maximum"/);
  assert.match(barre, /if \(a !== null && b !== null && a > b\) \[a, b\] = \[b, a\];/);
});
