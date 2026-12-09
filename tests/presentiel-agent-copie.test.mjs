// Convocation au casting présentiel : agent en copie des mails (ou destinataire seul sans contact direct),
// (08/12/2026, demande de Loïc).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const code = ts.transpileModule(
  readFileSync(new URL('../src/lib/casting-presentiel/destinataires-agent.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
const lib = {};
new Function('require', 'exports', code)(() => ({}), lib);

const base = { prenom: 'Marie', nom: 'Durand', telephone: null, email: null };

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

test('la fenêtre de convocation utilise ces règles et passe l\'agent au mail', () => {
  const src = readFileSync(
    new URL('../src/components/casting-presentiel/presentiel-journee-table.tsx', import.meta.url),
    'utf8',
  );
  assert.match(src, /agentEmail: r\.figurants\?\.agent_email/);
  assert.doesNotMatch(src, /EnvoyerTextos/);
  const page = readFileSync(new URL('../src/components/casting-presentiel/journee-contenu.tsx', import.meta.url), 'utf8');
  assert.match(page, /agent_email, agent_telephone/);
});
