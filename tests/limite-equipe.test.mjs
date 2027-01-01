import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { aideMotDePasseEquipe, messageErreurMotDePasse, motDePasseEquipeAssezLong } from '../src/lib/auth/mot-de-passe-regles.ts';
import { authAttemptKeys, publicSignupKeys, staffAttemptKeys } from '../src/lib/candidats/auth-attempt-keys.ts';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const compiler = (chemin, mocks, env = {}) => {
  const code = ts.transpileModule(lire(chemin), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  new Function('require', 'exports', 'process', code)((nom) => mocks[nom] ?? {}, exports, { env });
  return exports;
};
const formulaire = (valeurs) => { const f = new FormData(); for (const [k, v] of Object.entries(valeurs)) f.set(k, v); return f; };

function limite(rpc, env = { AUTH_RATE_LIMIT_SECRET: 'faux' }) {
  const appels = [];
  const m = compiler('../src/lib/auth/limite-equipe.ts', {
    'next/headers': { headers: async () => new Headers() },
    '@/lib/supabase/admin': { createAdminClient: () => ({ rpc: async (...a) => { appels.push(a); return rpc(); } }) },
    '@/lib/candidats/auth-attempt-keys': { staffAttemptKeys: () => ({ p_account_hash: 'a' }), trustedAuthIp: () => 'x' },
  }, env);
  return { ...m, appels };
}

test('limite : seule une réponse claire de la base laisse passer', async () => {
  assert.equal(await limite(() => ({ data: true, error: null })).consommerLimiteEquipe('connexion', 'a@b.test'), 'ok');
  assert.equal(await limite(() => ({ data: false, error: null })).consommerLimiteEquipe('connexion', 'a@b.test'), 'limite');
  assert.equal(await limite(() => ({ data: null, error: { message: 'x' } })).consommerLimiteEquipe('connexion', 'a@b.test'), 'indisponible');
  assert.equal(await limite(() => { throw new Error('réseau'); }).consommerLimiteEquipe('connexion', 'a@b.test'), 'indisponible');
  const sansSecret = limite(() => ({ data: true }), {});
  assert.equal(await sansSecret.consommerLimiteEquipe('connexion', 'a@b.test'), 'indisponible');
  assert.equal(sansSecret.appels.length, 0);
  assert.equal(await limite(() => ({ data: true })).consommerLimiteEquipe('connexion', 'x'.repeat(255)), 'indisponible');
});

test('rendre un essai ne peut jamais empêcher d’entrer', async () => {
  await limite(() => { throw new Error('réseau'); }).rendreLimiteEquipe('a@b.test');
});

test('compteurs séparés : connexion, oubli et comptes candidats ; casse de l’adresse ignorée', () => {
  const connexion = staffAttemptKeys('connexion', 'A@b.test ', '1.2.3.4', 's');
  assert.deepEqual(connexion, staffAttemptKeys('connexion', 'a@b.test', '1.2.3.4', 's'));
  const toutes = [connexion, staffAttemptKeys('oubli', 'a@b.test', '1.2.3.4', 's'), authAttemptKeys('a@b.test', '1.2.3.4', 's'), publicSignupKeys('a@b.test', '1.2.3.4', 's')].flatMap((c) => Object.values(c));
  assert.equal(new Set(toutes).size, toutes.length);
  assert.ok(toutes.every((h) => /^[0-9a-f]{64}$/.test(h)));
});

function actions(etat, signIn = async () => ({ error: null })) {
  const trace = [];
  const m = compiler('../src/lib/auth/actions.ts', {
    'next/headers': { cookies: async () => ({ set: () => trace.push('cookie') }) },
    'next/navigation': { redirect: () => trace.push('redirection') },
    '@/lib/supabase/server': { createServerSupabaseClient: async () => ({ auth: {
      signInWithPassword: async (...a) => { trace.push('mot de passe'); return signIn(...a); },
      resetPasswordForEmail: async () => trace.push('mail'),
    } }) },
    '@/lib/auth/session-timeout': {},
    '@/lib/auth/safe-next': { safeNextPath: (n) => n },
    '@/lib/auth/limite-equipe': {
      consommerLimiteEquipe: async (usage) => { trace.push('limite ' + usage); return etat; },
      rendreLimiteEquipe: async () => trace.push('rendu'),
      MESSAGE_LIMITE_CONNEXION: 'limite', MESSAGE_LIMITE_OUBLI: 'limite oubli', MESSAGE_CONNEXION_INDISPONIBLE: 'indisponible',
    },
  });
  return { ...m, trace };
}
const identifiants = () => formulaire({ email: 'a@b.test', password: 'x' });

test('connexion : compteur avant le mot de passe, rendu seulement si c’est réussi', async () => {
  const ok = actions('ok');
  await ok.signIn(undefined, identifiants());
  assert.deepEqual(ok.trace, ['limite connexion', 'mot de passe', 'rendu', 'cookie', 'redirection']);
  const faux = actions('ok', async () => ({ error: new Error('non') }));
  assert.match((await faux.signIn(undefined, identifiants())).error, /incorrect/);
  assert.deepEqual(faux.trace, ['limite connexion', 'mot de passe']);
});

test('connexion et oubli bloqués : ni essai de mot de passe, ni mail', async () => {
  for (const [etat, message, oubli] of [['limite', 'limite', 'limite oubli'], ['indisponible', 'indisponible', 'indisponible']]) {
    const a = actions(etat);
    assert.equal((await a.signIn(undefined, identifiants())).error, message);
    assert.equal((await a.requestPasswordReset(undefined, identifiants())).error, oubli);
    assert.deepEqual(a.trace, ['limite connexion', 'limite oubli']);
  }
  const ok = actions('ok');
  assert.deepEqual(await ok.requestPasswordReset(undefined, identifiants()), { success: true });
  assert.deepEqual(ok.trace, ['limite oubli', 'mail']);
});

test('mot de passe de l’équipe : 12 caractères, aide et refus en français', () => {
  assert.equal(motDePasseEquipeAssezLong('x'.repeat(11)), false);
  assert.equal(motDePasseEquipeAssezLong('x'.repeat(12)), true);
  assert.match(aideMotDePasseEquipe(''), /12 caractères minimum/);
  assert.equal(aideMotDePasseEquipe('x'.repeat(10)), 'Encore 2 caractères.');
  assert.equal(aideMotDePasseEquipe('x'.repeat(11)), 'Encore 1 caractère.');
  assert.match(aideMotDePasseEquipe('x'.repeat(12)), /Assez long/);
  assert.match(messageErreurMotDePasse({ code: 'weak_password', reasons: ['pwned'] }), /déjà fuité/);
  assert.match(messageErreurMotDePasse({ code: 'weak_password', reasons: ['length'] }), /trop simple/);
  assert.match(messageErreurMotDePasse({ code: 'same_password' }), /déjà ton mot de passe/);
  assert.match(messageErreurMotDePasse({}), /pas pu être enregistré/);
});

test('les trois formulaires de l’équipe appliquent la règle', () => {
  for (const f of ['accept-invite-form', 'my-profile-form', 'reset-password-form']) {
    const code = lire(`../src/components/auth/${f}.tsx`);
    assert.match(code, /minLength=\{MOT_DE_PASSE_EQUIPE_MIN\}/);
    assert.match(code, /!motDePasseEquipeAssezLong\(password\)/);
    assert.doesNotMatch(code, /setError\(error\.message\)/);
  }
});
