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
  assert.match(lire('../src/app/casting/vue-globale/page.tsx'), /<LigneProfil key=\{p\.id\} entryId=\{p\.id\}/);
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
  assert.match(page, /<ListeRole personnes=\{profils\.map/);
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
  assert.match(fiche, /✏️ Renommer/);
  assert.match(fiche, /← Avant/);
  assert.match(fiche, /Après →/);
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
