import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
// Les règles du pointage, exécutées telles quelles (fichier sans accès à la base).
const regles = {};
new Function('exports', ts.transpileModule(lire('src/lib/bookings/pointage-regles.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(regles);

const l = (id, nom, prenom, statut = 'confirmé', arriveLe = null) => ({ id, nom, prenom, statut, arriveLe });

// 29/12/2026, Loïc : « Les 6 sont de bonnes idées » — 1. Pointage le jour J : une grosse case « Arrivé·e » par
// personne, un compteur, les absent·es en haut avec leur numéro.
test('pointage : confirmé·es attendu·es, pas arrivé·es d\'abord, par nom puis prénom ; qui ne vient plus est absent de la liste', () => {
  const { attendus, autres } = regles.rangerPointage([
    l('1', 'ZOLA', 'Émile'),
    l('2', 'DURAND', 'Zoé', 'confirmé', '2026-12-19T06:42:00Z'),
    l('3', 'DURAND', 'Anna'),
    l('4', 'ABEL', 'Karim', 'envoyé'),
    l('5', 'MARTIN', 'Léa', 'annulé'),
    l('6', 'PETIT', 'Noé', 'indisponible'),
    l('7', 'ROUX', 'Inès', 'a_annuler'),
    l('8', 'BLANC', 'Tom', 'a_rebooker'),
    l('9', 'ÉLIE', 'Sam'),
  ]);
  assert.deepEqual(attendus.map((x) => x.id), ['3', '9', '1', '2']);
  assert.deepEqual(autres.map((x) => x.id), ['4']);
});

test('pointage : heure à l\'heure de Paris, recherche sans accents ni majuscules', () => {
  assert.equal(regles.heurePointage('2026-12-19T06:42:00Z'), '07h42');
  assert.equal(regles.heurePointage('2026-07-01T06:05:00Z'), '08h05');
  assert.equal(regles.heurePointage(null), '');
  assert.equal(regles.heurePointage('pas une date'), '');
  assert.equal(regles.correspondPointage({ prenom: 'Émile', nom: 'ZOLA' }, 'emile zo'), true);
  assert.equal(regles.correspondPointage({ prenom: 'Émile', nom: 'ZOLA' }, 'zola é'), true);
  assert.equal(regles.correspondPointage({ prenom: 'Émile', nom: 'ZOLA' }, 'durand'), false);
});

test('pointage : colonne à part, action vérifiée, relevé hors des actions serveur, à la fin de l\'onglet Documents', () => {
  assert.match(lire('supabase/migrations/20261229000001_bookings_arrive_le.sql'), /alter table public\.bookings add column if not exists arrive_le timestamptz;/);
  const a = lire('src/lib/bookings/pointage-actions.ts');
  // L'accès au projet du booking est vérifié avant d'écrire ; l'heure vient du serveur ; déjà pointé·e = première heure gardée.
  assert.match(a, /const accessError = await checkProjetAccess\(booking\.projet_id\);\s*if \(accessError\) return \{ error: accessError \};[\s\S]*\.update\(\{ arrive_le: arriveLe \}\)/);
  assert.match(a, /const arriveLe = arrive \? \(booking\.arrive_le \?\? new Date\(\)\.toISOString\(\)\) : null;/);
  // Le statut du booking n'est jamais touché par le pointage.
  assert.doesNotMatch(a, /statut/);
  assert.match(a, /export async function lirePointage[\s\S]*const accessError = await checkProjetAccess\(projetId\);/);
  // Relevé toutes les 20 s, onglet à l'écran seulement, par une simple demande (jamais une action serveur).
  const c = lire('src/components/bookings/pointage-journee.tsx');
  assert.match(c, /const RELEVE_MS = 20_000;/);
  assert.match(c, /if \(!document\.hidden\) void relever\(\);/);
  assert.match(c, /await releverPointage\(projetId, date\)/);
  assert.doesNotMatch(c, /lirePointage/);
  assert.match(lire('src/app/api/releve/route.ts'), /if \(quoi === "pointage"\) \{[\s\S]{0,200}await lirePointage\(/);
  // Jamais la couleur seule : l'arrivée est écrite, avec son heure ; le numéro à appeler pour qui manque.
  assert.match(c, /✓ Arrivé·e à \{heurePointage\(l\.arriveLe\)\}/);
  assert.match(c, /href=\{`tel:\$\{l\.telephone\.replace\(\/\\s\+\/g, ""\)\}`\}/);
  assert.match(c, /Il manque \$\{manquants\} personne/);
  // Pas de rechargement après l'action (elle revalide déjà).
  assert.doesNotMatch(c, /router\.refresh/);
  const onglets = lire('src/components/bookings/journee-tabs.tsx');
  // 30/12/2026, Loïc : « deplace le pointage dans document à la fin » — plus d'onglet à part, le bloc ferme l'onglet Documents.
  assert.doesNotMatch(onglets, /value: "pointage"/);
  assert.doesNotMatch(onglets, /tab === "pointage"/);
  const documents = onglets.slice(onglets.indexOf('{tab === "documents" && ('));
  assert.match(documents, /<PartageJourneeButton[\s\S]*<\/Card>[\s\S]*✅ Pointage \(le jour J\)<\/h2>\s*<PointageJournee rows=\{bookings\} projetId=\{projetId\} date=\{date\} \/>/);
  assert.match(onglets, /useState<Tab>\(ongletInitial === "pointage" \? "documents" : \(ongletInitial \?\? "bookings"\)\)/);
  assert.match(lire('src/app/bookings/documents/page.tsx'), /reponse_booking, arrive_le, notes/);
  // Guide à jour.
  assert.match(lire('src/app/aide/page.tsx'), /Pointage \(le jour J\)\.<\/strong> Dans une journée, onglet\{" "\}\s*<UI>📄 Documents<\/UI>, tout en bas/);
});
