import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FIL_GENERAL,
  PIECE_MAX_OCTETS,
  REACTIONS,
  TYPES_PIECE,
  VOCAL_MAX_S,
  apercuMessage,
  basculerReactionLocale,
  cheminPieceValide,
  dureeCourte,
  typeSimple,
  estReaction,
  grouperEnvois,
  phraseSaisie,
  phraseVu,
  regrouperReactions,
  signatureFil,
  lienNotification,
  quandCourt,
  sectionEnvoi,
  sectionNotification,
  texteEnvoi,
} from '../src/lib/equipe-fil/activite.ts';

import {
  aujourdhuiParis,
  echeancePropre,
  echeanceTexte,
  filtrerRappels,
  memePage,
  nomDePage,
  nomDePageComplet,
  pageLienPropre,
} from '../src/lib/equipe-fil/rappels.ts';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// 11/12/2026, Loïc : « un chat interne de l'équipe et un système de tableau d'activité dans les sections Casting et
// Booking. Savoir qu'un tel a envoyé les mails, que Benjamin a envoyé sa self tape », en « petite fenêtre volante en
// bas à droite, qui se déplie quand il y a un message », avec un fil Général et un fil par projet.

const P = 'p1';
const mail = (id, figurant, minute, extra = {}) => ({
  id, figurant_id: figurant, categorie: 'convocation', sujet: 'Convocation du 14', envoye_par: 'alex', projet_id: P,
  created_at: new Date(Date.UTC(2026, 11, 11, 10, minute)).toISOString(), ...extra,
});

test('activité : un envoi à plusieurs personnes fait une seule ligne', () => {
  const g = grouperEnvois([mail('a', 'f1', 0), mail('b', 'f2', 1), mail('c', 'f3', 2)]);
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].figurantIds.sort(), ['f1', 'f2', 'f3']);
  // Heure affichée : celle du dernier mail parti.
  assert.equal(g[0].le, mail('c', 'f3', 2).created_at);
  assert.equal(texteEnvoi(g[0], 'Alex DURAND', null), 'Alex DURAND a envoyé une convocation « Convocation du 14 » à 3 personnes');
});

test('activité : envois distincts si la personne, la sorte, l’objet ou le moment diffèrent', () => {
  // Même modèle renvoyé une heure plus tard : deux lignes.
  assert.equal(grouperEnvois([mail('a', 'f1', 0), mail('b', 'f2', 59)]).length, 2);
  // Un envoi en plusieurs paquets (moins de dix minutes entre deux mails qui se suivent) : une ligne.
  assert.equal(grouperEnvois([mail('a', 'f1', 0), mail('b', 'f2', 8), mail('c', 'f3', 16)]).length, 1);
  assert.equal(grouperEnvois([mail('a', 'f1', 0), mail('b', 'f2', 1, { envoye_par: 'camille' })]).length, 2);
  assert.equal(grouperEnvois([mail('a', 'f1', 0), mail('b', 'f2', 1, { categorie: 'casting' })]).length, 2);
  assert.equal(grouperEnvois([mail('a', 'f1', 0), mail('b', 'f2', 1, { sujet: 'Autre objet' })]).length, 2);
  assert.equal(grouperEnvois([mail('a', 'f1', 0), mail('b', 'f2', 1, { projet_id: 'p2' })]).length, 2);
  // La même personne deux fois dans un envoi n'est comptée qu'une fois.
  assert.equal(grouperEnvois([mail('a', 'f1', 0), mail('b', 'f1', 1)])[0].figurantIds.length, 1);
});

test('activité : formulation d’un envoi à une seule personne, et sans auteur connu', () => {
  const [g] = grouperEnvois([mail('a', 'f1', 0, { categorie: 'casting', sujet: null })]);
  assert.equal(texteEnvoi(g, 'Camille MARTIN', 'Benjamin DUPONT'), 'Camille MARTIN a envoyé un message de casting à Benjamin DUPONT');
  // Profil que la personne connectée ne peut pas voir : jamais de nom.
  assert.equal(texteEnvoi(g, null, null), "Quelqu'un de l'équipe a envoyé un message de casting à 1 personne");
});

test('activité : chaque ligne est rangée côté Casting ou côté Booking', () => {
  assert.equal(sectionEnvoi('casting'), 'casting');
  assert.equal(sectionEnvoi('convocation'), 'booking');
  assert.equal(sectionEnvoi('essayage'), 'booking');
  assert.equal(sectionNotification('casting', '/casting'), 'casting');
  assert.equal(sectionNotification('candidature', '/candidatures?annonce_id=x'), 'booking');
  assert.equal(sectionNotification('reponse', null), 'booking');
  assert.equal(sectionNotification('partage', '/casting?role=x'), 'casting');
  assert.equal(sectionNotification('validation', '/bookings/documents?date=x'), 'booking');
});

test('activité : « a envoyé sa vidéo » mène à la carte du profil', () => {
  assert.equal(
    lienNotification({ type: 'casting', lien: '/casting', figurant_id: 'f1', projet_id: 'p1' }),
    '/casting/aller?profil=f1&projet=p1'
  );
  // Les autres liens restent ceux de la notification.
  assert.equal(lienNotification({ type: 'candidature', lien: '/candidatures?annonce_id=a', figurant_id: 'f1', projet_id: 'p1' }), '/candidatures?annonce_id=a');
  assert.equal(lienNotification({ type: 'casting', lien: '/casting', figurant_id: null, projet_id: 'p1' }), '/casting');
});

test('heure courte : aujourd’hui, hier, puis le jour', () => {
  const maintenant = new Date('2026-12-11T17:00:00Z');
  assert.equal(quandCourt('2026-12-11T13:02:00Z', maintenant), '14h02');
  assert.equal(quandCourt('2026-12-10T13:02:00Z', maintenant), 'hier 14h02');
  assert.match(quandCourt('2026-12-05T13:02:00Z', maintenant), /^sam\. 0?5\/12 14h02$/);
});

test('chat : tables réservées au serveur, un message appartient à un seul fil', () => {
  const sql = lire('supabase/migrations/20261211000020_equipe_chat.sql');
  assert.match(sql, /check \(\(equipe_id is null\) <> \(projet_id is null\)\)/);
  assert.match(sql, /check \(char_length\(btrim\(texte\)\) between 1 and 2000\)/);
  for (const table of ['equipe_messages', 'equipe_vues']) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security;`));
    assert.match(sql, new RegExp(`revoke all on public\\.${table} from anon, authenticated;`));
    assert.match(sql, new RegExp(`grant all on public\\.${table} to service_role;`));
  }
  // Aucune règle d'accès directe : tout passe par le serveur.
  assert.doesNotMatch(sql, /create policy/);
});

test('chat et activité : chaque action vérifie le fil demandé, aucune ne revalide de page', () => {
  const a = lire('src/lib/equipe-fil/actions.ts');
  assert.equal(FIL_GENERAL, 'general');
  // Un fil = « general » ou un projet des listes de la personne.
  assert.match(a, /return cle === FIL_GENERAL \|\| \(UUID\.test\(cle\) && ctx\.projets\.some\(\(p\) => p\.id === cle\)\);/);
  // Le repère « nouveau » du bouton Activité ne dit rien d'un projet que la personne ne voit pas.
  assert.match(a, /export async function activiteNouvelle\(cle: string, section: SectionActivite\): Promise<boolean> \{\s*const ctx = await contexte\(\);\s*if \(!ctx \|\| !filPermis\(ctx, cle\) \|\| !estSection\(section\)\) return false;/);
  for (const action of ['lireFil', 'envoyerMessageEquipe', 'lireActivite']) {
    const corps = a.slice(a.indexOf(`export async function ${action}(`));
    const garde = corps.indexOf('if (!filPermis(ctx, cle)');
    assert.ok(garde > 0 && garde < corps.indexOf('ctx.supabase.from(') + 2000 && garde < 400, `${action} vérifie le fil avant de lire`);
  }
  assert.match(a, /if \(propre\.length > TEXTE_MAX\)/);
  // Envoyer un message ne doit pas vider la mémoire de navigation des sections.
  assert.doesNotMatch(a, /revalidatePath|revalidateTag/);
  // Le nom du destinataire d'un envoi isolé est lu avec les droits de la personne connectée.
  assert.match(a, /\(await createServerSupabaseClient\(\)\)\.from\("figurants"\)\.select\("id, prenom, nom"\)\.in\("id", seuls\)/);
  // Ses propres envois ne comptent pas comme « du nouveau ».
  assert.match(a, /\.or\(`envoye_par\.is\.null,envoye_par\.neq\.\$\{profile\.id\}`\)/);
});

test('fenêtre d’équipe : en bas à droite, Discussion + Rappels, se déplie à l’arrivée d’un message, nouveautés écrites en toutes lettres', () => {
  const f = lire('src/components/equipe-fil/fenetre-equipe.tsx');
  assert.match(f, /bouton-equipe print:hidden fixed bottom-4 right-4 z-30/);
  // Repliée seulement : dépliée, elle ne change pas de fil pendant qu'on écrit.
  assert.match(f, /if \(!vu\.ouverte\) \{\s*setChoix\(e\.dernier\.cle\);\s*setOnglet\("chat"\);\s*setOuverte\(true\);/);
  assert.match(f, /e\.dernier\.id !== derniers\.current\.annonce/);
  // Jamais la couleur seule (Mathieu) : le nombre de non-lus et « du nouveau » sont écrits.
  assert.match(f, /\{nonLus\} non lu\{pluriel\(nonLus\)\}/);
  // L'activité n'est plus un onglet de la fenêtre volante : elle s'ouvre depuis le bandeau de titre des pages.
  assert.doesNotMatch(f, /lireActivite|Activité/);
  // Onglet caché du navigateur : pas de relève, sauf son activé — alors une par minute au plus, sans rien marquer lu.
  assert.match(f, /if \(!releveUtile\(\) \|\| Date\.now\(\) - dernierReleveCache\.current < RELEVE_CACHE_MS - 5_000\) return;/);
  assert.match(f, /releverEquipe\(vu\.ouverte && !cache \? \{ lire: vu\.onglet, cle: vu\.cle \} : null\)/);
  // 11/12/2026, Loïc : « les petites têtes de l'équipe à côté du prénom dans le chat ».
  const d = lire('src/components/equipe-fil/discussion-equipe.tsx');
  assert.match(d, /<AvatarPresence avatarUrl=\{m\.photo\} nom=\{m\.auteur\} email=\{null\} online=\{false\} size=\{24\} \/>/);
  assert.match(lire('src/lib/equipe-fil/actions.ts'), /photo: \(m\.auteur_id && photos\.get\(m\.auteur_id\)\) \|\| null/);
  // Entrée envoie, Maj + Entrée va à la ligne.
  assert.match(d, /e\.key === "Enter" && !e\.shiftKey/);
  assert.match(lire('src/components/app-shell.tsx'), /\{profile && <FenetreEquipe \/>\}/);
  assert.match(lire('src/app/aide/page.tsx'), /Fenêtre d&apos;équipe/);
});

// 13/12/2026, Loïc : « Améliore le chat équipe : voir les bulles quand quelqu'un écrit. La vitesse, là c'est saccadé
// quand on écrit. Liker et mettre des emojis au message. »

const msg = (id, extra = {}) => ({ id, auteurId: 'a', auteur: 'Alex DURAND', photo: null, texte: 'x', le: '2026-12-13T10:00:00Z', deMoi: false, reactions: [], piece: null, ...extra });

test('réactions : rangées par message dans l’ordre proposé, noms écrits, « Toi » en tête', () => {
  assert.deepEqual([...REACTIONS], ['👍', '❤️', '😂', '😮', '🙏', '✅']);
  assert.equal(estReaction('👍'), true);
  assert.equal(estReaction('💩'), false);
  assert.equal(estReaction(42), false);
  const noms = new Map([['alex', 'Alex DURAND'], ['cam', 'Camille MARTIN']]);
  const r = regrouperReactions(
    [
      { message_id: 'm1', profile_id: 'alex', emoji: '❤️' },
      { message_id: 'm1', profile_id: 'alex', emoji: '👍' },
      { message_id: 'm1', profile_id: 'moi', emoji: '👍' },
      { message_id: 'm2', profile_id: 'inconnu', emoji: '✅' },
    ],
    'moi',
    noms
  );
  assert.deepEqual(r.get('m1'), [
    { emoji: '👍', nb: 2, moi: true, qui: ['Toi', 'Alex DURAND'] },
    { emoji: '❤️', nb: 1, moi: false, qui: ['Alex DURAND'] },
  ]);
  assert.deepEqual(r.get('m2'), [{ emoji: '✅', nb: 1, moi: false, qui: ["Membre de l'équipe"] }]);
  assert.equal(r.get('m3'), undefined);
});

test('réactions : ma réaction se pose et se retire tout de suite à l’écran', () => {
  const depart = [msg('m1', { reactions: [{ emoji: '👍', nb: 1, moi: false, qui: ['Alex DURAND'] }] }), msg('m2')];
  const aussi = basculerReactionLocale(depart, 'm1', '👍');
  assert.deepEqual(aussi[0].reactions, [{ emoji: '👍', nb: 2, moi: true, qui: ['Toi', 'Alex DURAND'] }]);
  assert.equal(aussi[1], depart[1], 'les autres messages ne sont pas recréés');
  // La retirer rend l'état de départ ; retirer la seule réaction fait disparaître la pastille.
  assert.deepEqual(basculerReactionLocale(aussi, 'm1', '👍')[0].reactions, depart[0].reactions);
  const seule = basculerReactionLocale(depart, 'm2', '❤️');
  assert.deepEqual(seule[1].reactions, [{ emoji: '❤️', nb: 1, moi: true, qui: ['Toi'] }]);
  assert.deepEqual(basculerReactionLocale(seule, 'm2', '❤️')[1].reactions, []);
  assert.equal(depart[0].reactions[0].nb, 1, 'la liste de départ n’est pas modifiée');
});

test('fluidité : un relevé qui rapporte la même chose ne redessine rien', () => {
  const a = [msg('m1'), msg('m2', { reactions: [{ emoji: '👍', nb: 1, moi: true, qui: ['Toi'] }] })];
  const pareil = JSON.parse(JSON.stringify(a));
  assert.equal(signatureFil(a), signatureFil(pareil));
  assert.notEqual(signatureFil(a), signatureFil([...a, msg('m3')]));
  assert.notEqual(signatureFil(a), signatureFil(basculerReactionLocale(a, 'm2', '👍')));
  const f = lire('src/components/equipe-fil/fenetre-equipe.tsx');
  assert.match(f, /setMessages\(\(avant\) => \(signatureFil\(avant\) === signatureFil\(fil\.messages\) \? avant : fil\.messages\)\);/);
  // La zone de saisie a son propre état : taper ne redessine plus la fenêtre ni la liste (gardée par memo).
  assert.doesNotMatch(f, /setTexte|<textarea/);
  const d = lire('src/components/equipe-fil/discussion-equipe.tsx');
  assert.match(d, /export const ListeMessages = memo\(function ListeMessages\(/);
  assert.match(d, /export function SaisieMessage\(/);
  // La liste ne redescend que pour un nouveau message ou une saisie en cours, pas pour une réaction posée plus haut.
  assert.match(d, /\}, \[dernierId, saisie\]\);/);
});

test('envoi : le message s’affiche tout de suite, le fil revient dans la même réponse, jamais en double', () => {
  const f = lire('src/components/equipe-fil/fenetre-equipe.tsx');
  // Affiché avant tout appel au serveur ; un vocal ou une image est déposé d'abord, puis le message le désigne.
  assert.match(f, /setEnAttente\(\(liste\) => \[\.\.\.liste, provisoire\]\);\s+try \{/);
  assert.match(f, /const depot = piece \? await deposerPiece\(filEnvoi, piece\) : null;/);
  assert.match(f, /const res = await envoyerMessageEquipe\(filEnvoi, texte, depot \? \{ chemin: depot\.chemin, genre: depot\.genre, duree: piece\?\.duree \} : undefined\);/);
  assert.match(f, /!messages\.some\(\(m\) => m\.deMoi && m\.texte === p\.texte && \(m\.piece\?\.genre \?\? null\) === p\.genre && !p\.avant\.has\(m\.id\)\)/);
  assert.doesNotMatch(f, /lireFil\(/, 'plus de second aller-retour après l’envoi');
  const a = lire('src/lib/equipe-fil/actions.ts');
  assert.match(a, /export async function envoyerMessageEquipe\(\s+cle: string,\s+texte: string,\s+piece\?: \{ chemin: string; genre: GenrePiece; duree\?: number \}\s+\): Promise<\{ error\?: string; fil\?: FilLuEquipe \}>/);
  const d = lire('src/components/equipe-fil/discussion-equipe.tsx');
  // Échec : le texte revient dans la zone de saisie (sauf si la personne a déjà écrit autre chose).
  assert.match(d, /if \(!parti\) \{\s+setTexte\(\(actuel\) => \(actuel \? actuel : propre\)\);\s+if \(jointe\) setImage\(/);
  assert.match(d, /m\.enAttente \? "envoi…" : quandCourt\(m\.le\)/);
});

test('en train d’écrire : phrase en toutes lettres, signal espacé, hors de la file des actions serveur', () => {
  assert.equal(phraseSaisie([]), null);
  assert.equal(phraseSaisie(['Marie KERJEAN']), 'Marie KERJEAN écrit');
  assert.equal(phraseSaisie(['Marie KERJEAN', 'Jodie RICCOBONO']), 'Marie KERJEAN et Jodie RICCOBONO écrivent');
  assert.equal(phraseSaisie(['a', 'b', 'c']), '3 personnes écrivent');
  const d = lire('src/components/equipe-fil/discussion-equipe.tsx');
  assert.match(d, /if \(valeur\.trim\(\) && Date\.now\(\) - dernierSignal\.current > SAISIE_SIGNAL_MS\) \{/);
  assert.match(d, /import \{ signalerSaisie \} from "@\/lib\/releve-client";/);
  const route = lire('src/app/api/releve/route.ts');
  assert.match(route, /if \(corps\?\.quoi === "saisie"\)/);
  assert.match(route, /if \(corps\?\.quoi === "reaction"\)/);
  const a = lire('src/lib/equipe-fil/actions.ts');
  // On ne se voit pas soi-même écrire, et le signal s'efface à l'envoi.
  assert.match(a, /\.neq\("profile_id", ctx\.profile\.id\)\s+\.gte\("ecrit_at", new Date\(Date\.now\(\) - SAISIE_VISIBLE_MS\)\.toISOString\(\)\)/);
  assert.match(a, /await ctx\.supabase\.from\("equipe_saisie"\)\.delete\(\)\.eq\("profile_id", ctx\.profile\.id\);/);
  assert.match(a, /if \(!ctx \|\| typeof cle !== "string" \|\| !filPermis\(ctx, cle\)\) return \{ ok: false \};/);
});

test('réactions et saisie : accès au fil vérifié, tables réservées au serveur, jamais la couleur seule', () => {
  const a = lire('src/lib/equipe-fil/actions.ts');
  assert.match(a, /!UUID\.test\(messageId\) \|\| !estReaction\(emoji\)\) return \{ error: "Réaction invalide\." \};/);
  assert.match(a, /const permis = !!message && \(message\.projet_id \? filPermis\(ctx, message\.projet_id\) : message\.equipe_id === ctx\.equipeId\);/);
  const sql = lire('supabase/migrations/20261213000003_equipe_chat_vivant.sql');
  for (const table of ['equipe_reactions', 'equipe_saisie']) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security;`));
    assert.match(sql, new RegExp(`revoke all on public\\.${table} from anon, authenticated;`));
    assert.match(sql, new RegExp(`grant all on public\\.${table} to service_role;`));
  }
  assert.match(sql, /primary key \(message_id, profile_id, emoji\)/);
  assert.match(sql, /references public\.equipe_messages \(id\) on delete cascade/);
  assert.doesNotMatch(sql, /create policy/);
  const d = lire('src/components/equipe-fil/discussion-equipe.tsx');
  // Ma réaction : état dit aux lecteurs d'écran, contour épais, et les noms au survol.
  assert.match(d, /aria-pressed=\{r\.moi\}\s+title=\{r\.qui\.join\(", "\)\}/);
  assert.match(d, /r\.moi \? "border-2 border-text bg-coral text-ink"/);
  assert.match(d, /\{r\.emoji\} \{r\.nb\}/);
  // La bulle dit qui écrit ; les points animés sont décoratifs.
  assert.match(d, /\{saisie\}\s+<span className="points-envoi" aria-hidden="true">/);
});

// 13/12/2026, Loïc : « C'est possible de faire une possibilité de déposer des vocaux ? Envoyer des gifs ? »

test('pièces : seul le fichier préparé pour ce fil, cette personne et ce genre est accepté', () => {
  const moi = '00000000-0000-4000-8000-00000000c0c0';
  const autre = '00000000-0000-4000-8000-00000000a551';
  const id = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
  const dossier = 'projet-00000000-0000-4000-8000-0000000070e0';
  assert.equal(cheminPieceValide(`${dossier}/${moi}/${id}.m4a`, dossier, moi, 'vocal'), true);
  assert.equal(cheminPieceValide(`${dossier}/${moi}/${id}.gif`, dossier, moi, 'image'), true);
  // Un vocal annoncé comme image, le fichier d'un·e collègue, d'un autre fil, ou un chemin qui remonte : refusés.
  assert.equal(cheminPieceValide(`${dossier}/${moi}/${id}.m4a`, dossier, moi, 'image'), false);
  assert.equal(cheminPieceValide(`${dossier}/${autre}/${id}.gif`, dossier, moi, 'image'), false);
  assert.equal(cheminPieceValide(`equipe-${moi}/${moi}/${id}.gif`, dossier, moi, 'image'), false);
  assert.equal(cheminPieceValide(`${dossier}/${moi}/../${autre}/${id}.gif`, dossier, moi, 'image'), false);
  assert.equal(cheminPieceValide(`${dossier}/${moi}/${id}.exe`, dossier, moi, 'image'), false);
  assert.equal(cheminPieceValide(null, dossier, moi, 'image'), false);
});

test('pièces : types acceptés identiques à ceux de l’espace de stockage, tailles et durées bornées', () => {
  const sql = lire('supabase/migrations/20261213000004_equipe_chat_pieces.sql');
  const [, liste] = sql.match(/array\[([^\]]+)\]/);
  assert.deepEqual(liste.split(',').map((x) => x.trim().replace(/'/g, '')).sort(), Object.keys(TYPES_PIECE).sort());
  assert.match(sql, /values \(\s+'equipe-pieces', 'equipe-pieces', false, 10485760,/);
  assert.equal(PIECE_MAX_OCTETS, 10485760);
  assert.equal(VOCAL_MAX_S, 120);
  // Un message sans pièce a toujours besoin d'un texte ; pièce et genre vont ensemble.
  assert.match(sql, /check \(char_length\(texte\) <= 2000 and \(piece_chemin is not null or char_length\(btrim\(texte\)\) >= 1\)\)/);
  assert.match(sql, /check \(\(piece_chemin is null\) = \(piece_genre is null\)\)/);
  assert.doesNotMatch(sql, /create policy/);
  assert.equal(typeSimple('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(typeSimple(' Audio/MP4 '), 'audio/mp4');
  assert.equal(dureeCourte(7), '0:07');
  assert.equal(dureeCourte(92), '1:32');
  assert.equal(apercuMessage('  ', 'vocal'), '🎤 Message vocal');
  assert.equal(apercuMessage('', 'image'), '🖼️ Image');
  assert.equal(apercuMessage('Regarde', 'image'), 'Regarde');
});

test('pièces : espace privé, lecture réservée aux personnes qui voient le fil, fichier jamais passé par le serveur du site', () => {
  const a = lire('src/lib/equipe-fil/actions.ts');
  // Préparer l'envoi et lire une pièce vérifient le fil ; l'envoi vérifie le chemin et la présence du fichier.
  assert.match(a, /export async function preparerPieceEquipe\([\s\S]{0,260}if \(typeof cle !== "string" \|\| !filPermis\(ctx, cle\)\) return \{ error: "Fil introuvable\." \};/);
  assert.match(a, /if \(!genre \|\| !cheminPieceValide\(piece\.chemin, dossierPieces\(ctx, cle\), ctx\.profile\.id, genre\)\) return \{ error: "Fichier non autorisé\." \};/);
  assert.match(a, /storage\.from\(BUCKET_PIECES_EQUIPE\)\.info\(piece\.chemin\)/);
  const lecture = a.slice(a.indexOf('export async function adressePieceEquipe('));
  assert.match(lecture.slice(0, 900), /const permis = message\.projet_id \? filPermis\(ctx, message\.projet_id\) : message\.equipe_id === ctx\.equipeId;\s+if \(!permis\) return null;/);
  assert.match(lecture.slice(0, 1100), /createSignedUrl\(message\.piece_chemin, 3600\)/);
  const route = lire('src/app/api/equipe/piece/[id]/route.ts');
  assert.match(route, /if \(!adresse\) return new Response\("Fichier introuvable\.", \{ status: 404/);
  assert.match(route, /"Cache-Control": "private, max-age=3000"/);
  // Le fil ne contient pas d'adresse signée : rien n'est signé à chaque relevé.
  assert.doesNotMatch(a.slice(a.indexOf('async function lireFilPermis('), a.indexOf('export async function lireFil(')), /createSignedUrl/);
  const envoi = lire('src/lib/equipe-fil/envoi-piece.ts');
  assert.match(envoi, /\.uploadToSignedUrl\(cible\.path, cible\.token, piece\.fichier, \{ contentType: type \}\)/);
  // MP4 d'abord : c'est le format que tous les navigateurs relisent, iPhone compris.
  assert.match(envoi, /for \(const type of \["audio\/mp4", "audio\/webm;codecs=opus", "audio\/webm", "audio\/ogg;codecs=opus"\]\)/);
});

test('vocal et image : boutons écrits en toutes lettres, enregistrement annoncé, micro relâché', () => {
  const d = lire('src/components/equipe-fil/discussion-equipe.tsx');
  assert.match(d, /🎤 Vocal\s+<\/button>/);
  assert.match(d, /🖼️ Image ou GIF\s+<\/button>/);
  assert.match(d, /🎤 Enregistrement en cours · \{dureeCourte\(vocal\)\}/);
  assert.match(d, /■ Arrêter et envoyer/);
  assert.match(d, /✕ Annuler/);
  assert.match(d, /if \(secondes >= VOCAL_MAX_S\) enregistreur\.current\?\.arreter\(true\);/);
  assert.match(d, /flux\.getTracks\(\)\.forEach\(\(piste\) => piste\.stop\(\)\);/);
  // Fenêtre repliée pendant un enregistrement : rien n'est envoyé.
  assert.match(d, /useEffect\(\(\) => \(\) => enregistreur\.current\?\.arreter\(false\), \[\]\);/);
  assert.match(d, /Micro refusé : autorise le micro pour ce site dans ton navigateur, puis réessaie\./);
  // Le son n'est demandé qu'à la lecture ; l'image se charge quand elle arrive à l'écran.
  assert.match(d, /<audio controls preload="none" src=\{`\/api\/equipe\/piece\/\$\{m\.id\}`\}/);
  assert.match(d, /loading="lazy"/);
  assert.match(d, /accept="image\/gif,image\/png,image\/jpeg,image\/webp"/);
});

// 11/12/2026, Loïc : « là-dedans il faudrait un système de rappel comme Rappels d'Apple. On ajoute des requêtes selon
// les pages et assigné à quelqu'un. »

const rappel = (id, extra = {}) => ({
  id, cle: 'p1', fil: 'Projet', texte: 'À faire', de: 'Alex', dePhoto: null, deMoi: false, pour: null, pourPhoto: null, pourMoi: false, echeance: null,
  pageLien: null, pageNom: null, le: '2026-12-11T10:00:00Z', fait: false, faitLe: null, faitPar: null, supprimable: false, ...extra,
});

test('rappels : la demande garde la page d’où elle a été écrite, jamais une adresse extérieure', () => {
  assert.equal(nomDePage('/'), 'Tableau de bord');
  assert.equal(nomDePage('/bookings/documents'), 'Bookings');
  assert.equal(nomDePage('/casting'), 'Casting');
  assert.equal(nomDePage('/castingue'), 'Page');
  assert.equal(nomDePageComplet('/casting', '  Projet de\n test '), 'Casting · Projet de test');
  assert.equal(nomDePageComplet('/casting', 'CASTING'), 'Casting');
  assert.equal(nomDePageComplet('/casting', null), 'Casting');
  assert.equal(pageLienPropre('/bookings/documents?date=2026-12-14'), '/bookings/documents?date=2026-12-14');
  assert.equal(pageLienPropre('https://ailleurs.example/x'), null);
  assert.equal(pageLienPropre('//ailleurs.example/x'), null);
  assert.equal(pageLienPropre('/\\ailleurs.example'), null);
  assert.equal(pageLienPropre('javascript:alert(1)'), null);
  assert.equal(pageLienPropre(42), null);
  // Adresse trop longue : la page est gardée, sans ses réglages.
  assert.equal(pageLienPropre(`/casting?x=${'a'.repeat(400)}`), '/casting');
  assert.equal(memePage('/casting?role=r1', '/casting'), true);
  assert.equal(memePage('/casting/apercu', '/casting'), false);
  assert.equal(memePage(null, '/casting'), false);
});

test('rappels : échéance en toutes lettres, retard écrit', () => {
  assert.equal(aujourdhuiParis(new Date('2026-12-11T23:30:00Z')), '2026-12-12');
  assert.deepEqual(echeanceTexte('2026-12-11', '2026-12-11'), { texte: "pour aujourd'hui", enRetard: false });
  assert.deepEqual(echeanceTexte('2026-12-12', '2026-12-11'), { texte: 'pour demain', enRetard: false });
  assert.deepEqual(echeanceTexte('2026-12-10', '2026-12-11'), { texte: "en retard (c'était pour hier)", enRetard: true });
  assert.equal(echeanceTexte('2026-12-05', '2026-12-11').enRetard, true);
  assert.match(echeanceTexte('2026-12-05', '2026-12-11').texte, /^en retard \(c'était pour le sam\. 0?5\/12\)$/);
  assert.match(echeanceTexte('2026-12-18', '2026-12-11').texte, /^pour le ven\. 18\/12$/);
  assert.equal(echeancePropre('2026-12-18'), '2026-12-18');
  assert.equal(echeancePropre('2026-02-30'), null);
  assert.equal(echeancePropre('18/12/2026'), null);
  assert.equal(echeancePropre(null), null);
});

test('rappels : « Pour moi » traverse les fils, les autres vues restent dans le fil ou la page ; échéances d’abord', () => {
  const tous = [
    rappel('a', { pourMoi: true, cle: 'p2', le: '2026-12-10T10:00:00Z' }),
    rappel('b', { pourMoi: true, echeance: '2026-12-20' }),
    rappel('c', { pourMoi: true, echeance: '2026-12-12', pageLien: '/casting?role=r' }),
    rappel('d', { pageLien: '/bookings' }),
    rappel('e', { pourMoi: true, fait: true, faitLe: '2026-12-11T12:00:00Z' }),
    rappel('f', { fait: true, faitLe: '2026-12-11T13:00:00Z', cle: 'p2' }),
  ];
  const ou = { cle: 'p1', pathname: '/casting' };
  assert.deepEqual(filtrerRappels(tous, 'moi', ou).map((r) => r.id), ['c', 'b', 'a']);
  assert.deepEqual(filtrerRappels(tous, 'fil', ou).map((r) => r.id), ['c', 'b', 'd']);
  assert.deepEqual(filtrerRappels(tous, 'page', ou).map((r) => r.id), ['c']);
  assert.deepEqual(filtrerRappels(tous, 'faits', ou).map((r) => r.id), ['e']);
});

test('rappels : table réservée au serveur, un rappel appartient à un seul fil, lien interne seulement', () => {
  const sql = lire('supabase/migrations/20261211000021_equipe_rappels.sql');
  assert.match(sql, /constraint equipe_rappels_un_seul_fil check \(\(equipe_id is null\) <> \(projet_id is null\)\)/);
  assert.match(sql, /page_lien like '\/%' and page_lien not like '\/\/%'/);
  assert.match(sql, /alter table public\.equipe_rappels enable row level security;/);
  assert.match(sql, /revoke all on public\.equipe_rappels from anon, authenticated;/);
  assert.match(sql, /grant all on public\.equipe_rappels to service_role;/);
  assert.doesNotMatch(sql, /create policy/);
});

test('rappels : chaque action vérifie le fil, la personne choisie doit en faire partie, suppression réservée', () => {
  const a = lire('src/lib/equipe-fil/actions.ts');
  for (const action of ['lireRappels', 'creerRappel']) {
    const corps = a.slice(a.indexOf(`export async function ${action}(`));
    const garde = corps.indexOf('if (!filPermis(ctx, cle))');
    assert.ok(garde > 0 && garde < 500, `${action} vérifie le fil avant tout`);
  }
  for (const action of ['cocherRappel', 'supprimerRappel']) {
    const corps = a.slice(a.indexOf(`export async function ${action}(`));
    const garde = corps.indexOf('const rappel = await rappelAccessible(ctx, id);');
    assert.ok(garde > 0 && garde < corps.indexOf('.from("equipe_rappels")'), `${action} vérifie le rappel avant d'écrire`);
  }
  assert.match(a, /return data && rappelPermis\(ctx, data\) \? data : null;/);
  assert.match(a, /r\.projet_id \? ctx\.projets\.some\(\(p\) => p\.id === r\.projet_id\) : r\.equipe_id === ctx\.equipeId/);
  assert.match(a, /if \(pour && !\(await membresDuFil\(ctx, cle\)\)\.some\(\(m\) => m\.id === pour\)\) return \{ error:/);
  assert.match(a, /rappel\.cree_par !== null && rappel\.cree_par !== ctx\.profile\.id && rappel\.assigne_a !== ctx\.profile\.id/);
  // Le nom de la personne qui coche est gardé.
  assert.match(a, /fait_at: new Date\(\)\.toISOString\(\), fait_par: ctx\.profile\.id/);
});

test('rappels : onglet de la fenêtre, dépliage quand une demande m’est confiée, tout est écrit', () => {
  const f = lire('src/components/equipe-fil/fenetre-equipe.tsx');
  assert.match(f, /✅ Rappels\{aFaire > 0 \? ` \(\$\{aFaire\}\)` : ""\}/);
  assert.match(f, /e\.rappelNouveau\.id !== derniers\.current\.rappelAnnonce/);
  assert.match(f, /setOnglet\("rappels"\);\s*setOuverte\(true\);/);
  assert.match(f, /\{aFaire\} rappel\{pluriel\(aFaire\)\} pour toi/);
  const r = lire('src/components/equipe-fil/rappels-equipe.tsx');
  assert.match(r, /role="checkbox"/);
  assert.match(r, /`Marquer comme fait : \$\{r\.texte\}`/);
  // Fait : coche + texte « ✓ Fait par … », pas seulement barré ou coloré. Retard : « ⚠️ en retard ».
  assert.match(r, /✓ Fait\{r\.faitPar \? ` par \$\{r\.faitPar\}` : ""\}/);
  assert.match(r, /quand\.enRetard \? "⚠️ " : "📅 "/);
  // Suppression en deux temps.
  assert.match(r, /Oui, supprimer/);
  // La page d'origine : adresse et réglages de la page où l'on se trouve.
  assert.match(r, /pageLien: rattacher \? `\$\{pathname\}\$\{window\.location\.search\}` : null/);
  // Sur écran étroit, le bouton replié laisse la place à la barre de sélection.
  assert.match(lire('src/app/globals.css'), /body:has\(\.barre-montee\) \.bouton-equipe \{ display: none; \}/);
  assert.match(lire('src/app/aide/page.tsx'), /＋ Nouvelle demande/);
  // Menus déroulants : ceux du site, jamais la liste native du navigateur.
  assert.doesNotMatch(f + r, /<select\b/);
  assert.match(f, /<SelectMenu/);
  assert.match(r, /<SelectMenu/);
});

// 11/12/2026, Loïc : « Activité de la page, on peut pas le mettre dans le bandeau avec le titre du haut de la page
// plutôt ? En fenêtre pop-up. »
test('activité : bouton du bandeau de titre (Casting, Bookings, journée) qui ouvre une fenêtre pop-up', () => {
  const b = lire('src/components/equipe-fil/bouton-activite.tsx');
  // 28/12/2026, Loïc : « un écran qui défile les actions, une fenêtre volante pour l'activité sur les pages booking et
  // casting » — la fenêtre pop-up est devenue une fenêtre volante, qui ne bloque pas la page.
  // Même jour : « Passe la fenêtre d'activité à droite et plus étroite » — à droite, 20rem, au-dessus du bouton Équipe
  // (qui reste cliquable) ; fenêtre d'équipe ouverte, elle se pousse à sa gauche au lieu de passer dessous.
  assert.doesNotMatch(b, /<Modale/);
  assert.match(b, /createPortal\(\s*<section\s+aria-label=\{`Activité du \$\{SECTIONS\[section\]\.nom\}`\}\s+className="fenetre-activite fenetre-entree print:hidden fixed bottom-\[4\.5rem\] right-3 z-40 [^"]*w-\[min\(20rem,calc\(100vw-1\.5rem\)\)\][^"]* sm:right-4"/);
  assert.doesNotMatch(b, /left-3|left-4/);
  assert.match(lire('src/components/equipe-fil/fenetre-equipe.tsx'), /aria-label="Fenêtre d'équipe"\s+className="fenetre-equipe fenetre-entree /);
  const cssActivite = lire('src/app/globals.css');
  assert.match(cssActivite, /body:has\(\.fenetre-equipe\) \.fenetre-activite \{ right: 28\.5rem; bottom: 1rem;/);
  assert.match(cssActivite, /@media \(max-width: 799px\) \{\s*body:has\(\.fenetre-equipe\) \.fenetre-activite \{ display: none; \}/);
  // Elle se relit toute seule (onglet à l'écran seulement), par une simple demande — jamais une action serveur.
  assert.match(b, /const RELEVE_MS = 20_000;/);
  assert.match(b, /if \(!document\.hidden\) void relever\(\);/);
  assert.doesNotMatch(b, /from "@\/lib\/equipe-fil\/actions"/);
  assert.match(lire('src/app/api/releve/route.ts'), /if \(corps\?\.quoi === "activite"\) \{[\s\S]{0,260}await lireActivite\(/);
  // Ce qui arrive pendant qu'elle est ouverte entre par le haut, avec « Nouveau » écrit (jamais la couleur seule).
  assert.match(b, /arrivees\.has\(l\.id\) && "ligne-arrivee"/);
  assert.match(b, /\{arrivees\.has\(l\.id\) && \(\s*<span[^>]*>Nouveau<\/span>/);
  // Elle se souvient d'être ouverte, par section : on la retrouve d'une journée ou d'une page à l'autre.
  assert.match(b, /window\.localStorage\.setItem\(memoire\(section\), "1"\)/);
  assert.match(b, /window\.localStorage\.removeItem\(memoire\(section\)\)/);
  // 19/12/2026 : « Nouveau » écrit dans une étiquette foncée (jamais la couleur seule).
  assert.match(b, /🕘 Activité\s*\{\/\*[^*]*\*\/\}\s*\{nouveau && <span[^>]*>Nouveau<\/span>\}/);
  // « Dans Booking on voit que Booking, pas le reste », « idem, activité de Casting que Casting » : une section, pas de
  // bouton pour voir l'autre ; le tri est fait par le serveur, et le repère « nouveau » est tenu par section.
  assert.doesNotMatch(b, /aria-pressed|"tout"/);
  assert.match(b, /await releverActivite\(projetId, section\)/);
  // Repère lu par une simple demande, hors de la file des actions serveur (vitesse, 12/12/2026).
  assert.match(b, /await releverActiviteNouvelle\(projetId, section\)/);
  assert.match(lire('src/app/api/releve/route.ts'), /await activiteNouvelle\(params\.get\("projet"\) \?\? "", \(params\.get\("section"\) \?\? ""\) as SectionActivite\)/);
  const a = lire('src/lib/equipe-fil/actions.ts');
  assert.match(a, /\]\.filter\(\(l\) => l\.section === section\)\.sort/);
  assert.match(a, /await marquerVu\(ctx, `activite:\$\{section\}:\$\{cle\}`\);/);
  assert.match(a, /section === "casting" \? envois\.eq\("categorie", "casting"\) : envois\.neq\("categorie", "casting"\)/);
  // « Voir → » mène à la carte ; la fenêtre, volante, reste ouverte.
  assert.match(b, /<Link\s+href=\{l\.lien\}\s+className=/);
  assert.match(lire('src/app/casting/page.tsx'), /<BoutonActivite projetId=\{currentProjetId\} section="casting" \/>/);
  assert.match(lire('src/components/bookings/entete-projet.tsx'), /\{voitBookings && <BoutonActivite projetId=\{projetId\} section="booking" \/>\}/);
  // La journée de tournage reprend le bandeau commun de Bookings (une seule page, 12/12/2026) : même bouton.
  assert.match(lire('src/app/bookings/documents/page.tsx'), /<EnteteProjet[\s\S]*?actif="journees"/);
  assert.match(lire('src/app/aide/page.tsx'), /Activité du projet/);
});

test('rappels : les petites têtes de la personne à qui c’est confié et de celle qui demande', () => {
  const r = lire('src/components/equipe-fil/rappels-equipe.tsx');
  assert.match(r, /\{r\.pour && <AvatarPresence avatarUrl=\{r\.pourPhoto\} nom=\{r\.pour\}/);
  assert.match(r, /<AvatarPresence avatarUrl=\{r\.dePhoto\} nom=\{r\.de\}/);
  const a = lire('src/lib/equipe-fil/actions.ts');
  assert.match(a, /pourPhoto: \(r\.assigne_a && photos\.get\(r\.assigne_a\)\) \|\| null/);
  assert.match(a, /dePhoto: \(r\.cree_par && photos\.get\(r\.cree_par\)\) \|\| null/);
});

test('vu par : phrase en toutes lettres, repère propre à l’équipe pour le fil Général, jamais soi-même', () => {
  assert.equal(phraseVu([]), 'Envoyé · pas encore vu');
  assert.equal(phraseVu(['Marie KERJEAN']), '✓ Vu par Marie KERJEAN');
  assert.equal(phraseVu(['Marie KERJEAN', 'Jodie RICCOBONO']), '✓ Vu par Marie KERJEAN et Jodie RICCOBONO');
  assert.equal(phraseVu(['a', 'b', 'c']), '✓ Vu par 3 personnes');
  const a = lire('src/lib/equipe-fil/actions.ts');
  // « chat:general » est le même mot pour toutes les équipes : le « Vu par » du fil Général lit un repère par équipe.
  assert.match(a, /const repereVu = \(ctx: Contexte, cle: string\) => \(cle === FIL_GENERAL \? `vu:equipe:\$\{ctx\.equipeId\}` : `chat:\$\{cle\}`\);/);
  assert.match(a, /if \(cle === `chat:\$\{FIL_GENERAL\}`\) lignes\.push\(/);
  // Seules les ouvertures postérieures à mon dernier message comptent, et jamais la mienne.
  assert.match(a, /\.eq\("cle", repereVu\(ctx, cle\)\)\s+\.neq\("profile_id", ctx\.profile\.id\)\s+\.gte\("vu_at", mien\.created_at\)/);
  const d = lire('src/components/equipe-fil/discussion-equipe.tsx');
  assert.match(d, /\{vuPar\?\.id === m\.id && \(/);
  // Réactions posées sur la bulle : à cheval sur son bord, sans hauteur quand il n'y en a aucune.
  assert.match(d, /"relative z-\[1\] -mt-2\.5 flex flex-wrap items-center gap-1 px-2"/);
  assert.match(d, /m\.reactions\.length === 0 && choixOuvert !== m\.id && "-mb-2\.5"/);
});
