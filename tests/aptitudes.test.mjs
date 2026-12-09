// Langues, sports, aptitudes sur les fiches + réponses « précise » aux questions d'annonce (09/12/2026, demande de Loïc).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { validateCandidatureChoices } from '../src/lib/candidatures/validation.ts';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const transpiler = (src) =>
  ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const lib = {};
new Function('require', 'exports', transpiler(lire('../src/lib/figurants/aptitudes.ts')))(() => ({}), lib);
const MIGRATION = lire('../supabase/migrations/20261209000003_aptitudes.sql');

test('saisie nettoyée : orthographe des suggestions, majuscule, doublons, longueur', () => {
  const langues = lib.CHAMPS_APTITUDES.find((c) => c.cle === 'langues');
  assert.deepEqual(lib.normaliserAptitudes(['wolof', ' ANGLAIS ', 'Wolof', '', 'tamoul', 42], langues.suggestions), ['Wolof', 'Anglais', 'Tamoul']);
  assert.deepEqual(lib.normaliserAptitudes(['langue des signes (lsf)'], langues.suggestions), ['Langue des signes (LSF)']);
  const long = 'x'.repeat(200);
  assert.equal(lib.normaliserAptitudes([long], [])[0].length, lib.LONGUEUR_MAX_APTITUDE);
  const beaucoup = Array.from({ length: 50 }, (_, i) => `Valeur ${i}`);
  assert.equal(lib.normaliserAptitudes(beaucoup, []).length, lib.NOMBRE_MAX_APTITUDES);
});

test('formulaire : listes lues seulement si la section est présente', () => {
  const fd = new FormData();
  fd.append('langues', 'wolof');
  assert.equal(lib.formulaireAvecAptitudes(fd), false);
  fd.append('aptitudes_presentes', '1');
  fd.append('sports', 'boxe thaï');
  fd.append('aptitudes', 'permis b');
  assert.equal(lib.formulaireAvecAptitudes(fd), true);
  assert.deepEqual(lib.lireAptitudes(fd), { langues: ['Wolof'], sports: ['Boxe thaï'], aptitudes: ['Permis B'] });
});

test('candidature d’une personne connectée : ajoute sans rien retirer', () => {
  const fusion = lib.fusionnerAptitudes(
    { langues: ['Anglais'], sports: null, aptitudes: ['Permis B'] },
    { langues: ['Wolof', 'anglais'], sports: ['Judo'], aptitudes: [] }
  );
  assert.deepEqual(fusion, { langues: ['Anglais', 'Wolof'], sports: ['Judo'], aptitudes: ['Permis B'] });
  assert.equal(lib.resumeAptitudes(fusion), 'Anglais, Wolof · Judo · Permis B');
  assert.equal(lib.resumeAptitudes({ langues: [], sports: [], aptitudes: [] }), null);
});

test('question « si oui, précise » : obligatoire sur oui, vide sur non, longueur limitée', () => {
  const q = [{ id: 'q1', avec_precision: true }, { id: 'q2' }];
  const form = (entrees) => {
    const f = new FormData();
    for (const [k, v] of entrees) f.append(k, v);
    return f;
  };
  assert.deepEqual(validateCandidatureChoices(form([['question_q1', 'oui'], ['precision_q1', '  wolof  '], ['question_q2', 'non']]), q, []), {
    ok: true,
    reponses: [
      { annonce_question_id: 'q1', reponse: true, precision_texte: 'wolof' },
      { annonce_question_id: 'q2', reponse: false },
    ],
    disponibilites: [],
  });
  assert.equal(validateCandidatureChoices(form([['question_q1', 'oui'], ['question_q2', 'oui']]), q, []).ok, false);
  assert.equal(validateCandidatureChoices(form([['question_q1', 'oui'], ['precision_q1', '   '], ['question_q2', 'oui']]), q, []).ok, false);
  assert.equal(validateCandidatureChoices(form([['question_q1', 'oui'], ['precision_q1', 'x'.repeat(301)], ['question_q2', 'oui']]), q, []).ok, false);
  assert.deepEqual(validateCandidatureChoices(form([['question_q1', 'non'], ['question_q2', 'oui']]), q, []).reponses[0], {
    annonce_question_id: 'q1', reponse: false, precision_texte: null,
  });
});

test('migration : colonnes, effacement RGPD, valeurs réservées au serveur, précision des réponses', () => {
  for (const c of ['langues', 'sports', 'aptitudes']) {
    assert.match(MIGRATION, new RegExp(`add column if not exists ${c} text\\[\\] not null default '\\{\\}'`));
    assert.match(MIGRATION, new RegExp(`create index if not exists figurants_${c}_idx on public\\.figurants using gin \\(${c}\\)`));
    assert.match(MIGRATION, new RegExp(`new\\.${c} := '\\{\\}';`));
  }
  assert.match(MIGRATION, /before update of anonymisation_en_cours_at, anonymise on public\.figurants/);
  assert.match(MIGRATION, /revoke all on function public\.valeurs_aptitudes\(\) from public, anon, authenticated;/);
  assert.match(MIGRATION, /alter table public\.annonce_questions add column if not exists avec_precision boolean not null default false;/);
  assert.match(MIGRATION, /check \(precision_texte is null or char_length\(precision_texte\) <= 300\)/);
});

test('Base Profils : recherche par langue, sport, aptitude (valeur exacte), comptée comme un critère', () => {
  const query = lire('../src/lib/figurants/query.ts');
  assert.match(query, /if \(params\.langue\) query = query\.contains\("langues", \[params\.langue\]\);/);
  assert.match(query, /if \(params\.sport\) query = query\.contains\("sports", \[params\.sport\]\);/);
  assert.match(query, /if \(params\.aptitude\) query = query\.contains\("aptitudes", \[params\.aptitude\]\);/);
  const contexte = lire('../src/lib/figurants/contexte-liste.ts');
  assert.match(contexte, /filters\.langue \|\|\s+filters\.sport \|\|\s+filters\.aptitude/);
  assert.deepEqual(lib.PARAM_APTITUDE, { langues: 'langue', sports: 'sport', aptitudes: 'aptitude' });
});

test('les réponses précisées s’affichent partout où les réponses apparaissent', () => {
  for (const f of ['../src/app/candidatures/page.tsx', '../src/app/candidatures/[id]/page.tsx', '../src/lib/validation/data.ts', '../src/lib/candidatures/actions.ts']) {
    assert.match(lire(f), /precision_texte/, f);
  }
  for (const f of ['../src/components/candidatures/candidatures-table.tsx', '../src/components/candidatures/tri-rapide.tsx', '../src/components/validation/validation-mes.tsx']) {
    assert.match(lire(f), /q\.precision &&/, f);
  }
});
