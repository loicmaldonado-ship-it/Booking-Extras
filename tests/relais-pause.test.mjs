// Relais de textos du Mac : pause automatique quand Messages ne répond plus. On lance le VRAI script relais.sh avec un
// faux curl (le site), un faux osascript (Messages qui échoue puis se remet à marcher) et une pause de 1 seconde.
// macOS seulement : le relais s'appuie sur osascript et plutil.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, chmodSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const sousMac = process.platform === 'darwin';

function monter({ echecsAvantReprise }) {
  const racine = mkdtempSync(path.join(tmpdir(), 'relais-test-'));
  const dossier = path.join(racine, 'relais'); const bin = path.join(racine, 'bin');
  for (const d of [dossier, bin]) mkdirSync(d);
  writeFileSync(path.join(dossier, 'config'), 'SITE="http://site.test"\nCLE="cle-de-test-0123456789"\nMODE="sms-seul"\nDELAI_MIN=0\nDELAI_MAX=0\nTEST=""\n');
  writeFileSync(path.join(dossier, 'envoyer.applescript'), '-- faux\n');
  const journalSite = path.join(racine, 'site.log');
  const compteurTextos = path.join(racine, 'textos.n'); writeFileSync(compteurTextos, '0');
  const compteurEnvois = path.join(racine, 'envois.n'); writeFileSync(compteurEnvois, '0');
  // Faux site : 8 textos, un par appel à « suivants » ; tout le reste est consigné.
  writeFileSync(path.join(bin, 'curl'), `#!/bin/bash
url=""; sortie=""; data=""
while [ $# -gt 0 ]; do case "$1" in -o) sortie="$2"; shift 2;; --data) data="$2"; shift 2;; http*) url="$1"; shift;; *) shift;; esac; done
case "$url" in
  */suivants)
    n=$(( $(cat "${compteurTextos}") + 1 )); echo $n > "${compteurTextos}"
    if [ $n -le 8 ]; then echo "{\\"textos\\":[{\\"id\\":\\"t$n\\",\\"telephone\\":\\"+3360000000$n\\",\\"message\\":\\"Bonjour $n\\",\\"destinataire\\":\\"X\\"}]}" > "$sortie"; else echo '{"textos":[]}' > "$sortie"; fi
    echo "suivants t$n" >> "${journalSite}" ;;
  *) echo "\${url##*/} $data" >> "${journalSite}" ;;
esac
exit 0
`);
  // Faux Messages : l'envoi échoue pour les N premiers appels, puis réussit. Le reste (fabrication du JSON) est le vrai osascript.
  // Fermer Messages, redémarrer imagent et rouvrir Messages sont aussi simulés : consignés, jamais exécutés pour de vrai.
  const commandes = path.join(racine, 'commandes.log');
  for (const c of ['killall', 'open']) { writeFileSync(path.join(bin, c), `#!/bin/bash\necho "${c} $*" >> "${commandes}"\n`); chmodSync(path.join(bin, c), 0o755); }
  writeFileSync(path.join(bin, 'osascript'), `#!/bin/bash
case "$*" in
  *'to quit'*) echo "quit Messages" >> "${commandes}"; exit 0 ;;
  *envoyer.applescript*)
    n=$(( $(cat "${compteurEnvois}") + 1 )); echo $n > "${compteurEnvois}"
    if [ $n -le ${echecsAvantReprise} ]; then echo "Messages ne répond pas" >&2; exit 1; fi
    echo ok; exit 0 ;;
  *) exec /usr/bin/osascript "$@" ;;
esac
`);
  chmodSync(path.join(bin, 'curl'), 0o755); chmodSync(path.join(bin, 'osascript'), 0o755);
  return { racine, dossier, bin, journalSite, commandes };
}

async function lancer({ echecsAvantReprise, delaiMs, remise = null }) {
  const m = monter({ echecsAvantReprise });
  const script = path.resolve('public/relais-textos/relais.sh');
  const sortie = [];
  const fils = spawn('/bin/bash', [script], {
    env: { ...process.env, PATH: `${m.bin}:${process.env.PATH}`, BOOKING_RELAIS_DOSSIER: m.dossier, BOOKING_PAUSE_SECONDES: '1', BOOKING_SEUIL_PAUSE: '3', BOOKING_CHAT_DB: path.join(m.racine, 'absent.db'), ...(remise ?? { BOOKING_SANS_REMISE: '1' }) },
  });
  fils.stdout.on('data', (d) => sortie.push(String(d)));
  fils.stderr.on('data', (d) => sortie.push(String(d)));
  await new Promise((r) => setTimeout(r, delaiMs));
  fils.kill('SIGKILL');
  const site = existsSync(m.journalSite) ? readFileSync(m.journalSite, 'utf8').split('\n').filter(Boolean) : [];
  const commandes = existsSync(m.commandes) ? readFileSync(m.commandes, 'utf8').split('\n').filter(Boolean) : [];
  return { site, journal: sortie.join(''), commandes };
}

test('3 échecs de suite : pause signalée au site, puis un seul texto d\'essai à chaque reprise ; la file n\'est pas vidée', { skip: !sousMac, timeout: 60000 }, async () => {
  // Messages échoue pour les 5 premiers envois puis remarche : t1-t3 → pause ; t4 (essai) → pause ; t5 (essai) → pause ; t6 → reprise.
  const { site, journal } = await lancer({ echecsAvantReprise: 5, delaiMs: 9000 });
  const resultats = site.filter((l) => l.startsWith('resultat'));
  const etats = site.filter((l) => l.startsWith('etat'));

  assert.equal(resultats.filter((l) => /"ok":false/.test(l)).length, 5, 'les 5 premiers envois sont en échec :\n' + site.join('\n'));
  assert.ok(resultats.filter((l) => /"ok":true/.test(l)).length >= 3, 'puis les suivants partent normalement');
  // État : démarrage (pas en pause), 3 mises en pause, 1 reprise.
  assert.deepEqual(etats.map((l) => /"pause":true/.test(l)), [false, true, true, true, false]);
  assert.match(etats[1], /3 envois de suite en échec/);
  assert.match(journal, /Pause automatique/);
  assert.match(journal, /Messages répond de nouveau : reprise/);

  // Pendant la pause, le relais ne puise PAS dans la file : entre une mise en pause et la demande suivante, il se passe
  // l'attente. Surtout, chaque texto est demandé seulement quand on veut vraiment l'envoyer (jamais plus de textos
  // tirés que d'envois tentés).
  const demandes = site.filter((l) => l.startsWith('suivants')).length;
  assert.ok(demandes <= resultats.length + 1, `${demandes} textos demandés pour ${resultats.length} résultats`);
});

test('quelques échecs isolés (moins de 3 de suite) : aucune pause', { skip: !sousMac, timeout: 30000 }, async () => {
  // Les 2 premiers envois échouent, le 3e réussit : le compteur repart de zéro, jamais de pause.
  const { site, journal } = await lancer({ echecsAvantReprise: 2, delaiMs: 5000 });
  const etats = site.filter((l) => l.startsWith('etat'));
  assert.deepEqual(etats.map((l) => /"pause":true/.test(l)), [false], 'seul l\'état de démarrage est signalé');
  assert.doesNotMatch(journal, /Pause automatique/);
  const resultats = site.filter((l) => l.startsWith('resultat'));
  assert.equal(resultats.filter((l) => /"ok":false/.test(l)).length, 2);
  assert.ok(resultats.filter((l) => /"ok":true/.test(l)).length >= 5);
});

const SCHEMA_CHATDB = 'CREATE TABLE handle (ROWID INTEGER PRIMARY KEY, id TEXT); CREATE TABLE message (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, handle_id INTEGER, is_from_me INTEGER, service TEXT, error INTEGER DEFAULT 0, is_sent INTEGER DEFAULT 0, is_delivered INTEGER DEFAULT 0, date INTEGER DEFAULT 0, text TEXT, guid TEXT);';

// Relais avec une fausse base chat.db : 3 numéros inconnus de Messages. Faux Messages : chaque envoi ajoute une ligne
// « partie » ; l'iMessage du 1er numéro n'est jamais « Distribué », tout le reste l'est.
async function lancerAvecChatdb({ delaiMs, env = {} }) {
  const m = monter({ echecsAvantReprise: 0 });
  const base = path.join(m.racine, 'chat.db');
  const sql = (req) => spawnSync('sqlite3', [base, req]);
  sql(SCHEMA_CHATDB);
  for (const n of [1, 2, 3]) sql(`INSERT INTO handle (id) VALUES ('+3360000000${n}');`);
  writeFileSync(path.join(m.dossier, 'config'), 'SITE="http://site.test"\nCLE="cle-de-test-0123456789"\nMODE="sms"\nDELAI_MIN=0\nDELAI_MAX=0\nTEST=""\n');
  const envois = path.join(m.racine, 'envois.log');
  writeFileSync(envois, '');
  writeFileSync(path.join(m.bin, 'osascript'), `#!/bin/bash
case "$*" in
  *envoyer.applescript*)
    tel="$2"; mode="$4"; echo "$tel $mode" >> "${envois}"
    h=$(sqlite3 "${base}" "SELECT ROWID FROM handle WHERE id='$tel'")
    if [ "$mode" = "imessage-seul" ]; then service=iMessage; else service=SMS; fi
    if [ "$tel" = "+33600000001" ] && [ "$service" = "iMessage" ]; then livre=0; else livre=1; fi
    sqlite3 "${base}" "INSERT INTO message (handle_id, is_from_me, service, error, is_sent, is_delivered, date) VALUES ($h, 1, '$service', 0, 1, $livre, (strftime('%s','now') - 978307200) * 1000000000)"
    echo ok; exit 0 ;;
  *) exec /usr/bin/osascript "$@" ;;
esac
`);
  chmodSync(path.join(m.bin, 'osascript'), 0o755);
  const sortie = [];
  const fils = spawn('/bin/bash', [path.resolve('public/relais-textos/relais.sh')], {
    env: { ...process.env, PATH: `${m.bin}:${process.env.PATH}`, BOOKING_RELAIS_DOSSIER: m.dossier, BOOKING_PAUSE_SECONDES: '1', BOOKING_SEUIL_PAUSE: '3', BOOKING_CHAT_DB: base, BOOKING_SANS_REMISE: '1', BOOKING_ATTENTE_DISTRIBUE: '2', ...env },
  });
  fils.stdout.on('data', (d) => sortie.push(String(d))); fils.stderr.on('data', (d) => sortie.push(String(d)));
  await new Promise((r) => setTimeout(r, delaiMs));
  fils.kill('SIGKILL');
  return {
    journal: sortie.join(''),
    parNumero: readFileSync(envois, 'utf8').split('\n').filter(Boolean),
    resultats: readFileSync(m.journalSite, 'utf8').split('\n').filter((l) => l.startsWith('resultat')),
  };
}

// Par défaut (06/12/2026) : tout en SMS, iMessage jamais essayé — un iMessage peut être « Distribué » sur un vieil
// appareil lié au numéro sans que la personne le reçoive.
test('par défaut : chaque texto part directement en SMS, jamais en iMessage', { skip: !sousMac, timeout: 60000 }, async () => {
  const { journal, parNumero, resultats } = await lancerAvecChatdb({ delaiMs: 12000 });
  assert.ok(parNumero.length >= 2, journal);
  assert.ok(parNumero.every((l) => l.endsWith(' sms-seul')), parNumero.join('\n'));
  assert.match(resultats[0], /"id":"t1".*"ok":true/, resultats[0]);
});

// IMESSAGE=1 (ancien fonctionnement) : iMessage « envoyé » mais jamais « Distribué » → renvoyé en SMS ; un iMessage
// distribué ne part qu'une fois.
test('IMESSAGE=1 : iMessage jamais « Distribué » renvoyé en SMS ; iMessage distribué : un seul envoi', { skip: !sousMac, timeout: 60000 }, async () => {
  const { journal, parNumero, resultats } = await lancerAvecChatdb({ delaiMs: 30000, env: { BOOKING_IMESSAGE: '1' } });
  assert.deepEqual(parNumero.filter((l) => l.startsWith('+33600000001')), ['+33600000001 imessage-seul', '+33600000001 sms-seul'], journal);
  assert.deepEqual(parNumero.filter((l) => l.startsWith('+33600000002')), ['+33600000002 imessage-seul'], journal);
  assert.match(journal, /jamais « Distribué » pour \+33600000001/);
  assert.match(resultats[0], /"id":"t1".*"ok":true/, resultats[0]);
});

// SMS « Non distribué » : le Mac se trompe parfois (l'iPhone répond trop tard alors que le SMS est parti). Un renvoi
// automatique enverrait le texto en double : un seul essai, signalé « à vérifier ». Faux Messages : chaque envoi
// ajoute une ligne « erreur 4 » dans une fausse base chat.db.
test('SMS « Non distribué » : un seul envoi (pas de doublon), signalé « à vérifier », le suivant passe', { skip: !sousMac, timeout: 60000 }, async () => {
  const m = monter({ echecsAvantReprise: 0 });
  const base = path.join(m.racine, 'chat.db');
  const sql = (req) => spawnSync('sqlite3', [base, req]);
  sql(SCHEMA_CHATDB);
  // Les deux premiers numéros sont connus « sans iMessage » (dernier message reçu en SMS) : le relais passe direct au SMS.
  for (const n of [1, 2, 3]) sql(`INSERT INTO handle (id) VALUES ('+3360000000${n}'); INSERT INTO message (handle_id, is_from_me, service, date) VALUES (${n}, 0, 'SMS', (strftime('%s','now') - 978307200) * 1000000000);`);
  writeFileSync(path.join(m.dossier, 'config'), 'SITE="http://site.test"\nCLE="cle-de-test-0123456789"\nMODE="sms"\nDELAI_MIN=0\nDELAI_MAX=0\nTEST=""\n');
  const envois = path.join(m.racine, 'envois.log');
  // Faux Messages : le 1er numéro finit « Non distribué » (erreur 4), les autres partent bien.
  writeFileSync(path.join(m.bin, 'osascript'), `#!/bin/bash
case "$*" in
  *envoyer.applescript*)
    tel="$2"; echo "$tel" >> "${envois}"
    h=$(sqlite3 "${base}" "SELECT ROWID FROM handle WHERE id='$tel'")
    if [ "$tel" = "+33600000001" ]; then err=4; sent=0; else err=0; sent=1; fi
    sqlite3 "${base}" "INSERT INTO message (handle_id, is_from_me, service, error, is_sent, date) VALUES ($h, 1, 'SMS', $err, $sent, 0)"
    echo ok; exit 0 ;;
  *) exec /usr/bin/osascript "$@" ;;
esac
`);
  chmodSync(path.join(m.bin, 'osascript'), 0o755);
  const sortie = [];
  const fils = spawn('/bin/bash', [path.resolve('public/relais-textos/relais.sh')], {
    env: { ...process.env, PATH: `${m.bin}:${process.env.PATH}`, BOOKING_RELAIS_DOSSIER: m.dossier, BOOKING_PAUSE_SECONDES: '1', BOOKING_SEUIL_PAUSE: '3', BOOKING_CHAT_DB: base, BOOKING_SANS_REMISE: '1' },
  });
  fils.stdout.on('data', (d) => sortie.push(String(d))); fils.stderr.on('data', (d) => sortie.push(String(d)));
  await new Promise((r) => setTimeout(r, 22000));
  fils.kill('SIGKILL');
  const site = readFileSync(m.journalSite, 'utf8').split('\n').filter(Boolean);
  const resultats = site.filter((l) => l.startsWith('resultat'));
  const parNumero = readFileSync(envois, 'utf8').split('\n').filter(Boolean);
  assert.equal(parNumero.filter((t) => t === '+33600000001').length, 1, 'le numéro « Non distribué » n\'est envoyé qu\'une fois :\n' + parNumero.join('\n'));
  assert.match(resultats[0], /"id":"t1".*"ok":false.*À vérifier/, resultats[0]);
  assert.match(resultats[1], /"id":"t2".*"ok":true/, 'le texto suivant passe : ' + resultats[1]);
});

// Remise à zéro après un envoi en masse. Messages, imagent et open sont de faux programmes qui consignent leur appel.
const REMISE_RAPIDE = { BOOKING_REMISE_ATTENTE: '1' };

test('envoi en masse (8 textos ≥ seuil) : à la fin, Messages est fermé, imagent redémarré, Messages rouvert — une seule fois', { skip: !sousMac, timeout: 60000 }, async () => {
  const { commandes, journal } = await lancer({ echecsAvantReprise: 0, delaiMs: 11000, remise: { ...REMISE_RAPIDE, BOOKING_SEUIL_MASSE: '5' } });
  assert.deepEqual(commandes, ['quit Messages', 'killall imagent', 'open -g -a Messages'], journal);
  assert.match(journal, /Remise à zéro de Messages \(fin d'un envoi en masse : 8 textos\)/);
  assert.match(journal, /Remise à zéro terminée/);
});

test('REMISE_IMAGENT=0 : Messages est fermé et rouvert, imagent n\'est pas touché', { skip: !sousMac, timeout: 60000 }, async () => {
  const { commandes } = await lancer({ echecsAvantReprise: 0, delaiMs: 9000, remise: { ...REMISE_RAPIDE, BOOKING_SEUIL_MASSE: '5', BOOKING_REMISE_IMAGENT: '0' } });
  assert.deepEqual(commandes, ['quit Messages', 'open -g -a Messages']);
});

test('petit envoi (sous le seuil) ou seuil à 0 : aucune remise à zéro', { skip: !sousMac, timeout: 60000 }, async () => {
  const petit = await lancer({ echecsAvantReprise: 0, delaiMs: 6000, remise: { ...REMISE_RAPIDE, BOOKING_SEUIL_MASSE: '100' } });
  assert.deepEqual(petit.commandes, []);
  const desactive = await lancer({ echecsAvantReprise: 0, delaiMs: 6000, remise: { ...REMISE_RAPIDE, BOOKING_SEUIL_MASSE: '0' } });
  assert.deepEqual(desactive.commandes, []);
});

test('fin d\'une pause automatique : remise à zéro avant le nouvel essai', { skip: !sousMac, timeout: 60000 }, async () => {
  const { commandes, journal } = await lancer({ echecsAvantReprise: 3, delaiMs: 9000, remise: { ...REMISE_RAPIDE, BOOKING_SEUIL_MASSE: '1000' } });
  assert.ok(commandes.includes('quit Messages'), 'Messages refermé à la fin de la pause :\n' + journal);
  assert.match(journal, /Remise à zéro de Messages \(fin de la pause\)/);
});
