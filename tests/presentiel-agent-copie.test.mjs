// Convocation au casting présentiel : agent en copie des mails (ou destinataire seul sans contact direct),
// et un texto pour l'agent en plus de celui de la personne (08/12/2026, demande de Loïc).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const code = ts.transpileModule(
  readFileSync(new URL('../src/lib/casting-presentiel/destinataires-agent.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
const lib = {};
const noms = { nomComplet: (p) => `${p.prenom} ${p.nom.toUpperCase()}` };
new Function('require', 'exports', code)((m) => (m === '@/lib/noms' ? noms : {}), lib);

const base = { prenom: 'Marie', nom: 'Durand', telephone: null, email: null };
const ids = { figurantId: 'f1', projetId: 'p1' };

test('mail : joignable par son email ou celui de son agent', () => {
  assert.equal(lib.joignableParMail({ ...base, email: 'm@x.fr' }), true);
  assert.equal(lib.joignableParMail({ ...base, agent_email: 'agent@x.fr' }), true);
  assert.equal(lib.joignableParMail(base), false);
  assert.equal(lib.joignableParMail(null), false);
});

test('mail : la mention dit qui reçoit', () => {
  assert.equal(lib.mentionMail(base), "Pas d'email");
  assert.equal(lib.mentionMail({ ...base, email: 'm@x.fr' }), null);
  assert.equal(lib.mentionMail({ ...base, email: 'm@x.fr', agent_email: 'a@x.fr' }), '— agent en copie');
  assert.equal(lib.mentionMail({ ...base, agent_email: 'a@x.fr' }), "— envoyé à l'agent (pas de contact direct)");
});

test('textos : la personne puis son agent, sans doublon de numéro', () => {
  const deux = lib.destinatairesTexto(
    { ...base, telephone: '0612345678', agent_telephone: '06 98 76 54 32', agent_nom: 'Samir' },
    'Bonjour',
    ids,
  );
  assert.deepEqual(deux.map((d) => [d.nom, d.telephone]), [
    ['Marie DURAND', '0612345678'],
    ['Agent de Marie DURAND (Samir)', '06 98 76 54 32'],
  ]);
  assert.equal(deux[1].figurantId, 'f1');
  const meme = lib.destinatairesTexto({ ...base, telephone: '06 12 34 56 78', agent_telephone: '0612345678' }, 'B', ids);
  assert.equal(meme.length, 1);
});

test('textos : agent seul, ou personne sans numéro (signalée par la fenêtre)', () => {
  const agent = lib.destinatairesTexto({ ...base, agent_telephone: '0698765432' }, 'B', ids);
  assert.deepEqual(agent.map((d) => d.nom), ['Agent de Marie DURAND']);
  const rien = lib.destinatairesTexto(base, 'B', ids);
  assert.deepEqual(rien.map((d) => [d.nom, d.telephone]), [['Marie DURAND', null]]);
});

test('la fenêtre de convocation utilise ces règles et passe l\'agent au mail', () => {
  const src = readFileSync(
    new URL('../src/components/casting-presentiel/presentiel-journee-table.tsx', import.meta.url),
    'utf8',
  );
  assert.match(src, /agentEmail: r\.figurants\?\.agent_email/);
  assert.match(src, /<EnvoyerTextos/);
  assert.match(src, /destinatairesTexto\(/);
  const page = readFileSync(new URL('../src/app/casting/presentiel/journee/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /agent_email, agent_telephone/);
});
