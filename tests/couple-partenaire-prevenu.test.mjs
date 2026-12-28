import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// 28/12/2026, décision de Loïc : un·e partenaire qui a déjà son compte ne recevait rien (le lien « Crée ton compte » ne
// part que sans compte) — il ou elle est maintenant prévenu·e par mail de son inscription en couple.
test('couple : le ou la partenaire qui a déjà un compte est prévenu·e par mail', () => {
  const lib = lire('src/lib/candidats/invitation.ts');
  const fn = lib.slice(lib.indexOf('export async function prevenirPartenaireInscrit'), lib.indexOf("// Postuler / s'inscrire"));
  assert.ok(fn.length > 0);
  // Mail du site (adresse de support), sans lien à ouvrir ; il dit qui a inscrit et à quelle annonce.
  assert.match(fn, /sendEmail\(figurant\.email, "Booking Extras — vous êtes inscrit·e en couple à une annonce", corps, boiteSysteme\(\)\)/);
  assert.match(fn, /vous a inscrit·e en couple à l'annonce de casting « \$\{inscription\.annonce\} »/);
  assert.match(fn, /répondez simplement à ce message/);
  assert.doesNotMatch(fn, /token|getSiteOrigin/);
  // Trace sur sa fiche.
  assert.match(fn, /from\("figurant_messages"\)\.insert\(/);

  const action = lire('src/lib/candidatures/actions.ts');
  // Seulement quand le lien « Crée ton compte » n'est pas parti parce que le compte existe ; un échec n'annule rien.
  assert.match(action, /if \(invitation === "compte_existant"\) \{\s*const info = await prevenirPartenaireInscrit\(partenaireId, annonce\.projet_id, \{/);
  assert.match(action, /\}\)\.catch\(\(\) => null\);\s*if \(info && typeof info === "object"\) console\.error/);
  // La personne qui postule le sait.
  assert.match(lire('src/components/candidatures/postuler-form.tsx'), /on le ou la prévient\s+par email de cette inscription/);
});

// La fonction exécutée pour de bon, avec une fausse base et un faux envoi : aucun vrai mail.
import ts from 'typescript';
import { randomUUID } from 'node:crypto';

function charger({ figurant, erreurEnvoi }) {
  const code = ts.transpileModule(lire('src/lib/candidats/invitation.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const envois = [];
  const traces = [];
  const q = {
    select: () => q, eq: () => q, is: () => q, gt: () => q, limit: () => q, delete: () => q,
    insert: async (ligne) => { traces.push(ligne); return { error: null }; },
    maybeSingle: async () => ({ data: figurant, error: null }),
  };
  const mocks = {
    'server-only': {}, crypto: { randomUUID }, 'node:crypto': { randomUUID },
    '@/lib/supabase/admin': { createAdminClient: () => ({ from: () => q }) },
    '@/lib/candidats/retour': { retourAutorise: () => null },
    '@/lib/partage/data': { getSiteOrigin: async () => 'https://exemple.test' },
    '@/lib/email/send': { sendEmail: async (to, sujet, corps) => { envois.push({ to, sujet, corps }); return erreurEnvoi ? { error: erreurEnvoi } : {}; } },
    '@/lib/noms': { formatPrenom: (x) => x },
    '@/lib/auth/session': { getCurrentProfile: async () => null },
    '@/lib/candidats/mot-de-passe': { aCreeSonCompte: async () => true },
    '@/lib/candidats/profil': { emailMasque: (x) => x },
  };
  const exports_ = {};
  new Function('require', 'exports', code)((n) => { assert.ok(n in mocks, n); return mocks[n]; }, exports_);
  return { lib: exports_, envois, traces };
}

test('mail au partenaire déjà inscrit : part à son adresse, dit qui et quelle annonce, laisse une trace', async () => {
  const { lib, envois, traces } = charger({ figurant: { prenom: 'Camille', email: 'camille@example.test' } });
  const res = await lib.prevenirPartenaireInscrit('f2', 'projet-1', { parQui: 'Alex MARTIN', annonce: 'Couple au restaurant' });
  assert.equal(res, 'envoye');
  assert.equal(envois.length, 1);
  assert.equal(envois[0].to, 'camille@example.test');
  assert.match(envois[0].corps, /^Bonjour Camille,/);
  assert.match(envois[0].corps, /Alex MARTIN vous a inscrit·e en couple à l'annonce de casting « Couple au restaurant »\./);
  assert.doesNotMatch(envois[0].corps, /https?:\/\//);
  assert.equal(traces.length, 1);
  assert.equal(traces[0].figurant_id, 'f2');
  assert.match(traces[0].corps, /inscrit·e en couple par Alex MARTIN/);
});

test('mail au partenaire déjà inscrit : sans email ou envoi refusé, rien ne casse et aucune trace', async () => {
  const sansEmail = charger({ figurant: { prenom: 'Camille', email: null } });
  assert.equal(await sansEmail.lib.prevenirPartenaireInscrit('f2', null, { parQui: 'Alex MARTIN', annonce: 'A' }), 'pas_email');
  assert.equal(sansEmail.envois.length, 0);
  const refuse = charger({ figurant: { prenom: 'Camille', email: 'camille@example.test' }, erreurEnvoi: 'boîte indisponible' });
  assert.deepEqual(await refuse.lib.prevenirPartenaireInscrit('f2', null, { parQui: 'Alex MARTIN', annonce: 'A' }), { erreur: 'boîte indisponible' });
  assert.equal(refuse.traces.length, 0);
});
