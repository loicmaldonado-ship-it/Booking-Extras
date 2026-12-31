import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (x) => readFileSync(new URL(`../${x}`, import.meta.url), 'utf8');
const action = lire('src/lib/messages/essai-actions.ts');

test('l\'essai part à l\'adresse du compte connecté, jamais à une adresse reçue de l\'écran', () => {
  assert.match(action, /const email = profile\.email\?\.trim\(\);/);
  assert.match(action, /sendEmail\(email, `\[Essai\] /);
  assert.doesNotMatch(action, /params\.(email|to|cc)|cc:/);
});

test('l\'essai ne laisse aucune trace : ni message de profil, ni suivi, ni notification', () => {
  assert.doesNotMatch(action, /recordFigurantMessage|figurant_messages|envoi_destinataires|sendPush|\.insert\(|\.update\(|\.upsert\(/);
});

test('projet, rôle et pièces jointes vérifiés avant l\'envoi', () => {
  const envoi = action.indexOf('await sendEmail(');
  for (const garde of ['checkProjetAccess(params.projetId)', 'role.projet_id !== params.projetId', 'await piecesPourEnvoi(']) {
    assert.ok(action.indexOf(garde) > 0 && action.indexOf(garde) < envoi, garde);
  }
});

test('les liens personnels sont neutralisés dans l\'essai', () => {
  assert.match(lire('src/components/messages/messages-journee.tsx'), /corps: texteFinal\(corps, apercu, journeeLieu, avecAccuse, LIEN_PERSONNEL\)/);
  assert.match(lire('src/components/casting/actions-selection-role.tsx'), /\{ \.\.\.tokens\(premier\), lien: LIEN_PERSONNEL \}/);
});

test('présent dans les fenêtres d\'envoi groupé, et expliqué dans le guide', () => {
  assert.equal((lire('src/components/bookings/bookings-table.tsx').match(/<BoutonEssai/g) ?? []).length, 2);
  assert.match(lire('src/components/candidatures/message-candidatures.tsx'), /\{plusieurs && \(\s+<BoutonEssai/);
  assert.match(lire('src/app/aide/page.tsx'), /M&apos;envoyer un essai/);
});

// L'action elle-même, avec des modules factices : ce qui part, à qui, et ce qui l'arrête.
function monter({ email = 'moi@example.test', refus = null, boite = { credentials: { user: 'boite@example.test', pass: 'x' } }, enLiens = false, role = null } = {}) {
  const envois = [];
  const modules = {
    '@/lib/supabase/admin': {
      createAdminClient: () => ({
        from: () => ({ select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data: role }) }),
        storage: { from: () => ({ download: async () => ({ data: new Blob(['pdf']) }) }) },
      }),
    },
    '@/lib/auth/session': { checkProjetAccess: async () => refus, getCurrentProfile: async () => ({ id: 'moi', email }) },
    '@/lib/projets/email': { getOwnerEmailCredentials: async () => boite, getProjetEmailCredentials: async () => boite },
    '@/lib/email/send': { sendEmail: async (...a) => { envois.push(a); return {}; } },
    '@/lib/pieces/data': {
      piecesPourEnvoi: async (ids) => ({ pieces: ids.map((id) => ({ id })) }),
      chargerPourEmail: async (p) => (enLiens ? { enLiens: true } : { attachments: p.map((x) => ({ filename: x.id, content: Buffer.from('x') })) }),
    },
    '@/lib/pieces/types': { texteAvecLiens: (t) => `${t} + liens` },
    '@/lib/partage/data': { getSiteOrigin: async () => 'http://localhost' },
  };
  const code = ts.transpileModule(action, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  new Function('require', 'exports', code)((n) => modules[n], exports);
  return { envoyer: exports.envoyerEssai, envois };
}
const demande = { projetId: 'p1', sujet: 'Convocation', corps: 'Bonjour Essai', pieceIds: ['plan.pdf'] };

test('un seul mail, à soi, avec les pièces jointes et l\'objet repéré', async () => {
  const { envoyer, envois } = monter();
  assert.deepEqual(await envoyer(demande), { email: 'moi@example.test' });
  assert.equal(envois.length, 1);
  const [a, sujet, corps, , options] = envois[0];
  assert.deepEqual([a, sujet, corps], ['moi@example.test', '[Essai] Convocation', 'Bonjour Essai']);
  assert.deepEqual(options.attachments.map((x) => x.filename), ['plan.pdf']);
  assert.equal(options.cc, undefined);
});

test('le PDF du rôle est joint ; un rôle d\'un autre projet est refusé', async () => {
  const bon = monter({ role: { projet_id: 'p1', pdf_storage_path: 'r/x.pdf', pdf_filename: 'Texte.pdf' } });
  await bon.envoyer({ ...demande, pieceIds: [], roleId: 'r' });
  assert.deepEqual(bon.envois[0][4].attachments.map((x) => x.filename), ['Texte.pdf']);
  const autre = monter({ role: { projet_id: 'p2', pdf_storage_path: 'r/x.pdf', pdf_filename: null } });
  assert.match((await autre.envoyer({ ...demande, roleId: 'r' })).error, /introuvable/);
  assert.equal(autre.envois.length, 0);
});

test('rien ne part sans accès au projet, sans adresse, avec une boîte mal réglée ou un message vide', async () => {
  for (const [options, d] of [[{ refus: 'Accès refusé' }, demande], [{ email: null }, demande], [{ boite: { credentials: null, error: 'Boîte à régler' } }, demande], [{}, { ...demande, corps: '  ' }]]) {
    const { envoyer, envois } = monter(options);
    assert.ok((await envoyer(d)).error);
    assert.equal(envois.length, 0);
  }
});

test('fichiers trop lourds : des liens dans le texte, comme dans le vrai envoi', async () => {
  const { envoyer, envois } = monter({ enLiens: true });
  await envoyer(demande);
  assert.equal(envois[0][2], 'Bonjour Essai + liens');
});
