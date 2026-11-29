// Liens de connexion et de création de compte : envoyés depuis l'adresse de support du site (MAIL_SYSTEME_*),
// jamais depuis la boîte d'une cheffe ou d'un projet ; à défaut, boîte partagée par défaut. Aucun vrai mail.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import ts from 'typescript';

const load = (path) => ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const emailCode = load('../src/lib/candidats/email.ts');
const invitationCode = load('../src/lib/candidats/invitation.ts');

function db(figurant) {
  const q = {
    select: () => q, eq: () => q, is: () => q, gt: () => q, limit: () => q, insert: async () => ({ error: null }), delete: () => q,
    maybeSingle: async () => ({ data: figurant, error: null }),
    then: (res, rej) => Promise.resolve({ data: [], error: null }).then(res, rej),
  };
  return { from: () => q };
}

function charger(code, extra = {}) {
  const envois = [];
  const mocks = {
    'server-only': {},
    'node:crypto': { randomUUID },
    crypto: { randomUUID },
    '@/lib/supabase/admin': { createAdminClient: () => db({ id: 'f1', prenom: 'Sabine', email: 'sabine@example.test' }) },
    '@/lib/candidats/retour': { retourAutorise: () => null },
    '@/lib/partage/data': { getSiteOrigin: async () => 'https://exemple.test' },
    '@/lib/email/send': { sendEmail: async (to, sujet, corps, credentials) => { envois.push({ to, credentials }); return {}; } },
    // La boîte d'une cheffe ne doit jamais être consultée pour ces mails.
    '@/lib/projets/email': { getProjetEmailCredentials: async () => { throw new Error('boîte de cheffe consultée'); } },
    '@/lib/projets/email-templates': { getEmailTemplate: async () => null, applyEmailTemplate: () => '' },
    '@/lib/noms': { formatPrenom: (x) => x },
    '@/lib/auth/session': { getCurrentProfile: async () => null },
    '@/lib/candidats/mot-de-passe': { aCreeSonCompte: async () => false },
    '@/lib/candidats/profil': { emailMasque: (x) => x },
    ...extra,
  };
  const exports_ = {};
  new Function('require', 'exports', code)((n) => { assert.ok(n in mocks, n); return mocks[n]; }, exports_);
  return { lib: exports_, envois };
}

function avecEnv(valeurs, fn) {
  const avant = { u: process.env.MAIL_SYSTEME_USER, p: process.env.MAIL_SYSTEME_PASSWORD, h: process.env.MAIL_SYSTEME_HOST, o: process.env.MAIL_SYSTEME_PORT };
  for (const [k, v] of Object.entries(valeurs)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  return Promise.resolve(fn()).finally(() => {
    if (avant.u === undefined) delete process.env.MAIL_SYSTEME_USER; else process.env.MAIL_SYSTEME_USER = avant.u;
    if (avant.p === undefined) delete process.env.MAIL_SYSTEME_PASSWORD; else process.env.MAIL_SYSTEME_PASSWORD = avant.p;
    if (avant.h === undefined) delete process.env.MAIL_SYSTEME_HOST; else process.env.MAIL_SYSTEME_HOST = avant.h;
    if (avant.o === undefined) delete process.env.MAIL_SYSTEME_PORT; else process.env.MAIL_SYSTEME_PORT = avant.o;
  });
}

test('lien de connexion : envoyé depuis l\'adresse de support, mot de passe d\'application sans espaces', async () => {
  const { lib, envois } = charger(emailCode);
  await avecEnv({ MAIL_SYSTEME_USER: 'support@example.test', MAIL_SYSTEME_PASSWORD: 'abcd efgh ijkl mnop' }, async () => {
    const res = await lib.sendMagicLinkEmail({ id: 'f1', prenom: 'Sabine', email: 'sabine@example.test' }, 'projet-hg');
    assert.equal(res.success, true);
  });
  assert.equal(envois.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(envois[0].credentials)), { user: 'support@example.test', pass: 'abcdefghijklmnop' });
});

test('lien de connexion : sans variables de support, boîte partagée par défaut (credentials null)', async () => {
  const { lib, envois } = charger(emailCode);
  await avecEnv({ MAIL_SYSTEME_USER: undefined, MAIL_SYSTEME_PASSWORD: undefined }, async () => {
    const res = await lib.sendMagicLinkEmail({ id: 'f1', prenom: 'Sabine', email: 'sabine@example.test' }, null);
    assert.equal(res.success, true);
  });
  assert.equal(envois[0].credentials, null);
});

test('lien « Crée ton compte » : depuis l\'adresse de support, même pour un projet qui a sa propre boîte', async () => {
  const { lib, envois } = charger(invitationCode);
  await avecEnv({ MAIL_SYSTEME_USER: 'support@example.test', MAIL_SYSTEME_PASSWORD: 'secret-support' }, async () => {
    const res = await lib.envoyerInvitationCompte('f1', 'projet-hg');
    assert.equal(res, 'envoyee');
  });
  assert.equal(envois.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(envois[0].credentials)), { user: 'support@example.test', pass: 'secret-support' });
});

test('une seule des deux variables : on retombe sur la boîte partagée plutôt que d\'envoyer à moitié configuré', async () => {
  const { lib, envois } = charger(invitationCode);
  await avecEnv({ MAIL_SYSTEME_USER: 'support@example.test', MAIL_SYSTEME_PASSWORD: undefined }, async () => {
    await lib.envoyerInvitationCompte('f1', null);
  });
  assert.equal(envois[0].credentials, null);
});

test('boîte de nom de domaine (ex. Gandi) : hôte et port transmis à l\'envoi', async () => {
  const { lib, envois } = charger(emailCode);
  await avecEnv({ MAIL_SYSTEME_USER: 'support@bookingextras.fr', MAIL_SYSTEME_PASSWORD: 'secret', MAIL_SYSTEME_HOST: 'mail.gandi.net', MAIL_SYSTEME_PORT: '465' }, async () => {
    await lib.sendMagicLinkEmail({ id: 'f1', prenom: 'Sabine', email: 'sabine@example.test' }, null);
  });
  assert.deepEqual(JSON.parse(JSON.stringify(envois[0].credentials)), { user: 'support@bookingextras.fr', pass: 'secret', host: 'mail.gandi.net', port: 465 });
});

test('mail « espace prêt » (accès activé) : depuis l\'adresse de support, jamais la boîte du projet', async () => {
  const { lib, envois } = charger(emailCode);
  await avecEnv({ MAIL_SYSTEME_USER: 'support@example.test', MAIL_SYSTEME_PASSWORD: 'secret' }, async () => {
    const res = await lib.sendAccesCompteActiveEmail({ id: 'f1', prenom: 'Sabine', email: 'sabine@example.test' }, 'projet-hg');
    assert.equal(res.success, true);
  });
  assert.equal(envois.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(envois[0].credentials)), { user: 'support@example.test', pass: 'secret' });
});
