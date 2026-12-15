import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dateDeTournage, lireDateTexte } from '../src/lib/media/date-tournage.ts';
import { suggererProfils, heureDeParis } from '../src/lib/casting-presentiel/suggestion-video.ts';
import { cheminBacValide, prefixeBac, cheminApercuBac } from '../src/lib/casting-presentiel/videos-bac-chemins.ts';

const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const SECONDES_1904_1970 = 2082844800;

function boite(type, corps) {
  const b = Buffer.alloc(8 + corps.length);
  b.writeUInt32BE(8 + corps.length, 0);
  b.write(type, 4, 'ascii');
  corps.copy(b, 8);
  return b;
}
function mvhd(date, version = 0) {
  const s = Math.floor(date.getTime() / 1000) + SECONDES_1904_1970;
  const corps = Buffer.alloc(version === 1 ? 32 : 20);
  corps.writeUInt8(version, 0);
  if (version === 1) corps.writeBigUInt64BE(BigInt(s), 4);
  else corps.writeUInt32BE(s, 4);
  return boite('mvhd', corps);
}
const fichier = (buf) => new Blob([buf]);
const tournage = new Date('2026-12-08T09:12:30Z'); // 10h12 à Paris

test('heure de tournage : sommaire au début (MP4), à la fin après la vidéo (MOV iPhone), version 64 bits', async () => {
  const ftyp = boite('ftyp', Buffer.from('qt  \0\0\0\0qt  '));
  const mdat = boite('mdat', Buffer.alloc(50000));
  const debut = await dateDeTournage(fichier(Buffer.concat([ftyp, boite('moov', mvhd(tournage)), mdat])));
  assert.equal(debut?.toISOString(), '2026-12-08T09:12:30.000Z');
  const fin = await dateDeTournage(fichier(Buffer.concat([ftyp, boite('wide', Buffer.alloc(0)), mdat, boite('moov', Buffer.concat([boite('udta', Buffer.alloc(12)), mvhd(tournage)]))])));
  assert.equal(fin?.toISOString(), '2026-12-08T09:12:30.000Z');
  const v1 = await dateDeTournage(fichier(Buffer.concat([ftyp, boite('moov', mvhd(tournage, 1))])));
  assert.equal(v1?.toISOString(), '2026-12-08T09:12:30.000Z');
});

test('heure de tournage : absente, nulle ou fichier abîmé → null (pas d’erreur)', async () => {
  assert.equal(await dateDeTournage(fichier(Buffer.from('pas une vidéo'))), null);
  assert.equal(await dateDeTournage(fichier(boite('moov', mvhd(new Date(-SECONDES_1904_1970 * 1000))))), null);
  assert.equal(await dateDeTournage(fichier(boite('mdat', Buffer.alloc(100)))), null);
});

// Métadonnées Apple : meta (hdlr mdta) + keys + ilst, comme l'écrit l'appareil photo de l'iPhone.
function metaApple(texte, { pleine = false } = {}) {
  const nom = Buffer.from('com.apple.quicktime.creationdate');
  const autre = Buffer.from('com.apple.quicktime.make');
  const cle = (n) => { const b = Buffer.alloc(8); b.writeUInt32BE(8 + n.length, 0); b.write('mdta', 4); return Buffer.concat([b, n]); };
  const keys = boite('keys', Buffer.concat([Buffer.from([0, 0, 0, 0, 0, 0, 0, 2]), cle(autre), cle(nom)]));
  const valeur = (rang, t) => {
    const data = boite('data', Buffer.concat([Buffer.from([0, 0, 0, 1, 0, 0, 0, 0]), Buffer.from(t)]));
    const b = Buffer.alloc(8); b.writeUInt32BE(8 + data.length, 0); b.writeUInt32BE(rang, 4);
    return Buffer.concat([b, data]);
  };
  const ilst = boite('ilst', Buffer.concat([valeur(1, 'Apple'), valeur(2, texte)]));
  const hdlr = boite('hdlr', Buffer.concat([Buffer.alloc(8), Buffer.from('mdta'), Buffer.alloc(13)]));
  return boite('meta', Buffer.concat([pleine ? Buffer.alloc(4) : Buffer.alloc(0), hdlr, keys, ilst]));
}
function day(texte) {
  const t = Buffer.from(texte); const e = Buffer.alloc(4); e.writeUInt16BE(t.length, 0);
  return boite('©day', Buffer.concat([e, t]));
}

test('heure de tournage (16/12) : la date Apple de la prise de vue passe avant la date du fichier (vidéo convertie à l’envoi)', async () => {
  const ftyp = boite('ftyp', Buffer.from('qt  \0\0\0\0qt  '));
  const maintenant = new Date();
  // Vidéo convertie par iOS au moment de l'envoi : mvhd = maintenant, la vraie heure est dans les métadonnées Apple.
  const convertie = await dateDeTournage(fichier(Buffer.concat([ftyp, boite('moov', Buffer.concat([mvhd(maintenant), metaApple('2026-12-08T10:12:30+0100')]))])));
  assert.equal(convertie?.toISOString(), '2026-12-08T09:12:30.000Z');
  // Même chose rangée sous udta (MP4, « meta » avec version/drapeaux), et ©day chez d'autres appareils.
  const udta = await dateDeTournage(fichier(boite('moov', Buffer.concat([mvhd(maintenant), boite('udta', metaApple('2026-12-08T10:12:30+01:00', { pleine: true }))]))));
  assert.equal(udta?.toISOString(), '2026-12-08T09:12:30.000Z');
  const avecDay = await dateDeTournage(fichier(boite('moov', Buffer.concat([mvhd(maintenant), boite('udta', day('2026-12-08T09:12:30Z'))]))));
  assert.equal(avecDay?.toISOString(), '2026-12-08T09:12:30.000Z');
  // Seulement une date de fichier « de maintenant » : c'est l'heure de l'envoi, pas du tournage → inconnue.
  assert.equal(await dateDeTournage(fichier(boite('moov', mvhd(maintenant)))), null);
});

test('heure de tournage (16/12) : vidéo HEVC convertie par Safari sans métadonnées → date de la prise de vue donnée par le navigateur', async () => {
  const maintenant = Date.now();
  const refaite = boite('moov', mvhd(new Date(maintenant)));
  // Safari (sélecteur Photos, réglage « Automatique ») : fichier refait, mais lastModified = date de la prise de vue.
  const convertie = await dateDeTournage(new File([refaite], 'IMG_0001.mov', { lastModified: tournage.getTime() }));
  assert.equal(convertie?.toISOString(), tournage.toISOString());
  // La date lue dans le fichier passe avant celle du navigateur.
  const avecApple = boite('moov', Buffer.concat([mvhd(new Date(maintenant)), metaApple('2026-12-08T10:12:30+0100')]));
  const autre = new Date('2026-12-09T15:00:00Z').getTime();
  assert.equal((await dateDeTournage(new File([avecApple], 'a.mov', { lastModified: autre })))?.toISOString(), '2026-12-08T09:12:30.000Z');
  // Un navigateur qui ne connaît pas la date met « maintenant » : ignorée → heure inconnue.
  assert.equal(await dateDeTournage(new File([refaite], 'b.mov', { lastModified: maintenant })), null);
  assert.equal(await dateDeTournage(new File([refaite], 'c.mov', { lastModified: new Date('1999-01-01').getTime() })), null);
});

test('heure de tournage : lecture des dates écrites en texte', () => {
  assert.equal(lireDateTexte('2026-12-08T10:12:30+0100')?.toISOString(), '2026-12-08T09:12:30.000Z');
  assert.equal(lireDateTexte('2026-12-08T10:12:30-05:00')?.toISOString(), '2026-12-08T15:12:30.000Z');
  assert.equal(lireDateTexte('2026-12-08T09:12Z')?.toISOString(), '2026-12-08T09:12:00.000Z');
  assert.equal(lireDateTexte('n’importe quoi'), null);
  assert.equal(lireDateTexte('1990-01-01T00:00:00Z'), null);
});

const profils = [
  { castingEntryId: 'a', nom: 'Victor BONNET', heureDebut: '10:00', heureFin: '10:30' },
  { castingEntryId: 'b', nom: 'Rayan FRANÇOIS', heureDebut: '10:00', heureFin: '10:30' },
  { castingEntryId: 'c', nom: 'Idriss MASSON', heureDebut: '10:30', heureFin: '11:00' },
  { castingEntryId: 'd', nom: 'Sans heure', heureDebut: null, heureFin: null },
];

test('suggestion : le créneau qui contient l’heure de tournage (heure de Paris)', () => {
  assert.deepEqual(heureDeParis('2026-12-18T09:12:30Z'), { jour: '2026-12-18', hm: '10:12' });
  const s = suggererProfils('2026-12-18T09:12:30Z', '2026-12-18', profils);
  assert.equal(s.raison, 'creneau');
  assert.equal(s.heure, '10h12');
  assert.deepEqual(s.profils.map((p) => p.nom), ['Victor BONNET', 'Rayan FRANÇOIS']);
  // 10h30 pile : créneau suivant.
  assert.deepEqual(suggererProfils('2026-12-18T09:30:00Z', '2026-12-18', profils).profils.map((p) => p.castingEntryId), ['c']);
});

test('suggestion : créneau le plus proche dans la marge, sinon rien ; autre jour ; heure inconnue', () => {
  const proche = suggererProfils('2026-12-18T10:10:00Z', '2026-12-18', profils); // 11h10, 10 min après 11h00
  assert.equal(proche.raison, 'proche');
  assert.deepEqual(proche.profils.map((p) => p.castingEntryId), ['c']);
  assert.equal(suggererProfils('2026-12-18T13:00:00Z', '2026-12-18', profils).raison, 'aucun');
  assert.equal(suggererProfils('2026-12-17T09:12:00Z', '2026-12-18', profils).raison, 'autre-jour');
  assert.equal(suggererProfils(null, '2026-12-18', profils).raison, 'inconnue');
});

test('bac : chemins limités au dossier de la journée, rangement au format des vidéos de carte', () => {
  const j = '11111111-1111-1111-1111-111111111111';
  assert.ok(cheminBacValide(`${prefixeBac(j)}22222222-2222-2222-2222-222222222222.mp4`, j));
  assert.ok(!cheminBacValide(`${prefixeBac(j)}../autre.mp4`, j));
  assert.ok(!cheminBacValide(`33333333-3333-3333-3333-333333333333/22222222-2222-2222-2222-222222222222.mp4`, j));
  const actions = lire('../src/lib/casting-presentiel/videos-bac.ts');
  assert.match(actions, /`\$\{entry\.figurant_id\}\/\$\{entry\.id\}-video-\$\{crypto\.randomUUID\(\)\}\.mp4`/);
  assert.match(actions, /entry\.projet_id !== video\.projet_id/, 'jamais dans un autre projet');
  assert.match(actions, /checkProjetAccess/);
  const migration = lire('../supabase/migrations/20261210000001_presentiel_videos_bac.sql');
  assert.match(migration, /enable row level security/);
  // Bac dans un stockage privé à part : « casting-videos » n'accepte que des fichiers rangés sous l'id d'un profil (RGPD).
  assert.match(migration, /'casting-presentiel-bac', 'casting-presentiel-bac', false/);
  assert.match(actions, /destinationBucket: BUCKET_CASTING/);
  const contenu = lire('../src/components/casting-presentiel/journee-contenu.tsx');
  assert.match(contenu, /<BacVideos journeeId=\{journee\.id\}/);
});

test('bac (16/12) : image d’aperçu à côté de la vidéo, effacée au rangement et à la suppression', () => {
  const j = '11111111-1111-1111-1111-111111111111';
  const video = `${prefixeBac(j)}22222222-2222-2222-2222-222222222222.mp4`;
  assert.equal(cheminApercuBac(video), `${prefixeBac(j)}22222222-2222-2222-2222-222222222222.jpg`);
  const actions = lire('../src/lib/casting-presentiel/videos-bac.ts');
  // L'envoi de l'image n'accepte qu'une vidéo du dossier de la journée, après contrôle d'accès au projet.
  const envoi = actions.slice(actions.indexOf('export async function creerEnvoiApercuBac'), actions.indexOf('export async function ajouterAuBac'));
  assert.match(envoi, /checkProjetAccess/);
  assert.match(envoi, /cheminBacValide\(videoPath, journeeId\)/);
  assert.match(envoi, /createSignedUploadUrl\(cheminApercuBac\(videoPath\)/);
  assert.match(actions, /remove\(\[cheminApercuBac\(video\.storage_path\)\]\)/, 'rangement : image retirée');
  assert.match(actions, /remove\(\[video\.storage_path, cheminApercuBac\(video\.storage_path\)\]\)/, 'suppression : vidéo + image');
});

test('bac (16/12) : « ↩ Annuler » ne reprend qu’une vidéo de la carte, dans le même projet', () => {
  const actions = lire('../src/lib/casting-presentiel/videos-bac.ts');
  const annuler = actions.slice(actions.indexOf('export async function remettreDansLeBac'));
  assert.match(annuler, /checkProjetAccess/);
  assert.match(annuler, /entry\.projet_id !== j\.projet_id/);
  // Jamais une selftape du profil : seulement les vidéos rangées dans CETTE carte (chemin « figurant/entrée-video-… »).
  assert.match(annuler, /startsWith\(`\$\{entry\.figurant_id\}\/\$\{entry\.id\}-video-`\)/);
  assert.match(annuler, /destinationBucket: BUCKET_BAC/);
  // Si la carte n'a pas pu être mise à jour, le fichier revient à sa place.
  assert.match(annuler, /move\(retour, params\.path, \{ destinationBucket: BUCKET_CASTING \}\)/);
});

test('bac (16/12) : glisser sur les gens de la journée, toucher sur téléphone, aperçu au lieu d’une vidéo noire', () => {
  const bac = lire('../src/components/casting-presentiel/bac-videos.tsx');
  assert.match(bac, /Les gens de la journée/);
  assert.match(bac, /onDragStart=/);
  assert.match(bac, /onDrop=/);
  // Sur téléphone (pas de glisser) : toucher la vidéo puis la personne ; l'état choisi est écrit, pas seulement coloré.
  assert.match(bac, /aria-pressed=\{estChoisie\}/);
  assert.match(bac, /✓ Cochée/);
  assert.match(bac, /⭐ Créneau de la vidéo/);
  assert.match(bac, /Lâche ici pour ranger/);
  // Plus de <video preload="metadata"> en vignette (noire sur iPhone) : une image tirée de la vidéo.
  assert.doesNotMatch(bac, /preload="metadata"/);
  assert.match(bac, /imageDeVideo\(/);
  assert.match(bac, /↩ Annuler/);
  assert.match(bac, /useConfirmation/);
  assert.doesNotMatch(bac, /window\.confirm|[^.\w]confirm\(/);
  const contenu = lire('../src/components/casting-presentiel/journee-contenu.tsx');
  assert.match(contenu, /cheminApercuBac/);
  assert.match(contenu, /videosRangees:/);
});

test('bac (16/12) : plusieurs vidéos cochées partent chez la même personne, et « ↩ Annuler » les remet toutes', () => {
  const bac = lire('../src/components/casting-presentiel/bac-videos.tsx');
  assert.match(bac, /useState<string\[\]>\(\[\]\)/, 'sélection multiple');
  assert.match(bac, /Tout cocher/);
  assert.match(bac, /Tout décocher/);
  // Glisser une vidéo cochée emporte tout le lot.
  assert.match(bac, /const lot = estChoisie \? choisies : \[v\.id\]/);
  assert.match(bac, /ranger\(parIds\(choisies\), p\)/);
  assert.match(bac, /ranger\(\s*parIds\(\s*e\.dataTransfer\.getData\(TYPE_GLISSE\)\.split\(","\),?\s*\),\s*p,?\s*\)/);
  // Annuler défait tout le lot, vidéo par vidéo.
  assert.match(bac, /useState<Rangement\[\] \| null>/);
  assert.match(bac, /for \(const d of lot\)/);
});

test('bac (16/12) : le déroulant « Ranger chez… » reste, sur chaque vidéo et pour les vidéos cochées', () => {
  const bac = lire('../src/components/casting-presentiel/bac-videos.tsx');
  assert.match(bac, /import \{ Select \} from "@\/components\/ui\/field"/);
  assert.match(bac, /"Autre…"/);
  assert.match(bac, /Ranger les \$\{choisies\.length\} chez…/);
  assert.match(bac, /if \(p\) ranger\(lot, p\)/);
});
