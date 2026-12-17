import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ORDRE_COLONNES, colonnesPresentes, etatSelftape, attendSelftape, dateRappelParDefaut } from '../src/lib/casting/vue-globale.ts';
import { dateLimiteEffective, dateLimitePassee } from '../src/lib/casting/date-limite.ts';

const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('vue globale du casting (16/12) : une colonne par vrai statut, de gauche à droite, seulement ceux où il y a quelqu’un', () => {
  const statuts = ['proposé', 'envoyé', 'attente_selftape', 'creneau_propose', 'attente_reponse_booking', 'a_relancer', 'doit_rappeler', 'a_rappeler', 'attente_validation', 'valide', 'confirmé', 'indisponible', 'a_annuler', 'annulé', 'a_rebooker'];
  assert.deepEqual([...ORDRE_COLONNES].sort(), [...statuts].sort());
  assert.equal(ORDRE_COLONNES[0], 'proposé');
  assert.ok(ORDRE_COLONNES.indexOf('confirmé') < ORDRE_COLONNES.indexOf('indisponible'));
  assert.deepEqual(colonnesPresentes([{ statut: 'confirmé' }, { statut: 'proposé' }, { statut: 'proposé' }, { statut: 'envoyé' }]), ['proposé', 'envoyé', 'confirmé']);
  assert.equal(etatSelftape({ submitted_at: '2026-12-15T10:00:00Z', mode: 'selftape' }), 'recue');
  assert.equal(etatSelftape({ mode: 'selftape' }), 'pas_recue');
  assert.equal(etatSelftape({}), 'pas_recue');
  assert.equal(etatSelftape({ mode: 'presentiel' }), 'presentiel');
});

test('rappel de selftape : seulement les profils en selftape qui n’ont rien envoyé et ne sont ni validés ni écartés', () => {
  assert.equal(attendSelftape({ statut: 'proposé', mode: 'selftape' }), true);
  assert.equal(attendSelftape({ statut: 'attente_selftape' }), true);
  assert.equal(attendSelftape({ statut: 'a_relancer', mode: 'selftape' }), true);
  assert.equal(attendSelftape({ statut: 'proposé', mode: 'presentiel' }), false);
  assert.equal(attendSelftape({ statut: 'proposé', submitted_at: '2026-12-15T10:00:00Z' }), false);
  assert.equal(attendSelftape({ statut: 'valide' }), false);
  assert.equal(attendSelftape({ statut: 'indisponible' }), false);
});

test('date limite d’une personne : celle du rôle, ou la date repoussée par un rappel si elle est plus tardive', () => {
  assert.equal(dateLimiteEffective('2026-12-12', null), '2026-12-12');
  assert.equal(dateLimiteEffective('2026-12-12', '2026-12-18'), '2026-12-18');
  assert.equal(dateLimiteEffective('2026-12-20', '2026-12-18'), '2026-12-20');
  // Rôle sans date limite : ouvert pour tout le monde, une date personnelle ne ferme rien.
  assert.equal(dateLimiteEffective(null, '2026-12-18'), null);
  const le16 = new Date('2026-12-16T09:00:00Z');
  assert.equal(dateLimitePassee('2026-12-15', le16), true);
  assert.equal(dateLimitePassee('2026-12-16', le16), false);
  assert.equal(dateLimitePassee(null, le16), false);
  // Par défaut, le lien reste ouvert 3 jours après le rappel (ou jusqu'à la date du rôle si elle est plus tardive).
  assert.equal(dateRappelParDefaut('2026-12-12', '2026-12-16'), '2026-12-19');
  assert.equal(dateRappelParDefaut('2026-12-28', '2026-12-16'), '2026-12-28');
  assert.equal(dateRappelParDefaut(null, '2026-12-30'), '2027-01-02');
});

test('rappel de selftape : le lien rouvert pour la personne est respecté partout (page, actions, stockage, base)', () => {
  const migration = lire('../supabase/migrations/20261216000001_rappel_selftape.sql');
  assert.match(migration, /add column if not exists date_limite_perso date/);
  assert.match(migration, /add column if not exists rappel_selftape_le timestamptz/);
  assert.match(migration, /casting\.date_limite_perso>deadline then\s+deadline:=casting\.date_limite_perso/);
  assert.match(migration, /greatest\(role\.date_limite_envoi,coalesce\(entry\.date_limite_perso,role\.date_limite_envoi\)\)</);
  // Le reste des deux fonctions de dépôt est repris à l'identique (envoi déjà transmis toujours fermé).
  assert.match(migration, /casting\.submitted_at is not null/);
  const page = lire('../src/app/casting/upload/[token]/page.tsx');
  assert.match(page, /dateLimiteEffective\(entry\.casting_roles\?\.date_limite_envoi, entry\.date_limite_perso\)/);
  const actions = lire('../src/lib/casting/upload-actions.ts');
  assert.match(actions, /date_limite_perso, casting_roles\(/);
  assert.doesNotMatch(actions, /deadlinePassed\(entry\.casting_roles\)/);
});

test('rappel de selftape : lien rouvert avant l’envoi, {lien} obligatoire, étape de confirmation, rappel noté', () => {
  const action = lire('../src/lib/casting/rappel-actions.ts');
  assert.match(action, /checkProjetAccess\(role\.projet_id\)/);
  assert.match(action, /\{lien\}/);
  assert.ok(action.indexOf('date_limite_perso: dateLimite') < action.indexOf('recordCastingMessagesBulk(envois'), 'lien rouvert avant l’envoi');
  assert.match(action, /rappel_selftape_le: maintenant, rappels_selftape:/);
  assert.match(action, /attendSelftape\(e\)/);
  const client = lire('../src/components/casting/vue-globale-client.tsx');
  assert.match(client, /Confirmer l'envoi/);
  assert.match(client, /"ecrire" \| "confirmer" \| "fait"/);
  assert.match(client, /router\.refresh\(\)/);
  assert.match(client, /visibilityState === "visible"/);
});

test('vue globale : bouton dans l’en-tête du Casting, page qui lit tout le projet', () => {
  assert.match(lire('../src/app/casting/page.tsx'), /href="\/casting\/vue-globale"[\s\S]{0,80}📊 Vue globale/);
  const page = lire('../src/app/casting/vue-globale/page.tsx');
  assert.match(page, /fetchAll<Ligne>/);
  assert.match(page, /trierParNom/);
  assert.match(page, /horsEquipe/);
  // Un bloc par rôle, une ligne par personne avec son statut et l'état de sa selftape.
  assert.match(page, /<article className=/);
  assert.match(page, /castingStatutLabel\(p\.statut\)/);
  assert.match(page, /selftape pas reçue/);
});

test('fiche rapide (vue globale) : chargée au clic, droits vérifiés, lien réal, notes, statut et relance au même endroit', () => {
  const action = lire('../src/lib/casting/fiche-rapide.ts');
  assert.match(action, /^"use server";/);
  assert.match(action, /checkProjetAccess\(e\.projet_id\)/);
  // Une seule personne à la fois : les vidéos ne sont signées que pour la fiche ouverte.
  assert.match(action, /getCastingVideoUrlPairsByEntries\(\[\{ id: e\.id/);
  assert.match(action, /peutRelancer: attendSelftape\(e\) && !horsEquipe && joignable/);
  const fiche = lire('../src/components/casting/vue-globale-fiche.tsx');
  for (const f of ['basculerMediaReel', 'updateCastingEntryVisiblePartage', 'updateCastingEntryNotes', 'updateCastingEntryStatut']) {
    assert.match(fiche, new RegExp(`${f}\\(entryId`), f);
  }
  // La relance passe par la même fenêtre (avec confirmation) que dans l'en-tête du rôle, ouverte par-dessus la fiche.
  assert.match(fiche, /<RappelSelftape[\s\S]{0,200}superposee/);
  assert.match(lire('../src/app/casting/vue-globale/page.tsx'), /<LigneProfil\s+key=\{p\.id\}\s+entryId=\{p\.id\}/);
});

test('vue globale : recherche par nom de profil ou de rôle, sans accents ni majuscules, mot par mot', async () => {
  const { correspond, normaliser } = await import('../src/lib/casting/recherche.ts');
  assert.equal(normaliser('  Éléa  GRAVES '), 'elea graves');
  assert.equal(correspond('Camille VITESSE012', 'camille vit'), true);
  assert.equal(correspond('Doublure lumière', 'lumiere'), true);
  assert.equal(correspond('Camille VITESSE012', 'zzz'), false);
  assert.equal(correspond('n’importe quoi', ''), true);
  const page = lire('../src/app/casting/vue-globale/page.tsx');
  assert.match(page, /<RechercheVueGlobale index=\{roles\.map\(indexDe\)\} onglets=\{onglets\.map/);
  assert.match(page, /<SiTrouve key=\{role\.id\} index=\{\[indexDe\(role\)\]\}>/);
});

test('fiche rapide : ajout de vidéos et de photos avec les mêmes boutons que la carte du Casting', () => {
  const fiche = lire('../src/components/casting/vue-globale-fiche.tsx');
  assert.match(fiche, /<AddVideoButton key=\{entryId\} entryId=\{entryId\} onAjout=\{apresAjout\} \/>/);
  assert.match(fiche, /<AjoutPhotoLibre key=\{entryId\} entryId=\{entryId\} onAjout=\{apresAjout\} \/>/);
  const carte = lire('../src/components/casting/casting-entry-manage-card.tsx');
  assert.match(carte, /export function AddVideoButton\(/);
  assert.match(carte, /export function AjoutPhotoLibre\(/);
});

test('vue globale : mêmes onglets que le Casting (catégories + classeur), flèches d’un profil à l’autre dans le rôle', () => {
  const page = lire('../src/app/casting/vue-globale/page.tsx');
  assert.match(page, /getCastingOnglets\(projetId\)/);
  assert.match(page, /categorie: r\.categorie_cachet \?\? "role",\s*ongletId: r\.onglet_id/);
  assert.match(page, /<ListeRole\s+roleId=\{role\.id\}\s+personnes=\{profils\.map/);
  const onglets = lire('../src/components/casting/vue-globale-recherche.tsx');
  assert.match(onglets, /📥 Sans onglet/);
  assert.match(onglets, /🗂️ \$\{o\.nom\}/);
  assert.match(onglets, /👥 Tous/);
  assert.match(onglets, /CATEGORIES\.map\(pastille\)/);
  // La recherche cherche dans tous les onglets ; sans recherche, seul l'onglet ouvert est affiché.
  assert.match(onglets, /if \(normaliser\(f\.q\)\) return correspond\(r\.role, f\.q\)/);
  const fiche = lire('../src/components/casting/vue-globale-fiche.tsx');
  assert.match(fiche, /e\.key !== "ArrowLeft" && e\.key !== "ArrowRight"/);
  // Pas de saut de profil quand on écrit, ni sous une fenêtre ouverte par-dessus (le rappel).
  assert.match(fiche, /closest\('input, textarea, select, video/);
  assert.match(fiche, /fenetres\[fenetres\.length - 1\]\?\.contains\(repere\.current\)/);
  assert.match(fiche, /\{position\.rang\} \/ \{position\.total\}/);
});

test('fiche rapide : renommer une vidéo et changer son ordre, avec les actions de la carte du Casting', () => {
  const fiche = lire('../src/components/casting/vue-globale-fiche.tsx');
  assert.match(fiche, /updateCastingVideoLabel\(entryId, m\.path!, label\)/);
  assert.match(fiche, /setCastingVideoPosition\(entryId, m\.path!, vers \+ 1\)/);
  // Nom modifiable directement dans son champ et numéro d'ordre à taper (17/12/2026, demande de Loïc, comme sur la carte
  // d'avant) : plus de « ✏️ Renommer » ni d'Avant / Après.
  assert.doesNotMatch(fiche, /✏️ Renommer/);
  assert.doesNotMatch(fiche, /← Avant|Après →/);
  assert.match(fiche, /aria-label=\{`Nom de la vidéo \(modifiable\)/);
  assert.match(fiche, /title=\{`N° d'ordre : change ce chiffre pour déplacer \$\{quoi\}`\}/);
  assert.match(fiche, /onPlacer=\{\(n\) => placerVideo\(v, n\)\}/);
  assert.match(fiche, /onPlacer=\{\(n\) => placerPhoto\(p, n\)\}/);
  // Échap dans le champ du nom annule le nom sans refermer la fiche.
  assert.match(fiche, /e\.key === "Escape"[\s\S]{0,200}stopImmediatePropagation/);
  assert.match(lire('../src/lib/casting/fiche-rapide.ts'), /path: v\.path,/);
});

test('vidéos : renommer ou déplacer garde chaque nom sur sa vidéo, même sans nom enregistré', () => {
  const actions = lire('../src/lib/casting/actions.ts');
  const debut = (nom) => actions.slice(actions.indexOf(`export async function ${nom}(`), actions.indexOf(`export async function ${nom}(`) + 1600);
  assert.match(debut('updateCastingVideoLabel'), /const labels = paths\.map\(\(_, i\) => entry\.video_labels\?\.\[i\] \|\| `Vidéo \$\{i \+ 1\}`\)/);
  assert.match(debut('setCastingVideoPosition'), /const labels: string\[\] = paths\.map\(\(_, i\) => entry\.video_labels\?\.\[i\] \|\| `Vidéo \$\{i \+ 1\}`\)/);
});

test('vue globale : chaque rôle se sépare en parties (lien réal, selftape reçue, pas reçue, présentiel)', async () => {
  const { partieRole, PARTIES_ROLE } = await import('../src/lib/casting/vue-globale.ts');
  assert.deepEqual(PARTIES_ROLE.map((p) => p.value), ['reel', 'recue', 'pas_recue', 'presentiel']);
  assert.equal(partieRole({ visible_partage: true, mode: 'selftape', submitted_at: null }), 'reel');
  assert.equal(partieRole({ visible_partage: false, mode: 'selftape', submitted_at: '2026-12-10' }), 'recue');
  assert.equal(partieRole({ visible_partage: false, mode: 'selftape', submitted_at: null }), 'pas_recue');
  assert.equal(partieRole({ visible_partage: false, mode: 'presentiel', submitted_at: null }), 'presentiel');
  const page = lire('../src/app/casting/vue-globale/page.tsx');
  assert.match(page, /PARTIES_ROLE\.map\(\(\{ value, titre \}\) =>/);
  assert.match(page, /<PartieListe key=\{value\} titre=\{titre\}/);
  // L'ordre de la liste (et des flèches) suit les parties.
  assert.match(page, /ordrePartie\(x\) - ordrePartie\(y\) \|\| rang\(x\.statut\) - rang\(y\.statut\)/);
  // Les boutons « Afficher : » sont retirés : les parties les remplacent.
  assert.doesNotMatch(lire('../src/components/casting/vue-globale-recherche.tsx'), /Trier les profils/);
});

test('photos : ordre choisi (migration + action), appliqué sur la carte, l’aperçu, le lien réal et la fiche ; loupe ; vignette du lien réal', async () => {
  const migration = lire('../supabase/migrations/20261216000003_ordre_photos_casting.sql');
  assert.match(migration, /add column if not exists ordre_photos uuid\[\] not null default '\{\}'/);
  const { ordonnerPhotos } = await import('../src/lib/casting/ordre-photos.ts');
  const ph = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  assert.deepEqual(ordonnerPhotos(ph, ['c', 'a']).map((p) => p.id), ['c', 'a', 'b', 'd']);
  assert.deepEqual(ordonnerPhotos(ph, []).map((p) => p.id), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ordonnerPhotos(ph, ['x', 'b']).map((p) => p.id), ['b', 'a', 'c', 'd']);
  const actions = lire('../src/lib/casting/actions.ts');
  const action = actions.slice(actions.indexOf('export async function ordonnerPhotosCasting('));
  assert.match(action.slice(0, 1200), /checkProjetAccess\(entry\.projet_id\)/);
  assert.match(lire('../src/app/partage/casting/[token]/page.tsx'), /ordonnerPhotos\([\s\S]{0,250}entry\.ordre_photos/);
  assert.match(lire('../src/app/casting/apercu/page.tsx'), /ordonnerPhotos\([\s\S]{0,250}entry\.ordre_photos/);
  assert.match(lire('../src/components/casting/casting-role-section.tsx'), /ordonnerPhotos\(entryPhotosByEntry\.get\(entry\.id\) \?\? \[\], entry\.ordre_photos\)/);
  assert.match(lire('../src/lib/casting/data.ts'), /photos_exclues_docs, ordre_photos, figurants\(/);
  const fiche = lire('../src/components/casting/vue-globale-fiche.tsx');
  assert.match(fiche, /ordonnerPhotosCasting\(entryId,/);
  assert.match(fiche, /<ZoomableImage/);
  assert.doesNotMatch(fiche, /target="_blank"/);
  assert.match(fiche, /⭐ Vignette du lien réal/);
  assert.match(fiche, /choisirVignetteCasting\(entryId, m\.photoId!\)/);
  assert.match(lire('../src/lib/casting/fiche-rapide.ts'), /vignetteReel\(e, photosFiche\.get\(e\.figurant_id\), e\.projet_id\)/);
});

test('vue globale (16/12) : date de tournage en tête du rôle', () => {
  const page = lire('../src/app/casting/vue-globale/page.tsx');
  assert.match(page, /🎬 \{formatTournageLabel\(role\.date_tournage, role\.date_tournage_fin\) \?\? "Date de tournage non définie"\}/);
});

test('vue globale (16/12) : case avant la photo + barre du Casting principal (mêmes actions, chargées au premier coché)', () => {
  const fiche = lire('../src/components/casting/vue-globale-fiche.tsx');
  const selection = lire('../src/components/casting/vue-globale-selection.tsx');
  const action = lire('../src/lib/casting/selection-vue-globale.ts');
  const page = lire('../src/app/casting/vue-globale/page.tsx');
  const barre = lire('../src/components/casting/actions-selection-role.tsx');
  const section = lire('../src/components/casting/casting-role-section.tsx');
  // La case est avant le bouton de la ligne (photo, nom…), pas dedans : cocher n'ouvre pas la fiche.
  assert.match(fiche, /<CaseSelection roleId=\{roleId\} entryId=\{moi\.entryId\} nom=\{nom\} \/>\s*<button/);
  assert.match(fiche, /<CocherTout roleId=\{roleId\} entryIds=\{affichees\.map\(\(p\) => p\.entryId\)\} libelle="la partie" \/>/);
  assert.match(page, /<SelectionVueGlobale>/);
  // La même barre que la page Casting, dans les deux pages.
  assert.match(selection, /<ActionsSelectionRole/);
  assert.match(section, /<ActionsSelectionRole/);
  for (const bouton of ['📹 Selftape (lien)', '💬 Message', '📨 Convocation', '↪ Déplacer / Ajouter', '📇 vCards', '→ Booking', '📅 Placer en présentiel', 'Annuler']) {
    assert.ok(barre.includes(bouton), bouton);
  }
  assert.match(barre, /<AjouterContactsMac/);
  // Un seul rôle à la fois ; données relues à chaque nouvelle sélection.
  assert.match(selection, /generation: memeRole \? s\.generation : s\.generation \+ 1/);
  // Accès vérifié côté serveur ; comédien·nes d'une autre équipe marqué·es comme sur la page Casting.
  assert.match(action, /^"use server";/);
  assert.match(action, /const refus = await checkProjetAccess\(projetId\);\n  if \(refus\) return \{ error: refus \};/);
  assert.match(action, /e\.hors_equipe = true/);
  assert.match(action, /entries = toutes\.filter\(\(e\) => e\.role_id === roleId\)/);
});
