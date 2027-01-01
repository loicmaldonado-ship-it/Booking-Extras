import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const compiler = (chemin, mocks) => {
  const code = ts.transpileModule(lire(chemin), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  new Function('require', 'exports', code)((nom) => mocks[nom], exports);
  return exports;
};

function requete({ origine = 'http://localhost', contentType = 'application/json', corps }) {
  return {
    headers: { get: (n) => ({ origin: origine, 'content-type': contentType }[n.toLowerCase()] ?? null) },
    nextUrl: { origin: 'http://localhost' },
    json: async () => { if (corps === undefined) throw new Error('vide'); return corps; },
  };
}

function route(signIn, limite = 'ok') {
  const cookiesPosés = [];
  const rendus = [];
  const mocks = {
    'next/server': { NextResponse: { json: (donnees, init = {}) => ({ donnees, status: init.status ?? 200, headers: init.headers }) } },
    'next/headers': { cookies: async () => ({ set: (...a) => cookiesPosés.push(a) }) },
    '@/lib/supabase/server': { createServerSupabaseClient: async () => ({ auth: { signInWithPassword: signIn } }) },
    '@/lib/auth/limite-equipe': {
      consommerLimiteEquipe: async () => limite, rendreLimiteEquipe: async (e) => rendus.push(e),
      MESSAGE_LIMITE_CONNEXION: 'limite', MESSAGE_CONNEXION_INDISPONIBLE: 'indisponible',
    },
    '@/lib/auth/session-timeout': { SESSION_STARTED_AT_COOKIE: 'session_started_at', SESSION_MAX_AGE_SECONDS: 3600 },
  };
  return { POST: compiler('../src/app/auth/reconnecter/route.ts', mocks).POST, cookiesPosés, rendus };
}

test('reconnexion : mot de passe correct → session rouverte et début de session remis à zéro', async () => {
  const { POST, cookiesPosés } = route(async () => ({ error: null }));
  const reponse = await POST(requete({ corps: { email: ' a@b.fr ', password: 'x' } }));
  assert.equal(reponse.status, 200);
  assert.equal(reponse.donnees.ok, true);
  assert.equal(typeof reponse.donnees.debut, 'number');
  assert.equal(cookiesPosés[0][0], 'session_started_at');
  assert.equal(cookiesPosés[0][2].httpOnly, true);
  assert.equal(cookiesPosés[0][2].maxAge, 3600);
});

test('reconnexion : mauvais mot de passe → 401, aucun cookie de session posé', async () => {
  const { POST, cookiesPosés } = route(async () => ({ error: new Error('invalid') }));
  const reponse = await POST(requete({ corps: { email: 'a@b.fr', password: 'faux' } }));
  assert.equal(reponse.status, 401);
  assert.equal(cookiesPosés.length, 0);
});

test('reconnexion : trop d’essais ou base muette → mot de passe jamais vérifié', async () => {
  for (const [etat, statut] of [['limite', 429], ['indisponible', 503]]) {
    let essais = 0;
    const { POST, cookiesPosés, rendus } = route(async () => { essais++; return { error: null }; }, etat);
    assert.equal((await POST(requete({ corps: { email: 'a@b.fr', password: 'x' } }))).status, statut);
    assert.deepEqual([essais, cookiesPosés.length, rendus.length], [0, 0, 0]);
  }
});

test('reconnexion : l’essai n’est rendu que si le mot de passe est bon', async () => {
  const bon = route(async () => ({ error: null }));
  await bon.POST(requete({ corps: { email: 'a@b.fr', password: 'x' } }));
  assert.equal(bon.rendus.length, 1);
  const faux = route(async () => ({ error: new Error('non') }));
  await faux.POST(requete({ corps: { email: 'a@b.fr', password: 'x' } }));
  assert.equal(faux.rendus.length, 0);
});

test('reconnexion : autre origine, corps non JSON ou champs manquants refusés', async () => {
  const { POST } = route(async () => ({ error: null }));
  assert.equal((await POST(requete({ origine: 'https://autre.example', corps: { email: 'a@b.fr', password: 'x' } }))).status, 403);
  assert.equal((await POST(requete({ contentType: 'text/plain', corps: { email: 'a@b.fr', password: 'x' } }))).status, 415);
  assert.equal((await POST(requete({ corps: { email: 'a@b.fr' } }))).status, 400);
  assert.equal((await POST(requete({}))).status, 400);
});

test('la route de reconnexion est accessible sans session (sinon impossible de se reconnecter)', () => {
  assert.match(lire('../src/middleware.ts'), /"\/auth\/reconnecter"/);
});
