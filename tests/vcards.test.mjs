// vCards : fabrication des cartes (partagée bookings / casting) et export des profils sélectionnés dans un rôle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const charger = (chemin, mocks = {}) => {
  const js = ts.transpileModule(readFileSync(new URL(chemin, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports_ = {};
  new Function('require', 'exports', js)((n) => { assert.ok(n in mocks, 'require ' + n); return mocks[n]; }, exports_);
  return exports_;
};
const lib = charger('../src/lib/export/vcard.ts');

test('une carte complète : nom, téléphone, email, organisation, note', () => {
  const carte = lib.construireVcard({ prenom: 'Louis', nom: 'Dupont', telephone: '0600000001', email: 'l@ex.test', organisation: 'Heureux Gagnants', note: 'Rôle : Boulanger' });
  assert.equal(carte, ['BEGIN:VCARD', 'VERSION:3.0', 'N:Dupont;Louis;;;', 'FN:Louis Dupont', 'ORG:Heureux Gagnants', 'TEL;TYPE=CELL:0600000001', 'EMAIL:l@ex.test', 'NOTE:Rôle : Boulanger', 'END:VCARD'].join('\r\n'));
});

test('virgules, points-virgules et retours à la ligne sont échappés (RFC 6350)', () => {
  const carte = lib.construireVcard({ prenom: 'Jean', nom: 'Dupont, fils', telephone: '06', note: 'a;b\nc' });
  assert.match(carte, /N:Dupont\\, fils;Jean;;;/);
  assert.match(carte, /NOTE:a\;b\\nc/);
});

test('sans téléphone ni email : pas de carte ; un seul des deux suffit', () => {
  assert.equal(lib.construireVcard({ prenom: 'A', nom: 'B' }), null);
  assert.equal(lib.construireVcard({ prenom: 'A', nom: 'B', telephone: '', email: null }), null);
  assert.ok(lib.construireVcard({ prenom: 'A', nom: 'B', email: 'a@b.test' }).includes('EMAIL:a@b.test'));
  assert.ok(!lib.construireVcard({ prenom: 'A', nom: 'B', email: 'a@b.test' }).includes('TEL'));
});

test('assemblage : cartes bout à bout avec retour final, vide s\'il n\'y en a pas', () => {
  assert.equal(lib.assemblerVcf([]), '');
  assert.equal(lib.assemblerVcf(['A', 'B']), 'A\r\nB\r\n');
});

// ---- Export d'une sélection du casting ----
const UUID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function montage({ lignes, acces = null, personnes = null }) {
  const requetes = [];
  const db = {
    from(table) {
      const q = {
        select() { return q; },
        in(col, ids) { requetes.push({ table, col, ids }); return q; },
        returns: async () => ({ data: lignes, error: null }),
      };
      return q;
    },
  };
  const action = charger('../src/lib/casting/vcards-actions.ts', {
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/auth/session': { checkProjetAccess: async () => acces },
    '@/lib/figurants/access': { checkVisibleFigurants: async () => personnes },
    '@/lib/export/vcard': lib,
    '@/lib/export/xlsx': { sanitizeFilenamePart: (s) => s.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') },
    '@/lib/noms': { comparerNoms: (a, b) => a.nom.localeCompare(b.nom) || a.prenom.localeCompare(b.prenom) },
    '@/lib/projets/types': { projetNomPublic: (p) => (p ? (p.confidentiel ? p.nom_code || 'Projet confidentiel' : p.nom) : 'Projet confidentiel') },
  }).genererVcardsCasting;
  return { action, requetes };
}
const ligne = (n, nom, prenom, extra = {}, role = 'Boulanger') => ({
  id: UUID(n), projet_id: 'p1', figurant_id: UUID(100 + n), casting_roles: { nom: role },
  projets: { nom: 'Heureux Gagnants', confidentiel: false, nom_code: null },
  figurants: { prenom, nom, telephone: '0600000000', email: null, agent_nom: null, agent_email: null, agent_telephone: null, agent_agence: null, ...extra },
});

test('sélection : cartes triées par nom, rôle en note, nom de fichier avec projet et rôle', async () => {
  const { action } = montage({ lignes: [ligne(1, 'Martin', 'Zoé'), ligne(2, 'Dupont', 'Louis')] });
  const res = await action([UUID(1), UUID(2)]);
  assert.equal(res.error, undefined);
  assert.equal(res.nbCartes, 2);
  assert.equal(res.nom, 'Heureux-Gagnants-Boulanger-contacts.vcf');
  assert.ok(res.contenu.indexOf('FN:Louis Dupont') < res.contenu.indexOf('FN:Zoé Martin'));
  assert.match(res.contenu, /NOTE:Rôle : Boulanger/);
});

test('l\'agent du profil est ajouté à la note ; profil sans contact compté à part', async () => {
  const { action } = montage({ lignes: [
    ligne(1, 'Dupont', 'Louis', { agent_nom: 'Agent X', agent_agence: 'Agence Y', agent_email: 'a@y.test' }),
    ligne(2, 'Sans', 'Contact', { telephone: null, email: null }),
  ] });
  const res = await action([UUID(1), UUID(2)]);
  assert.equal(res.nbCartes, 1);
  assert.equal(res.nbSansContact, 1);
  assert.match(res.contenu, /Agent : Agent X\\, Agence Y\\, a@y.test/);
});

test('personne n\'a de contact : erreur claire, aucun fichier', async () => {
  const { action } = montage({ lignes: [ligne(1, 'Sans', 'Contact', { telephone: null })] });
  const res = await action([UUID(1)]);
  assert.match(res.error, /rien à exporter/);
  assert.equal(res.contenu, undefined);
});

test('refus : pas d\'accès au projet, profils non visibles, sélection vide, trop grande, invalide ou introuvable', async () => {
  assert.equal((await montage({ lignes: [ligne(1, 'A', 'B')], acces: 'Non autorisé.' }).action([UUID(1)])).error, 'Non autorisé.');
  assert.equal((await montage({ lignes: [ligne(1, 'A', 'B')], personnes: 'Sélection de profils invalide.' }).action([UUID(1)])).error, 'Sélection de profils invalide.');
  const m = montage({ lignes: [] });
  assert.match((await m.action([])).error, /Aucun profil/);
  assert.match((await m.action(Array.from({ length: 501 }, (_, i) => UUID(i + 1)))).error, /500 profils/);
  assert.match((await m.action(['pas-un-uuid'])).error, /invalide/);
  assert.match((await m.action([UUID(1)])).error, /introuvable/);
  assert.equal(m.requetes.length, 1, 'une seule lecture : la base n\'est pas interrogée pour une sélection invalide');
});

test('projet confidentiel : le fichier et l\'organisation portent le nom de code, pas le vrai titre', async () => {
  const l = ligne(1, 'Dupont', 'Louis');
  l.projets = { nom: 'Titre Secret', confidentiel: true, nom_code: 'Code Bleu' };
  const res = await montage({ lignes: [l] }).action([UUID(1)]);
  assert.match(res.nom, /^Code-Bleu-/);
  assert.match(res.contenu, /ORG:Code Bleu/);
  assert.doesNotMatch(res.contenu, /Titre Secret/);
});
