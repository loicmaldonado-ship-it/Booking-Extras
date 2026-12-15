// Bug du 15/12/2026 : des profils cochés sur plusieurs pages de candidatures, mais « Ajouter à un casting » ne
// proposait que ceux de la page affichée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const table = readFileSync(new URL('../src/components/candidatures/candidatures-table.tsx', import.meta.url), 'utf8');

test('la sélection reprend les profils cochés sur les autres pages', () => {
  assert.match(table, /const \[connues, setConnues\] = useState<Map<string, Row>>/);
  assert.match(table, /for \(const r of rows\) next\.set\(r\.id, r\);/);
  assert.match(table, /const selection = Array\.from\(selected\)\s*\.map\(\(id\) => rows\.find\(\(r\) => r\.id === id\) \?\? connues\.get\(id\)\)/);
  assert.doesNotMatch(table, /const selection = rows\.filter\(\(r\) => selected\.has\(r\.id\)/);
});

test('la liste n\'est pas recréée en changeant de page (sinon la sélection serait perdue)', () => {
  const page = readFileSync(new URL('../src/app/candidatures/page.tsx', import.meta.url), 'utf8');
  // Props de premier niveau de <CandidaturesTable … /> (8 espaces d'indentation) : aucune « key ».
  const apres = page.split('<CandidaturesTable')[1].split('\n      />')[0];
  const props = apres.split('\n').filter((l) => /^ {8}[a-zA-Z]/.test(l));
  assert.ok(props.length > 3, 'props lues');
  assert.ok(!props.some((l) => /^ {8}key=/.test(l)));
});
