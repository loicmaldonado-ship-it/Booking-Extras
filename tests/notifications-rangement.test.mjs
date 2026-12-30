import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rangerNotifications, libelleJour, debutHierParis } from '../src/lib/notifications/rangement.ts';

const maintenant = new Date('2026-12-10T13:00:00Z'); // 14h à Paris
const n = (id, type, created_at, extra = {}) => ({ id, type, titre: `t-${id}`, figurant_id: null, projet_id: 'p1', annonce_id: null, lien: `/l/${id}`, lu_at: null, created_at, ...extra });
const projets = new Map([['p1', 'Les Heureux Gagnants'], ['p2', 'Série Britannique']]);
const annonces = new Map([['a1', 'Casting Silhouettes']]);

test('cloche : À faire / Pour info, un bloc par projet, une ligne par sorte (lues et non lues ensemble)', () => {
  const r = rangerNotifications([
    n('1', 'casting', '2026-12-10T12:00:00Z'),
    n('2', 'casting', '2026-12-10T08:00:00Z', { lu_at: '2026-12-10T09:00:00Z' }),
    n('3', 'validation', '2026-12-10T11:00:00Z', { projet_id: 'p2' }),
    n('4', 'compte_cree', '2026-12-10T10:00:00Z'),
    n('5', 'compte_cree', '2026-12-09T22:00:00Z', { lu_at: '2026-12-10T00:00:00Z' }),
    n('6', 'candidature', '2026-12-10T12:30:00Z', { annonce_id: 'a1' }),
  ], annonces, projets, [{ annonce_id: 'a1', annonce_titre: 'Casting Silhouettes', count: 1370, projet_id: 'p1' }], maintenant);
  assert.deepEqual(r.aFaire.map((b) => b.projetNom), ['Les Heureux Gagnants', 'Série Britannique']);
  const casting = r.aFaire[0].lignes[0];
  assert.equal(casting.titre, '2 envois de casting');
  assert.equal(casting.nbNonLus, 1);
  assert.equal(casting.lien, '/casting');
  assert.equal(r.aFaire[1].lignes[0].titre, 't-3', 'un seul événement garde son titre et son lien');
  const info = r.pourInfo[0].lignes;
  assert.deepEqual(info.map((l) => l.type), ['candidature', 'compte_cree']);
  assert.equal(info[0].annonceTitre, 'Casting Silhouettes');
  assert.equal(info[0].aTrier, 1370, 'le « à trier » est sur la ligne de l’annonce, plus de bandeau à part');
  assert.equal(info[0].lien, '/candidatures?annonce_id=a1&onglet_id=a_trier');
  assert.equal(info[1].titre, '2 comptes candidat créés');
  assert.equal(r.ancien.length, 0);
});

test('cloche : déjà lu et plus vieux qu’hier → « Plus ancien » ; une annonce à trier sans notification a sa ligne', () => {
  const r = rangerNotifications([
    n('1', 'casting', '2026-12-08T10:00:00Z', { lu_at: '2026-12-08T11:00:00Z' }),
    n('2', 'partage', '2026-12-08T10:00:00Z'),
  ], annonces, projets, [{ annonce_id: 'a1', annonce_titre: 'Casting Silhouettes', count: 6, projet_id: 'p1' }], maintenant);
  assert.deepEqual(r.ancien.map((l) => l.type), ['casting']);
  assert.equal(r.aFaire[0].lignes[0].type, 'partage', 'non lu : reste en haut même s’il est vieux');
  assert.equal(r.pourInfo[0].lignes[0].aTrier, 6);
  assert.equal(r.pourInfo[0].lignes[0].items.length, 0);
});

test('jour sur chaque ligne, heure de Paris', () => {
  assert.equal(libelleJour('2026-12-10T08:45:00Z', maintenant), "aujourd'hui 09h45");
  assert.equal(libelleJour('2026-12-09T22:30:00Z', maintenant), 'hier 23h30');
  assert.match(libelleJour('2026-12-05T10:00:00Z', maintenant), /^sam\.? 5\/12$/);
  assert.equal(debutHierParis(maintenant), '2026-12-08T23:00:00.000Z');
});

test('cloche : « Traité » retire la ligne ; une annonce avec des candidatures à trier garde son rappel', async () => {
  const { retirerTraitees } = await import('../src/lib/notifications/rangement.ts');
  const r = rangerNotifications([
    n('1', 'casting', '2026-12-10T12:00:00Z'),
    n('2', 'casting', '2026-12-10T08:00:00Z', { lu_at: '2026-12-10T09:00:00Z' }),
    n('3', 'validation', '2026-12-10T11:00:00Z', { projet_id: 'p2' }),
    n('6', 'candidature', '2026-12-10T12:30:00Z', { annonce_id: 'a1' }),
  ], annonces, projets, [{ annonce_id: 'a1', annonce_titre: 'Casting Silhouettes', count: 12, projet_id: 'p1' }], maintenant);
  const apres = retirerTraitees(r, new Set(['1', '2', '6']));
  assert.deepEqual(apres.aFaire.map((b) => b.projetNom), ['Série Britannique'], 'le bloc du projet vidé disparaît');
  const rappel = apres.pourInfo[0].lignes[0];
  assert.equal(rappel.items.length, 0);
  assert.equal(rappel.aTrier, 12, 'le rappel « à trier » reste tant que le tri n’est pas fait');
  assert.equal(rappel.nbNonLus, 0);
  assert.equal(retirerTraitees(r, new Set(['inconnu'])).aFaire.length, 2, 'un id inconnu ne change rien');
});

test('cloche : « Traité » enregistré pour toute l’équipe, jamais hors de ses projets ; le panneau ne relit pas ce qui est traité', async () => {
  const { readFileSync } = await import('node:fs');
  const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const actions = lire('src/lib/notifications/actions.ts');
  assert.match(actions, /\.is\("traite_at", null\)\s+\.or\(visibleFilter\)\s+\.order\("created_at"/);
  assert.match(actions, /\.is\("lu_at", null\)\.is\("traite_at", null\)\.or\(visibleFilter\)/);
  assert.match(actions, /update\(\{ traite_at: maintenant \}\)\.in\("id", lot\)\.is\("traite_at", null\)\.or\(visible\)/);
  // Mode support : on regarde sans toucher.
  assert.match(actions, /export async function markNotificationsTraitees[\s\S]{0,260}if \(await getSupportChefId\(profile\)\) return \{\};/);
  const cloche = lire('src/components/notifications-bell.tsx');
  assert.match(cloche, /onClick=\{\(\) => markRead\(l\.items\)\} className=\{BOUTON_LIGNE\}>\s+<Check size=\{16\}[^>]*\/> Lu/);
  assert.match(cloche, /\/> Traité/);
  assert.match(cloche, /S&apos;enlève quand tout est trié\./);
  assert.match(lire('supabase/migrations/20261210000004_notifications_traitees.sql'), /add column if not exists traite_at timestamptz;/);
});

test('liens partagés : la ligne dit ce que c’est (avis du réal, commentaires, tenues)', () => {
  const p = (id, titre) => n(id, 'partage', `2026-12-10T1${id}:00:00Z`, { titre });
  const titre = (...items) => rangerNotifications(items, annonces, projets, [], maintenant).aFaire[0].lignes[0].titre;
  assert.equal(titre(p('1', 'Romain (Réalisation) : « Peut-être » pour Tess MALICZAK (Léa)'), p('2', 'Romain (Réalisation) : « Oui » pour Al DESCAMPS (Paul)')), '2 avis du réal');
  assert.equal(titre(p('1', '💬 Romain sur Tess MALICZAK (Léa) : top'), p('2', '💬 Romain sur le lien : ok')), '2 commentaires sur des liens partagés');
  assert.equal(
    titre(p('1', 'Romain : « Non » pour A B (R)'), p('2', 'Romain : « Peut-être » pour C D (R)'), p('3', '💬 Romain sur A B (R) : bof'), p('4', '🧥 A B a déposé ses 3 propositions de tenues (12/12/2026)')),
    '2 avis du réal, 1 commentaire et 1 retour sur les tenues'
  );
});

test('cloche lisible : les 3 dernières « À faire » écrites sans déplier, rien de coupé, vrais boutons', async () => {
  const { readFileSync } = await import('node:fs');
  const cloche = readFileSync(new URL('../src/components/notifications-bell.tsx', import.meta.url), 'utf8');
  assert.match(cloche, /const APERCU_A_FAIRE = 3;/);
  assert.match(cloche, /partie\("⚡ À faire"[^\n]*APERCU_A_FAIRE\)/);
  assert.match(cloche, /partie\("📬 Pour info"[^\n]*, 0\)/);
  const rangee = cloche.slice(cloche.indexOf('function rangee('), cloche.indexOf('function ligne('));
  assert.doesNotMatch(rangee, /truncate/, 'une notification est écrite en entier');
  // Le chiffre posé sur la cloche reste petit ; dans le panneau, plus aucun texte minuscule.
  const panneau = cloche.slice(cloche.indexOf('function rangee('), cloche.indexOf('<div ref={containerRef}')) + cloche.slice(cloche.indexOf('{open && ('));
  assert.doesNotMatch(panneau, /text-\[1[01]px\]/, 'plus de texte minuscule dans le panneau');
  // L'avis ou le commentaire du réal ouvre le Casting sur la carte du profil.
  const reel = readFileSync(new URL('../src/lib/casting/reel.ts', import.meta.url), 'utf8');
  assert.equal(reel.split('lien: profil.lienFiche').length - 1, 2);
  assert.match(reel, /lienFiche: `\/casting\/aller\?profil=\$\{data\.figurant_id\}&role=\$\{data\.role_id\}&projet=\$\{projetId\}`/);
  const aller = readFileSync(new URL('../src/app/casting/aller/route.ts', import.meta.url), 'utf8');
  assert.match(aller, /UUID\.test\(role\) \? `&role=\$\{role\}` : ""/);
  const page = readFileSync(new URL('../src/app/casting/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /e\.figurant_id === params\.profil && e\.role_id === params\.role/);
  // Arrivée depuis une autre page : si la carte n'est pas à l'écran après le défilement, on y retourne.
  const liste = readFileSync(new URL('../src/components/casting/casting-roles-liste.tsx', import.meta.url), 'utf8');
  assert.match(liste, /if \(top >= 80 && top < window\.innerHeight - 80\) return;\s+el\.scrollIntoView\(\{ behavior: "auto", block: "center" \}\);/);
});

// 30/12/2026, Loïc : « Tu peux améliorer les boutons de filtres ? Ils sont cachés derrière une barre ».
// Le panneau est une colonne à hauteur limitée : tout ce qui n'est pas la liste doit refuser d'être écrasé,
// sinon la rangée des filtres (qui défile en largeur) perdait sa hauteur et passait sous le trait.
test('panneau de notifications : en-tête, filtres et pied gardent leur hauteur quand la liste est longue', () => {
  const src = readFileSync(new URL('../src/components/notifications-bell.tsx', import.meta.url), 'utf8');
  assert.match(src, /<div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-border px-4 py-3">/);
  assert.match(src, /<div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b-2 border-border px-4 py-3">/);
  assert.match(src, /<div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t-2 border-border/);
  // Seule la liste se réduit et défile.
  assert.match(src, /<div className="flex-1 overflow-y-auto bg-ink-raised">/);
});
