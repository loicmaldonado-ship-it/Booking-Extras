// Mail aux agents : les PDF des rôles ouverts partent en pièces jointes quand l'option est cochée, jamais sinon,
// et rien n'est envoyé si les PDF sont introuvables ou trop lourds. Aucun vrai mail : sendEmail est simulé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const transpile = (path) => ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const code = transpile('../src/lib/casting/agents-actions.ts');
const mailCode = transpile('../src/lib/casting/agents-mail.ts');

function harness({ pdf = { attachments: [] }, pdfsOuverts = [], agents = {} } = {}) {
  const envois = [], appelsPdf = [];
  const lignes = {
    projets: { nom: 'Film', confidentiel: false, nom_code: null },
    casting_agents: { id: 'lien1', nom: 'Maëlle', email: 'maelle@example.test', token: 'tok', actif: true, ...agents },
  };
  const db = {
    from(table) {
      const q = {
        select: () => q, eq: () => q, update: () => q, insert: () => q,
        maybeSingle: async () => ({ data: lignes[table] ?? null, error: null }),
        single: async () => ({ data: lignes[table] ?? null, error: null }),
        then: (res, rej) => Promise.resolve({ data: null, error: null }).then(res, rej),
      };
      return q;
    },
  };
  const mailExports = {};
  const mailReq = () => ({});
  new Function('require', 'exports', mailCode)(mailReq, mailExports);
  const mocks = {
    'next/cache': { revalidatePath() {} },
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/auth/session': { checkProjetAccess: async () => null, getCurrentProfile: async () => ({ id: 'p' }) },
    '@/lib/figurants/comedien-privacy': { comedienPoolIdFor: async () => null },
    '@/lib/figurants/photos': { insertFigurantPhoto: async () => ({}) },
    '@/lib/email/send': { sendEmail: async (to, sujet, corps, cred, options) => { envois.push({ to, sujet, options }); return {}; } },
    '@/lib/projets/email': { getProjetEmailCredentials: async () => ({ credentials: { user: 'u', pass: 'p' } }) },
    '@/lib/projets/signature': { getProjetSignatureOrOwnerName: async () => 'Signature' },
    '@/lib/partage/data': { getSiteOrigin: async () => 'https://exemple.test' },
    '@/lib/projets/types': { projetNomPublic: (p) => p.nom },
    './agents-mail': mailExports,
    './agents-pdf': {
      pdfDesRolesOuverts: async (id) => { appelsPdf.push(id); return pdfsOuverts; },
      chargerPdfPourMail: async (liste) => { appelsPdf.push(liste.length); return pdf; },
    },
  };
  const actions = {};
  new Function('require', 'exports', code)((n) => { assert.ok(n in mocks, n); return mocks[n]; }, actions);
  return { actions, envois, appelsPdf };
}
const cible = [{ lienId: 'lien1' }];
const contenu = Buffer.from('%PDF-1.4');

test('option cochée : les PDF des rôles ouverts partent en pièces jointes du mail', async () => {
  const h = harness({ pdfsOuverts: [{ roleId: 'r1', nom: 'Cousin', fichier: 'Cousin.pdf', chemin: 'r1/x.pdf' }], pdf: { attachments: [{ filename: 'Cousin.pdf', content: contenu }] } });
  const res = await h.actions.envoyerLiensAgents('proj', cible, 'Sujet {projet}', 'Bonjour {agent} {lien}', false, true);
  assert.equal(h.envois.length, 1);
  assert.deepEqual(h.envois[0].options.attachments.map((a) => a.filename), ['Cousin.pdf']);
  assert.match(res.resultats[0].message, /avec 1 PDF/);
});

test('option décochée : aucun PDF joint, et les PDF ne sont même pas téléchargés', async () => {
  const h = harness({ pdfsOuverts: [{ roleId: 'r1', nom: 'Cousin', fichier: 'Cousin.pdf', chemin: 'r1/x.pdf' }] });
  const res = await h.actions.envoyerLiensAgents('proj', cible, 'Sujet', 'Bonjour {lien}', false, false);
  assert.equal(h.envois.length, 1);
  assert.equal(h.envois[0].options, undefined);
  assert.deepEqual(h.appelsPdf, []);
  assert.doesNotMatch(res.resultats[0].message, /PDF/);
});

test('sans le paramètre (anciens appels) : comportement inchangé, aucun PDF', async () => {
  const h = harness({ pdfsOuverts: [{ roleId: 'r1', nom: 'Cousin', fichier: 'Cousin.pdf', chemin: 'r1/x.pdf' }] });
  await h.actions.envoyerLiensAgents('proj', cible, 'Sujet', 'Bonjour {lien}', false);
  assert.equal(h.envois[0].options, undefined);
});

test('PDF introuvable ou trop lourd : rien n\'est envoyé et le message dit quoi corriger', async () => {
  const h = harness({ pdfsOuverts: [{ roleId: 'r1', nom: 'Cousin', fichier: 'Cousin.pdf', chemin: 'r1/x.pdf' }], pdf: { error: 'Les PDF pèsent 20 Mo : trop lourd' } });
  const res = await h.actions.envoyerLiensAgents('proj', cible, 'Sujet', 'Bonjour {lien}', false, true);
  assert.match(res.error, /trop lourd/);
  assert.equal(res.resultats, undefined);
  assert.equal(h.envois.length, 0);
});

test('option cochée mais aucun rôle ouvert avec PDF : le mail part sans pièce jointe', async () => {
  const h = harness({ pdfsOuverts: [], pdf: { attachments: [] } });
  const res = await h.actions.envoyerLiensAgents('proj', cible, 'Sujet', 'Bonjour {lien}', false, true);
  assert.equal(h.envois.length, 1);
  assert.equal(h.envois[0].options, undefined);
  assert.doesNotMatch(res.resultats[0].message, /PDF/);
});
