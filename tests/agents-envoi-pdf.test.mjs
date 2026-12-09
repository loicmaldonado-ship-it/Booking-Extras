// Mail aux agents : les PDF des rôles ouverts partent en pièces jointes quand l'option est cochée, jamais sinon,
// et rien n'est envoyé si les PDF sont introuvables ou trop lourds. Aucun vrai mail : sendEmail est simulé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const realRequire = createRequire(import.meta.url);
// Le vrai test du nom (fonction pure), sans charger le reste du module de lecture de page.
const realNom = (() => {
  const src = readFileSync(new URL('../src/lib/casting/page-comedien.ts', import.meta.url), 'utf8');
  const debut = src.indexOf('const PARTICULES');
  const fin = src.indexOf('/** Lit la page et en tire');
  const js = ts.transpileModule(src.slice(debut, fin), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const sortie = {};
  new Function('exports', js)(sortie);
  return sortie.nomSurLaPage;
})();

const transpile = (path) => ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const code = transpile('../src/lib/casting/agents-actions.ts');
const mailCode = transpile('../src/lib/casting/agents-mail.ts');

function harness({ pdf = { attachments: [] }, pdfsOuverts = [], agents = {}, modele = null, equipe = 'eq1', proposition = null, propositions = [], page = { page: { titre: 'T', description: 'D', site: 'S', images: [], entetes: [], texte: '' } }, photosTelechargeables = [] } = {}) {
  const envois = [], appelsPdf = [], modelesEnregistres = [], suppressions = [], majPropositions = [], televerses = [];
  const pagesLues = [];
  const lignes = {
    projets: { nom: 'Film', confidentiel: false, nom_code: null },
    casting_agents: { id: 'lien1', projet_id: 'proj', nom: 'Maëlle', email: 'maelle@example.test', token: 'tok', actif: true, ...agents },
    casting_agents_modeles: modele,
    casting_propositions_agents: proposition,
  };
  const db = {
    from(table) {
      const q = {
        select: () => q, eq: () => q, neq: () => q, not: () => q, order: () => q, returns: async () => ({ data: propositions }), update: (v) => (majPropositions.push([table, v]), q), insert: () => q, delete: () => (suppressions.push(table), q),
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
    '@/lib/supabase/admin': { createAdminClient: () => ({ ...db, storage: { from: () => ({ upload: async (chemin) => { televerses.push(chemin); return {}; }, remove: async () => ({}) }) } }) },
    'node:crypto': realRequire('node:crypto'),
    '@/lib/auth/session': { checkProjetAccess: async () => null, getCurrentProfile: async () => ({ id: 'p' }) },
    '@/lib/agents/equipe': { equipeAgents: async () => ({ profile: { id: 'p' }, lecture: ['equipe'], ecriture: 'equipe' }) },
    '@/lib/figurants/comedien-privacy': { comedienPoolIdFor: async () => null },
    '@/lib/figurants/photos': { insertFigurantPhoto: async () => ({}) },
    '@/lib/email/send': { sendEmail: async (to, sujet, corps, cred, options) => { envois.push({ to, sujet, corps, options }); return {}; } },
    '@/lib/projets/email': { getProjetEmailCredentials: async () => ({ credentials: { user: 'u', pass: 'p' } }) },
    '@/lib/projets/signature': { getProjetSignatureOrOwnerName: async () => 'Signature' },
    '@/lib/partage/data': { getSiteOrigin: async () => 'https://exemple.test' },
    '@/lib/projets/types': { projetNomPublic: (p) => p.nom },
    '@/lib/templates/equipe': { equipesModeles: async () => ({ lecture: equipe ? [equipe] : [], ecriture: equipe }) },
    './agents-modeles': { enregistrerModeleAgent: async (o) => { modelesEnregistres.push(o); } },
    './page-comedien': { nomSurLaPage: realNom, lirePage: async (u) => { pagesLues.push(u); return typeof page === 'function' ? page(u) : page; }, telechargerPhoto: async (u) => (photosTelechargeables.includes(u) ? Buffer.from('jpeg') : null) },
    './agents-mail': mailExports,
    './agents-fiche': {
      lireProposition: async () => null,
      ficheDepuisProposition: async () => ({}),
      recopierPhotosSurFiche: async () => ({ ajoutees: 0 }),
      retirerProfilDeProposition: async () => {},
      cheminsSurFiche: (l) => new Set((l ?? []).map((x) => x.split('#')[0])),
      idPhotoSurFiche: () => null,
    },
    './lien-page': { lienPropre: (v) => (v.trim() ? `https://${v.trim().replace(/^https?:\/\//, '')}` : null) },
    './agents-pdf': {
      pdfDesRolesOuverts: async (id) => { appelsPdf.push(id); return pdfsOuverts; },
      chargerPdfPourMail: async (liste) => { appelsPdf.push(liste.length); return pdf; },
    },
  };
  const actions = {};
  new Function('require', 'exports', code)((n) => { assert.ok(n in mocks, n); return mocks[n]; }, actions);
  return { actions, envois, appelsPdf, modelesEnregistres, suppressions, majPropositions, televerses, pagesLues };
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

test('chaque envoi est gardé comme modèle de l\'équipe, avec le texte à trous (pas le texte rempli)', async () => {
  const h = harness();
  await h.actions.envoyerLiensAgents('proj', cible, 'Sujet {projet}', 'Bonjour {agent} {lien}', false);
  assert.equal(h.modelesEnregistres.length, 1);
  assert.deepEqual(h.modelesEnregistres[0], { equipeId: 'eq1', projetId: 'proj', nomProjet: 'Film', sujet: 'Sujet {projet}', corps: 'Bonjour {agent} {lien}' });
});

test('aucun mail parti : rien n\'est enregistré comme modèle', async () => {
  const h = harness({ pdf: { error: 'trop lourd' } });
  await h.actions.envoyerLiensAgents('proj', cible, 'Sujet', 'Bonjour {lien}', false, true);
  assert.equal(h.modelesEnregistres.length, 0);
});

test('compte sans équipe : l\'envoi part quand même, sans modèle enregistré', async () => {
  const h = harness({ equipe: null });
  const res = await h.actions.envoyerLiensAgents('proj', cible, 'Sujet', 'Bonjour {lien}', false);
  assert.equal(h.envois.length, 1);
  assert.equal(res.resultats[0].ok, true);
  assert.equal(h.modelesEnregistres.length, 0);
});

test('retirer un modèle : seulement ceux de son équipe', async () => {
  const autre = harness({ modele: { equipe_id: 'autre' } });
  assert.match((await autre.actions.supprimerModeleAgent('m1')).error, /pas à ton équipe/);
  assert.deepEqual(autre.suppressions, []);
  const sien = harness({ modele: { equipe_id: 'eq1' } });
  assert.deepEqual(await sien.actions.supprimerModeleAgent('m1'), {});
  assert.deepEqual(sien.suppressions, ['casting_agents_modeles']);
  const absent = harness({ modele: null });
  assert.deepEqual(await absent.actions.supprimerModeleAgent('m1'), {});
  assert.deepEqual(absent.suppressions, []);
});

test('retour à un agent : un seul mail, {agent} {projet} {signature} remplis, aucun modèle enregistré ni lien ajouté', async () => {
  const h = harness();
  const res = await h.actions.envoyerRetourAgent('lien1', 'Vos propositions — {projet}', 'Bonjour {agent},\n\nMerci pour « {projet} ».\n\n{signature}');
  assert.deepEqual(res, { message: 'Retour envoyé à maelle@example.test.' });
  assert.equal(h.envois.length, 1);
  assert.equal(h.envois[0].to, 'maelle@example.test');
  assert.equal(h.envois[0].sujet, 'Vos propositions — Film');
  assert.equal(h.envois[0].corps, 'Bonjour Maëlle,\n\nMerci pour « Film ».\n\nSignature');
  assert.equal(h.modelesEnregistres.length, 0);
});

test('retour à un agent : refusé sans adresse email ou avec un message vide, rien ne part', async () => {
  const sansMail = harness({ agents: { email: null } });
  assert.match((await sansMail.actions.envoyerRetourAgent('lien1', 'Sujet', 'Corps')).error, /Pas d'adresse email/);
  assert.equal(sansMail.envois.length, 0);
  const vide = harness();
  assert.match((await vide.actions.envoyerRetourAgent('lien1', 'Sujet', '   ')).error, /vide/);
  assert.equal(vide.envois.length, 0);
});

const PROP = { id: 'prop1', projet_id: 'proj', prenom: 'Léa', nom: 'Martin', lien_page: 'https://exemple.fr/lea', photos: [], statut: 'en_attente' };
const pageDe = (titre, images = []) => ({ page: { titre, description: null, site: null, images, entetes: [], texte: '' } });

test('import depuis la page : seules les vraies photos sont ajoutées, l\'aperçu est rendu', async () => {
  const h = harness({
    proposition: PROP,
    page: { page: { titre: 'Léa MARTIN', description: 'Comédienne', site: 'Cinéartistes', images: ['https://exemple.fr/a.jpg', 'https://exemple.fr/petite.jpg', 'https://exemple.fr/b.jpg'], entetes: [], texte: '' } },
    photosTelechargeables: ['https://exemple.fr/a.jpg', 'https://exemple.fr/b.jpg'],
  });
  const res = await h.actions.importerPhotosDePage('prop1');
  assert.deepEqual(res.apercu, { titre: 'Léa MARTIN', description: 'Comédienne', site: 'Cinéartistes', ajoutees: 2, nomVerifie: true });
  assert.equal(h.televerses.length, 2);
  assert.ok(h.televerses.every((c) => /^proj\/prop1\/page-[0-9a-f]{10}\.jpg$/.test(c)));
  assert.deepEqual(h.majPropositions.at(-1)[1].photos, h.televerses);
});

test('import depuis la page : une photo déjà importée n\'est pas refaite', async () => {
  const premier = harness({ proposition: PROP, page: pageDe('Léa Martin', ['https://exemple.fr/a.jpg']), photosTelechargeables: ['https://exemple.fr/a.jpg'] });
  await premier.actions.importerPhotosDePage('prop1');
  const deja = harness({
    proposition: { ...PROP, photos: premier.televerses },
    page: pageDe('Léa Martin', ['https://exemple.fr/a.jpg']),
    photosTelechargeables: ['https://exemple.fr/a.jpg'],
  });
  const res = await deja.actions.importerPhotosDePage('prop1');
  assert.equal(res.apercu.ajoutees, 0);
  assert.equal(deja.televerses.length, 0);
});

test('import depuis la page : refusé sans lien, après traitement, ou si la page est illisible', async () => {
  assert.match((await harness({ proposition: { ...PROP, lien_page: null } }).actions.importerPhotosDePage('prop1')).error, /pas donné de lien/);
  // Refusée : plus rien à importer. Retenue mais sortie du Casting (plus d'entrée) : idem. Retenue et dans le Casting :
  // l'import marche (les photos vont sur sa fiche, 08/12/2026).
  assert.match((await harness({ proposition: { ...PROP, statut: 'refusee' } }).actions.importerPhotosDePage('prop1')).error, /refusée/);
  assert.match((await harness({ proposition: { ...PROP, statut: 'acceptee', entry_id: null } }).actions.importerPhotosDePage('prop1')).error, /plus dans le Casting/);
  const illisible = harness({ proposition: PROP, page: { error: 'Le site refuse l\'accès aux robots.' } });
  assert.match((await illisible.actions.importerPhotosDePage('prop1')).error, /refuse l'accès/);
  assert.equal(illisible.televerses.length, 0);
});

test('import depuis la page : le nom ne correspond pas, rien n\'est importé ; après confirmation, c\'est importé', async () => {
  const autre = () => harness({ proposition: PROP, page: pageDe('Paul Durand, comédien', ['https://exemple.fr/a.jpg']), photosTelechargeables: ['https://exemple.fr/a.jpg'] });
  const refuse = autre();
  const res = await refuse.actions.importerPhotosDePage('prop1');
  assert.deepEqual(res.apercu, { titre: 'Paul Durand, comédien', description: null, site: null, ajoutees: 0, nomVerifie: false });
  assert.equal(refuse.televerses.length, 0);
  const force = autre();
  const res2 = await force.actions.importerPhotosDePage('prop1', true);
  assert.equal(res2.apercu.nomVerifie, false);
  assert.equal(res2.apercu.ajoutees, 1);
});

test('photos pour toustes : chaque page est lue, les mauvais noms laissés de côté, le résumé dit tout', async () => {
  const lignes = [
    { ...PROP, id: 'p1', prenom: 'Léa', nom: 'Martin', lien_page: 'https://exemple.fr/lea' },
    { ...PROP, id: 'p2', prenom: 'Tom', nom: 'Durand', lien_page: 'https://exemple.fr/tom' },
    { ...PROP, id: 'p3', prenom: 'Zoé', nom: 'Petit', lien_page: 'https://exemple.fr/zoe' },
    { ...PROP, id: 'p4', prenom: 'Hugo', nom: 'Roux', lien_page: 'https://exemple.fr/hugo' },
  ];
  const h = harness({
    proposition: { id: 'lien1', projet_id: 'proj' },
    propositions: lignes,
    page: (u) => (u.endsWith('/lea') ? pageDe('Léa Martin', ['https://exemple.fr/lea.jpg'])
      : u.endsWith('/tom') ? pageDe('Quelqu\'un d\'autre', ['https://exemple.fr/autre.jpg'])
      : u.endsWith('/zoe') ? pageDe('Zoé Petit', [])
      : { error: 'Le site refuse l\'accès aux robots.' }),
    photosTelechargeables: ['https://exemple.fr/lea.jpg', 'https://exemple.fr/autre.jpg'],
  });
  // casting_agents : le lien existe, la requête des propositions renvoie les 4 lignes
  const res = await h.actions.importerPhotosDeLAgent('lien1');
  assert.deepEqual(res.resultats.map((r) => [r.nom, r.etat, r.ajoutees]), [
    ['Léa MARTIN', 'ok', 1],
    ['Tom DURAND', 'nom', 0],
    ['Zoé PETIT', 'vide', 0],
    ['Hugo ROUX', 'erreur', 0],
  ]);
  assert.equal(h.televerses.length, 1);
  assert.match(res.resultats[3].message, /refuse l'accès/);
});

test('photos pour toustes : « Importer quand même » force seulement les propositions choisies', async () => {
  const lignes = [
    { ...PROP, id: 'p1', prenom: 'Léa', nom: 'Martin', lien_page: 'https://exemple.fr/lea' },
    { ...PROP, id: 'p2', prenom: 'Tom', nom: 'Durand', lien_page: 'https://exemple.fr/tom' },
  ];
  const h = harness({
    proposition: { id: 'lien1', projet_id: 'proj' },
    propositions: lignes,
    page: (u) => (u.endsWith('/lea') ? pageDe('Léa Martin', ['https://exemple.fr/lea.jpg']) : pageDe('Agence Étoile', ['https://exemple.fr/tom.jpg'])),
    photosTelechargeables: ['https://exemple.fr/lea.jpg', 'https://exemple.fr/tom.jpg'],
  });
  const res = await h.actions.importerPhotosDeLAgent('lien1', ['p2']);
  assert.deepEqual(res.resultats.map((r) => [r.propositionId, r.etat, r.ajoutees]), [['p2', 'ok', 1]]);
  assert.equal(h.televerses.length, 1);
  assert.match(h.televerses[0], /p2|tom/i);
});

test('photos pour toustes : aucun lien de page, message clair', async () => {
  const h = harness({ proposition: { id: 'lien1', projet_id: 'proj' }, propositions: [] });
  assert.match((await h.actions.importerPhotosDeLAgent('lien1')).error, /n'a de lien/);
});
