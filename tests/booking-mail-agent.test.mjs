// Mails de la journée de booking : à l'agent quand la personne n'a pas d'email (08/12/2026, demande de Loïc).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../src/lib/bookings/destinataire-mail.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const lib = {};
new Function('require', 'exports', code)(() => ({}), lib);

test("l'email de la personne d'abord, l'agent seulement sans contact direct", () => {
  assert.deepEqual(lib.destinataireMailBooking({ email: 'm@x.fr', agent_email: 'a@x.fr' }), { email: 'm@x.fr', versAgent: false });
  assert.deepEqual(lib.destinataireMailBooking({ email: null, agent_email: ' a@x.fr ' }), { email: 'a@x.fr', versAgent: true });
  assert.deepEqual(lib.destinataireMailBooking({ email: '  ', agent_email: 'a@x.fr' }), { email: 'a@x.fr', versAgent: true });
  assert.equal(lib.destinataireMailBooking({ email: null, agent_email: null }), null);
  assert.equal(lib.destinataireMailBooking(null), null);
});

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

test('journée de booking : convocation et message libre passent par le destinataire (agent possible)', () => {
  const src = lire('../src/components/bookings/bookings-table.tsx');
  assert.match(src, /email: destinataireMailBooking\(r\.figurants\)!\.email, corps: body, subject/);
  assert.match(src, /recordBookingMessage\(r\.figurant_id!, body, destinataireMailBooking\(r\.figurants\)!\.email/);
  assert.match(src, /→ à son agent/);
  // Le lien d'espace perso reste réservé à l'email de la personne.
  assert.match(src, /const selectedWithEmail = selectedRows\.filter\(\(r\) => r\.figurants\?\.email && r\.figurant_id\)/);
  const page = lire('../src/app/bookings/documents/page.tsx');
  assert.match(page, /agent_nom, agent_email, agent_telephone\), projets\(/);
});

test('onglet Messages : envoi et relance par mail vers le même destinataire', () => {
  const src = lire('../src/components/messages/messages-journee.tsx');
  assert.equal((src.match(/email: destinataireMailBooking\(r!?\.figurants\)\?\.email \?\? null/g) ?? []).length, 2);
});
