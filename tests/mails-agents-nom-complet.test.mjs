// 14/12/2026 — Jodie, relayée par Loïc : « dans les mails faudrait que ça mette les noms et prénoms, les agents sont
// perdus quand ils ont deux talents avec le même prénom, au moins l'initiale ».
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
new Function('require', 'exports', transpiler(lire('../src/lib/casting/nom-dans-mail.ts')))((m) => (m === '@/lib/noms' ? noms : {}), lib);

const lea = { prenom: 'léa', nom: 'Martin', email: 'lea@x.fr' };
const avecAgent = { ...lea, agent_email: 'agent@agence.fr' };

test('agent destinataire ou en copie : {prenom} donne « Prénom NOM »', () => {
  assert.equal(lib.prenomPourMail(avecAgent), 'Léa MARTIN');
  assert.equal(lib.prenomPourMail({ ...avecAgent, email: null }), 'Léa MARTIN');
  // Deux talents au même prénom chez le même agent : plus de confusion possible.
  assert.notEqual(lib.prenomPourMail(avecAgent), lib.prenomPourMail({ ...avecAgent, nom: 'Durand' }));
  // Fiche sans nom : le prénom, jamais une chaîne vide.
  assert.equal(lib.prenomPourMail({ prenom: 'léa', nom: null, agent_email: 'a@x.fr' }), 'Léa');
});

test('sans agent : rien ne change, la personne lit son prénom', () => {
  assert.equal(lib.prenomPourMail(lea), 'Léa');
  assert.equal(lib.prenomPourMail({ ...lea, agent_email: '  ' }), 'Léa');
  assert.equal(lib.prenomPourMail(null), '');
  assert.equal(lib.sujetPourMail('Casting « Serveur »', lea), 'Casting « Serveur »');
  assert.equal(lib.agentRecoitLeMail(lea), false);
});

test('sujet : le nom complet à la fin, une seule fois', () => {
  assert.equal(lib.sujetPourMail('Casting « Serveur »', avecAgent), 'Casting « Serveur » — Léa MARTIN');
  assert.equal(lib.sujetPourMail('  ', avecAgent), 'Léa MARTIN');
  // Un sujet qui nomme déjà la personne (par {prenom}) n'est pas doublé.
  assert.equal(lib.sujetPourMail('Convocation de Léa MARTIN', avecAgent), 'Convocation de Léa MARTIN');
  assert.equal(lib.sujetPourMail('Pour léa martin', avecAgent), 'Pour léa martin');
});

test('les deux fenêtres d’envoi du Casting passent par ces règles ; le texto garde le prénom', () => {
  const role = (lire('../src/components/casting/casting-role-section.tsx') + lire('../src/components/casting/actions-selection-role.tsx'));
  const presentiel = lire('../src/components/casting-presentiel/presentiel-journee-table.tsx');
  assert.match(role, /prenom: canal === "mail" \? prenomPourMail\(entry\.figurants\) : formatPrenom\(entry\.figurants\?\.prenom\)/);
  assert.equal(role.match(/sujetPourMail\(substituteTokens\(bulkSubject, tk\), entry\.figurants\)/g)?.length, 2);
  assert.match(role, /texte: substituteTokens\(bulkMessage, tokens\(e, "texto"\)\)/);
  assert.match(presentiel, /prenom: prenomPourMail\(r\.figurants\)/);
  assert.match(presentiel, /sujetPourMail\(substituteTokens\(subject, tk\), r\.figurants\)/);
  // La fenêtre le dit, pour que personne ne soit surpris par un sujet complété.
  for (const fichier of [role, presentiel]) assert.match(fichier, /\{AIDE_NOM_AGENT\}/);
  assert.match(lire('../src/app/aide/page.tsx'), /« Prénom NOM »<\/strong> à la place/);
});
