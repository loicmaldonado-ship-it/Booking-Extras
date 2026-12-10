import test from 'node:test';
import assert from 'node:assert/strict';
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
