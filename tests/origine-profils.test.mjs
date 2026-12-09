// D'où vient un profil du Casting et du Présentiel (08/12/2026, demande de Loïc) : agent, lien du rôle, ajout rapide,
// ajouté·e par quelqu'un de l'équipe — enregistré à chaque ajout et affiché sur les cartes de l'équipe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const transpiler = (src) =>
  ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const noms = {};
new Function('require', 'exports', transpiler(lire('../src/lib/noms.ts')))(() => ({}), noms);
const lib = {};
new Function('require', 'exports', transpiler(lire('../src/lib/casting/origine.ts')))(
  (m) => (m === '@/lib/noms' ? noms : {}),
  lib
);

const base = { origine: null, created_at: '2026-12-08T10:00:00Z', candidature_id: null, booking_id: null, auteur: null, agent: null };
const mathieu = { prenom: 'mathieu', nom: 'Test' };

test('libellés d’origine', () => {
  assert.equal(
    lib.libelleOrigine({ ...base, origine: 'agent', agent: { nom: 'Julie Agent', agence: 'Agence X' } }),
    '🤝 Proposé·e par Julie Agent (Agence X) · le 08/12'
  );
  assert.equal(lib.libelleOrigine({ ...base, origine: 'lien' }), '🔗 Inscrit·e via le lien du rôle · le 08/12');
  assert.equal(lib.libelleOrigine({ ...base, origine: 'ajout_rapide', auteur: mathieu }), '⚡ Ajout rapide par Mathieu TEST · le 08/12');
  assert.equal(lib.libelleOrigine({ ...base, origine: 'equipe', auteur: mathieu }), '➕ Ajouté·e par Mathieu TEST · le 08/12');
  assert.equal(
    lib.libelleOrigine({ ...base, origine: 'equipe', auteur: mathieu, candidature_id: 'c' }),
    '➕ Ajouté·e par Mathieu TEST depuis sa candidature · le 08/12'
  );
  assert.equal(lib.libelleOrigine({ ...base, origine: 'equipe', booking_id: 'b' }), '➕ Ajouté·e depuis Booking · le 08/12');
});

test('anciens profils : origine déduite sans date, ou rien', () => {
  assert.equal(lib.libelleOrigine({ ...base, candidature_id: 'c' }), '➕ Ajouté·e depuis sa candidature');
  assert.equal(lib.libelleOrigine(base), null);
  // Une proposition d'agent rattachée suffit, même sans origine enregistrée.
  assert.match(lib.libelleOrigine({ ...base, agent: { nom: 'A', agence: null } }), /^🤝 Proposé·e par A$/);
});

test('présentiel : qui a mis la personne sur la journée', () => {
  assert.equal(lib.libelleMisAuPresentiel(mathieu, '2026-12-08T23:30:00Z'), '📅 Mis·e au présentiel par Mathieu TEST · le 09/12');
  assert.equal(lib.libelleMisAuPresentiel(null, '2026-12-08T10:00:00Z'), null);
});

test('chaque ajout enregistre son origine', () => {
  const casting = lire('../src/lib/casting/actions.ts');
  assert.match(casting, /origine: "equipe",\s+ajoute_par: auteur\?\.id \?\? null/);
  assert.match(lire('../src/lib/casting/ajout-rapide-actions.ts'), /origine: "ajout_rapide", ajoute_par: \(await getCurrentProfile\(\)\)\?\.id/);
  assert.equal((lire('../src/lib/casting/rejoindre-actions.ts').match(/origine: "lien"/g) ?? []).length, 2);
  assert.match(lire('../src/lib/casting/agents-fiche.ts'), /notes, origine: "agent" \}/);
  const presentiel = lire('../src/lib/casting-presentiel/actions.ts');
  assert.equal((presentiel.match(/ajoute_par: /g) ?? []).length, 3);
});

test('origine affichée seulement sur les pages de l’équipe', () => {
  assert.match(lire('../src/app/casting/page.tsx'), /getOriginesEntrees\(entryIds\)/);
  assert.match(lire('../src/components/casting-presentiel/journee-contenu.tsx'), /getOriginesEntrees\(/);
  // Les liens de partage passent par getCastingEntries, qui ne lit ni l'origine ni l'auteur.
  const data = lire('../src/lib/casting/data.ts');
  const select = data.slice(data.indexOf('export async function getCastingEntries'), data.indexOf('.eq("projet_id", projetId)', data.indexOf('export async function getCastingEntries')));
  assert.doesNotMatch(select, /ajoute_par|origine/);
  const migration = lire('../supabase/migrations/20261208000003_origine_profils_casting.sql');
  assert.match(migration, /origine in \('equipe', 'ajout_rapide', 'agent', 'lien'\)/);
});
