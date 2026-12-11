import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FIL_GENERAL,
  grouperEnvois,
  lienNotification,
  quandCourt,
  sectionEnvoi,
  sectionNotification,
  texteEnvoi,
} from '../src/lib/equipe-fil/activite.ts';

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
  for (const action of ['lireFil', 'envoyerMessageEquipe', 'lireActivite']) {
    const corps = a.slice(a.indexOf(`export async function ${action}(`));
    const garde = corps.indexOf('if (!filPermis(ctx, cle))');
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

test('fenêtre d’équipe : en bas à droite, se déplie à l’arrivée d’un message, nouveautés écrites en toutes lettres', () => {
  const f = lire('src/components/equipe-fil/fenetre-equipe.tsx');
  assert.match(f, /print:hidden fixed bottom-4 right-4 z-30/);
  // Repliée seulement : dépliée, elle ne change pas de fil pendant qu'on écrit.
  assert.match(f, /if \(!vu\.ouverte\) \{\s*setChoix\(e\.dernier\.cle\);\s*setOnglet\("chat"\);\s*setOuverte\(true\);/);
  assert.match(f, /e\.dernier\.id !== derniers\.current\.annonce/);
  // Jamais la couleur seule (Mathieu) : le nombre de non-lus et « du nouveau » sont écrits.
  assert.match(f, /\{nonLus\} non lu\{nonLus > 1 \? "s" : ""\}/);
  assert.match(f, /activité : du nouveau/);
  // Onglet caché du navigateur : pas de relève.
  assert.match(f, /if \(document\.hidden\) return;/);
  // Entrée envoie, Maj + Entrée va à la ligne.
  assert.match(f, /e\.key === "Enter" && !e\.shiftKey/);
  assert.match(lire('src/components/app-shell.tsx'), /\{profile && <FenetreEquipe \/>\}/);
  assert.match(lire('src/app/aide/page.tsx'), /Fenêtre d&apos;équipe/);
});
