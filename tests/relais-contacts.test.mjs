// « 📇 Ajouter à mes contacts » (09/12/2026) : le relais Mac range dans l'app Contacts les fiches mises en file sur le
// site. On lance le VRAI relais.sh avec un faux site (curl) et le vrai contacts.js en mode TEST (il ne touche pas au
// carnet), puis on vérifie les routes, la préparation des contacts et la migration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, chmodSync, copyFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ts from 'typescript';

const sousMac = process.platform === 'darwin';
const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const transpiler = (src) =>
  ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

test('relais : récupère la file des contacts, les passe à contacts.js et renvoie le résultat au site', { skip: !sousMac }, async () => {
  const racine = mkdtempSync(path.join(tmpdir(), 'relais-contacts-'));
  const dossier = path.join(racine, 'relais');
  const bin = path.join(racine, 'bin');
  for (const d of [dossier, bin]) mkdirSync(d);
  writeFileSync(path.join(dossier, 'config'), 'SITE="http://site.test"\nCLE="cle-de-test-0123456789"\nMODE="sms-seul"\nDELAI_MIN=0\nDELAI_MAX=0\nTEST="1"\n');
  writeFileSync(path.join(dossier, 'envoyer.applescript'), '-- faux\n');
  copyFileSync(path.resolve('public/relais-textos/contacts.js'), path.join(dossier, 'contacts.js'));
  const journalSite = path.join(racine, 'site.log');
  const resultat = path.join(racine, 'resultat.json');
  writeFileSync(
    path.join(bin, 'curl'),
    `#!/bin/bash
url=""; sortie=""; data=""
while [ $# -gt 0 ]; do case "$1" in -o) sortie="$2"; shift 2;; --data) data="$2"; shift 2;; http*) url="$1"; shift;; *) shift;; esac; done
case "$url" in
  */suivants) echo '{"textos":[]}' > "$sortie" ;;
  */contacts)
    if [ ! -f "${racine}/servi" ]; then
      touch "${racine}/servi"
      echo '{"contacts":[{"id":"c1","prenom":"Awa","nom":"DIOP","telephone":"+33612345678","email":null,"groupe":"Booking Extras · Projet","note":"Rôle : Serveuse"},{"id":"c2","prenom":"Jo","nom":"MARTIN","telephone":null,"email":"jo@example.test","groupe":"Booking Extras · Projet","note":null}]}' > "$sortie"
    else echo '{"contacts":[]}' > "$sortie"; fi ;;
  */contacts-resultat) cat "\${data#@}" > "${resultat}" ;;
esac
echo "\${url##*/}" >> "${journalSite}"
exit 0
`
  );
  chmodSync(path.join(bin, 'curl'), 0o755);

  const fils = spawn('/bin/bash', [path.resolve('public/relais-textos/relais.sh')], {
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, BOOKING_RELAIS_DOSSIER: dossier, BOOKING_SANS_REMISE: '1' },
  });
  const sortie = [];
  fils.stdout.on('data', (d) => sortie.push(String(d)));
  const fin = Date.now() + 20000;
  while (!existsSync(resultat) && Date.now() < fin) await new Promise((r) => setTimeout(r, 200));
  fils.kill();

  assert.ok(existsSync(resultat), `aucun résultat renvoyé au site\n${sortie.join('')}`);
  assert.deepEqual(JSON.parse(readFileSync(resultat, 'utf8')), {
    resultats: [
      { id: 'c1', resultat: 'cree' },
      { id: 'c2', resultat: 'cree' },
    ],
  });
  assert.match(sortie.join(''), /Contacts : 2 reçu\(s\) — TEST : 2 contact\(s\) non rangés/);
  assert.deepEqual(readFileSync(journalSite, 'utf8').trim().split('\n').slice(0, 4), ['etat', 'suivants', 'contacts', 'contacts-resultat']);
});

function montageRoute(fichier, { profil = 'p1' } = {}) {
  const appels = [];
  const requete = (table) => {
    const q = { table, ops: [] };
    const chaine = new Proxy(q, {
      get(cible, nom) {
        if (nom === 'then') {
          appels.push(q);
          const data = q.ops.some(([op]) => op === 'select') && q.ops.some(([op]) => op === 'update')
            ? [{ id: 'c1', prenom: 'Awa', nom: 'DIOP', telephone: '+33612345678', email: null, groupe: 'G', note: null }]
            : q.ops.some(([op]) => op === 'select')
              ? [{ id: 'c1' }]
              : null;
          return (ok) => Promise.resolve({ data, error: null }).then(ok);
        }
        return (...args) => {
          q.ops.push([nom, ...args]);
          return chaine;
        };
      },
    });
    return chaine;
  };
  const mocks = {
    'next/server': { NextResponse: { json: (corps, init) => ({ corps, status: init?.status ?? 200 }) } },
    '@/lib/supabase/admin': { createAdminClient: () => ({ from: requete }) },
    '@/lib/textos/relais': { profilDuRelais: async () => profil },
  };
  const ex = {};
  new Function('require', 'exports', transpiler(lire(fichier)))((n) => {
    assert.ok(n in mocks, n);
    return mocks[n];
  }, ex);
  return { POST: ex.POST, appels };
}

test('route contacts : clé refusée → 401 ; sinon file du seul profil du relais, prise atomique, relais marqué à jour', async () => {
  assert.equal((await montageRoute('../src/app/api/relais-textos/contacts/route.ts', { profil: null }).POST({})).status, 401);
  const m = montageRoute('../src/app/api/relais-textos/contacts/route.ts');
  const res = await m.POST({});
  assert.equal(res.status, 200);
  assert.equal(res.corps.contacts.length, 1);
  assert.ok(m.appels.some((a) => a.table === 'relais_textos' && a.ops.some(([op, v]) => op === 'update' && v.contacts_le)));
  const prise = m.appels.find((a) => a.table === 'contacts_file' && a.ops.some(([op, v]) => op === 'update' && v.statut === 'pris'));
  assert.ok(prise);
  assert.ok(prise.ops.some(([op, c, v]) => op === 'eq' && c === 'profile_id' && v === 'p1'));
  assert.ok(prise.ops.some(([op, c, v]) => op === 'eq' && c === 'statut' && v === 'en_attente'));
  for (const a of m.appels.filter((x) => x.table === 'contacts_file')) {
    assert.ok(a.ops.some(([op, c, v]) => op === 'eq' && c === 'profile_id' && v === 'p1'), 'toujours limité au profil du relais');
  }
});

test('route contacts-resultat : fait / erreur, et le téléphone, l’email, la note ne sont plus gardés', async () => {
  assert.equal((await montageRoute('../src/app/api/relais-textos/contacts-resultat/route.ts', { profil: null }).POST({ json: async () => ({}) })).status, 401);
  const m = montageRoute('../src/app/api/relais-textos/contacts-resultat/route.ts');
  const id1 = '11111111-1111-4111-8111-111111111111';
  const id2 = '22222222-2222-4222-8222-222222222222';
  const res = await m.POST({ json: async () => ({ resultats: [{ id: id1, resultat: 'cree' }, { id: id2, erreur: 'Contacts plein' }, { id: 'pas-un-id', resultat: 'cree' }] }) });
  assert.equal(res.status, 200);
  const maj = m.appels.map((a) => Object.fromEntries(a.ops.map(([op, ...r]) => [op, r])));
  assert.equal(maj.length, 2);
  for (const u of maj) {
    assert.equal(u.update[0].telephone, null);
    assert.equal(u.update[0].email, null);
    assert.equal(u.update[0].note, null);
  }
  assert.deepEqual(maj.map((u) => [u.update[0].statut, u.update[0].resultat, u.in[1]]), [
    ['fait', 'cree', [id1]],
    ['erreur', 'Contacts plein', [id2]],
  ]);
  const globale = montageRoute('../src/app/api/relais-textos/contacts-resultat/route.ts');
  await globale.POST({ json: async () => ({ erreur: 'Accès à Contacts refusé' }) });
  assert.equal(globale.appels[0].ops.find(([op]) => op === 'update')[1].statut, 'erreur');
});

test('préparation : « Prénom NOM », numéro international, nom de code des projets confidentiels, sans contact compté', async () => {
  const lignes = [
    { projet_id: 'p', figurant_id: 'f1', casting_roles: { nom: 'Serveuse' }, projets: { nom: 'Vrai titre', confidentiel: true, nom_code: 'Opération X' }, figurants: { prenom: 'awa', nom: 'Diop', telephone: '06 12 34 56 78', email: ' Awa@Example.test ', agent_nom: 'Agence A' } },
    { projet_id: 'p', figurant_id: 'f2', casting_roles: { nom: 'Serveuse' }, projets: { nom: 'Vrai titre', confidentiel: true, nom_code: 'Opération X' }, figurants: { prenom: 'Bob', nom: 'Aaron', telephone: null, email: null } },
  ];
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  const chaine = { select() { return this; }, in() { return this; }, returns: async () => ({ data: lignes, error: null }) };
  const mocks = {
    'server-only': {},
    '@/lib/supabase/admin': { createAdminClient: () => ({ from: () => chaine }) },
    '@/lib/auth/session': { checkProjetAccess: async () => null },
    '@/lib/figurants/access': { checkVisibleFigurants: async () => null },
  };
  const ex = {};
  const reels = {
    '@/lib/noms': '../src/lib/noms.ts',
    '@/lib/projets/types': '../src/lib/projets/types.ts',
    '@/lib/textos/telephone': '../src/lib/textos/telephone.ts',
  };
  const charger = (n) => {
    if (n in mocks) return mocks[n];
    assert.ok(n in reels, n);
    const m = {};
    new Function('require', 'exports', transpiler(lire(reels[n])))(() => ({}), m);
    return m;
  };
  new Function('require', 'exports', transpiler(lire('../src/lib/contacts/sources.ts')))(charger, ex);
  const prets = await ex.contactsDeLaDemande({ type: 'casting', entryIds: ids });
  assert.deepEqual(prets, {
    groupe: 'Booking Extras · Opération X',
    sansContact: 1,
    contacts: [{ prenom: 'Awa', nom: 'DIOP', telephone: '+33612345678', email: 'awa@example.test', note: 'Rôle : Serveuse — Agent : Agence A' }],
  });
  assert.deepEqual(await ex.contactsDeLaDemande({ type: 'casting', entryIds: ['pas-un-id'] }), { error: 'Sélection invalide.' });
  assert.deepEqual(await ex.contactsDeLaDemande({ type: 'journee', projetId: 'x', date: '2026-12-09' }), { error: 'Journée invalide.' });
});

test('migration, installation, fenêtre de confirmation', () => {
  const migration = lire('../supabase/migrations/20261209000004_contacts_file.sql');
  assert.match(migration, /revoke all on public\.contacts_file from public, anon, authenticated;/);
  assert.match(migration, /alter table public\.contacts_file enable row level security;/);
  assert.match(migration, /alter table public\.relais_textos add column if not exists contacts_le timestamptz;/);
  const installer = lire('../public/relais-textos/installer.sh');
  assert.match(installer, /relais-textos\/contacts\.js" -o "\$DOSSIER\/contacts\.js"/);
  const relais = lire('../public/relais-textos/relais.sh');
  assert.equal((relais.match(/^\s+ranger_contacts$/gm) ?? []).length, 2, 'appelé dans la boucle et pendant la pause');
  const script = lire('../public/relais-textos/contacts.js');
  assert.match(script, /c\.length >= 9 \? c\.slice\(-9\)/, 'reconnaît un numéro quel que soit son format');
  const fenetre = lire('../src/components/contacts/ajouter-contacts-mac.tsx');
  assert.match(fenetre, /disabled=\{pending \|\| bloque\}/, 'pas d’ajout sans relais à jour');
  for (const f of ['../src/components/casting/actions-selection-role.tsx', '../src/components/casting-presentiel/presentiel-journee-table.tsx', '../src/components/bookings/journee-tabs.tsx']) {
    assert.match(lire(f), /<AjouterContactsMac /, f);
  }
});

test('depuis une fiche ou une sélection de profils : groupe général, ou celui du projet', async () => {
  const personnes = [
    { prenom: 'zoé', nom: 'Bernard', telephone: '0611223344', email: null },
    { prenom: 'Ali', nom: 'Amrani', telephone: null, email: 'ali@example.test' },
  ];
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  const projetId = '33333333-3333-4333-8333-333333333333';
  const acces = [];
  const from = (table) => ({
    select() { return this; },
    in() { return this; },
    eq() { return this; },
    returns: async () => ({ data: personnes, error: null }),
    maybeSingle: async () => ({ data: table === 'projets' ? { nom: 'Les Heureux Gagnants', confidentiel: false, nom_code: null } : null, error: null }),
  });
  const mocks = {
    'server-only': {},
    '@/lib/supabase/admin': { createAdminClient: () => ({ from }) },
    '@/lib/auth/session': { checkProjetAccess: async (id) => { acces.push(id); return null; } },
    '@/lib/figurants/access': { checkVisibleFigurants: async (v) => { acces.push(v.length); return null; } },
  };
  const reels = { '@/lib/noms': '../src/lib/noms.ts', '@/lib/projets/types': '../src/lib/projets/types.ts', '@/lib/textos/telephone': '../src/lib/textos/telephone.ts' };
  const charger = (n) => {
    if (n in mocks) return mocks[n];
    const m = {};
    new Function('require', 'exports', transpiler(lire(reels[n])))(() => ({}), m);
    return m;
  };
  const ex = {};
  new Function('require', 'exports', transpiler(lire('../src/lib/contacts/sources.ts')))(charger, ex);
  const general = await ex.contactsDeLaDemande({ type: 'profils', figurantIds: ids });
  assert.equal(general.groupe, 'Booking Extras');
  assert.deepEqual(general.contacts.map((c) => `${c.prenom} ${c.nom}`), ['Ali AMRANI', 'Zoé BERNARD']);
  assert.deepEqual(acces, [2], 'visibilité des profils vérifiée');
  const projet = await ex.contactsDeLaDemande({ type: 'profils', figurantIds: ids, projetId });
  assert.equal(projet.groupe, 'Booking Extras · Les Heureux Gagnants');
  assert.ok(acces.includes(projetId), 'accès au projet vérifié');
});

test('fiche et aperçu 👁️ : envoyer en casting et ajouter aux contacts ; Échap ne ferme que la fenêtre du dessus', () => {
  const fiche = lire('../src/app/figurants/[id]/page.tsx');
  assert.match(fiche, /<EnvoyerEnCasting figurantId=\{id\}/);
  assert.match(fiche, /<AjouterContactsMac demande=\{\{ type: "profils", figurantIds: \[id\] \}\} \/>/);
  const apercu = lire('../src/components/figurants/figurant-preview-modal.tsx');
  assert.match(apercu, /<EnvoyerEnCasting [^>]*superposee/);
  assert.match(apercu, /if \(document\.querySelector\('\[role="dialog"\]'\)\) return;/);
  assert.match(lire('../src/components/ui/modale.tsx'), /e\.stopPropagation\(\);\s+onClose\(\);/);
  assert.match(lire('../src/lib/projets/choix-actions.ts'), /\.eq\("archive", false\)/);
  for (const f of ['../src/components/figurants/figurants-trombi-grid.tsx', '../src/components/figurants/figurants-carte.tsx', '../src/components/candidatures/candidatures-table.tsx']) {
    assert.match(lire(f), /<AjouterContactsMac/, f);
  }
});
