// Réponses par texto relevées seulement sur demande (30/12/2026, Loïc). Les mails restent relevés tout seuls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const compiler = (p) => ts.transpileModule(lire(p), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const charger = (p, mocks = {}) => {
  const ex = {};
  new Function('require', 'exports', compiler(p))((n) => { assert.ok(n in mocks, n); return mocks[n]; }, ex);
  return ex;
};
const regles = charger('src/lib/textos/demande-regles.ts');

// Un faux site : une ligne « relais », les deux adresses appelées par le Mac.
function site(ligne = {}) {
  const etat = { reponses_demandees_le: null, reponses_servies_le: null, reponses_nouvelles: 0, reponses_erreur: null, ...ligne };
  const db = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ...etat } }) }) }),
      update: (v) => {
        const filtres = {};
        const q = {
          eq: (c, x) => { filtres[c] = x; return q; },
          then: (ok) => {
            const { profile_id, ...reste } = filtres;
            assert.equal(profile_id, 'p1');
            if (Object.entries(reste).every(([c, x]) => etat[c] === x)) Object.assign(etat, v);
            return Promise.resolve({ error: null }).then(ok);
          },
        };
        return q;
      },
    }),
  };
  const communs = {
    'next/server': { NextResponse: { json: (corps, init) => ({ corps, status: init?.status ?? 200 }) } },
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/textos/relais': { profilDuRelais: async () => 'p1' },
    '@/lib/textos/demande-regles': regles,
    '@/lib/textos/reponses': {
      numerosSuivis: async () => new Map([['+33600000001', {}]]),
      enregistrerReponsesTextos: async (_, r) => r.length,
    },
  };
  const numeros = charger('src/app/api/relais-textos/numeros/route.ts', communs);
  const reponses = charger('src/app/api/relais-textos/reponses/route.ts', communs);
  return {
    etat,
    cliquer: () => Object.assign(etat, { reponses_demandees_le: new Date().toISOString(), reponses_nouvelles: 0 }),
    numeros: async () => (await numeros.POST({})).corps.numeros,
    envoyer: (corps) => reponses.POST({ json: async () => corps }),
  };
}
const texto = (i) => ({ guid: `g${i}`, tel: '+33600000001', texte: 'ok', date: new Date().toISOString() });

test('sans clic, le relais ne reçoit aucun numéro : il ne lit rien', async () => {
  const s = site();
  assert.deepEqual(await s.numeros(), []);
  await s.envoyer({ reponses: [] });
  assert.equal(s.etat.reponses_servies_le, null);
});

test('après un clic : une lecture, les réponses comptées, puis plus rien', async () => {
  const s = site();
  s.cliquer();
  assert.deepEqual(await s.numeros(), ['+33600000001']);
  await s.envoyer({ reponses: [texto(1), texto(2)] });
  assert.equal(s.etat.reponses_demandees_le, null);
  assert.equal(s.etat.reponses_nouvelles, 2);
  assert.deepEqual(await s.numeros(), []);
});

test('clic pendant un passage à vide : la demande reste, le passage suivant la sert', async () => {
  const s = site();
  assert.deepEqual(await s.numeros(), []);
  s.cliquer();
  await s.envoyer({ reponses: [] });
  assert.ok(s.etat.reponses_demandees_le);
  assert.deepEqual(await s.numeros(), ['+33600000001']);
});

test('beaucoup de réponses : la demande continue jusqu’au dernier lot, le total s’additionne', async () => {
  const s = site();
  s.cliquer();
  await s.numeros();
  await s.envoyer({ reponses: Array.from({ length: 200 }, (_, i) => texto(i)) });
  assert.ok(s.etat.reponses_demandees_le);
  await s.numeros();
  await s.envoyer({ reponses: [texto(201)] });
  assert.equal(s.etat.reponses_demandees_le, null);
  assert.equal(s.etat.reponses_nouvelles, 201);
});

test('accès à Messages refusé : la demande s’arrête et l’erreur est gardée', async () => {
  const s = site();
  s.cliquer();
  await s.envoyer({ erreur: 'acces' });
  assert.equal(s.etat.reponses_demandees_le, null);
  assert.equal(s.etat.reponses_erreur, 'acces');
});

test('une demande oubliée (Mac éteint) ne se réveille pas le lendemain', () => {
  const maintenant = Date.parse('2026-12-30T12:00:00Z');
  assert.equal(regles.demandeActive({ demandeesLe: '2026-12-30T11:30:00Z', serviesLe: null }, maintenant), true);
  assert.equal(regles.demandeActive({ demandeesLe: '2026-12-29T18:00:00Z', serviesLe: null }, maintenant), false);
});

test('les phrases', () => {
  assert.equal(regles.phraseReleve(0), 'Aucune nouvelle réponse par texto.');
  assert.equal(regles.phraseReleve(1), '1 nouvelle réponse par texto.');
  assert.equal(regles.phraseReleve(3), '3 nouvelles réponses par texto.');
});

test('le bouton est dans la journée et dans l’onglet Messages ; les mails restent automatiques', () => {
  assert.match(lire('src/components/bookings/bookings-table.tsx'), /<ReleveTextos onFini=\{relireReponses\} \/>/);
  const messages = lire('src/components/messages/messages-journee.tsx');
  assert.match(messages, /<ReleveTextos /);
  assert.match(messages, /setInterval\(\(\) => relever\(false\), 2 \* 60 \* 1000\)/);
  // Le relais installé sur les Mac n'a pas changé : une liste vide ne fait pas avancer son repère.
  assert.match(lire('public/relais-textos/relais.sh'), /if \[ -z "\$liste" \]; then\n\s+echo '\{"reponses":\[\]\}'[^\n]+\n\s+envoyer_reponses [^\n]+\n\s+return 0/);
});
