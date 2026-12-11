import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// 11/12/2026, Loïc : « comme pour les liens réal, qu'on puisse gérer ce qu'on voit / ne voit pas sur les liens.
// Ajouter des commentaires, etc. Inspire-toi de tout ce qu'on a déjà mis en place. »

test('migration : six réglages, par défaut ce que les liens montraient déjà', () => {
  const m = lire('supabase/migrations/20261211000001_partage_reglages_liens.sql');
  for (const c of ['doc_afficher_contacts', 'doc_afficher_age', 'doc_afficher_ville', 'doc_afficher_autres_dates', 'doc_afficher_notes', 'doc_commentaires_profil']) {
    assert.match(m, new RegExp(`add column if not exists ${c} boolean not null default true`), c);
  }
});

test('réglages : lus par jeton côté public, jamais « tout montrer » pour un lien inconnu', () => {
  const data = lire('src/lib/partage/data.ts');
  assert.match(data, /if \("token" in filtre\) throw new Error\("Lien indisponible\."\)/);
  // Lien du projet : les contacts suivent le réglage ; lien d'une journée : son choix d'origine, sans commentaires par profil.
  assert.match(data, /return \{ projet, dateLock: null, showContacts: options\.contacts, costume: projet\.lienCostume, options \}/);
  assert.match(data, /contacts: journeeLien\.show_contacts, commentairesProfil: false/);
});

test('modifier un réglage : accès au projet exigé, clé et type contrôlés', () => {
  const a = lire('src/lib/partage/actions.ts');
  const fn = a.slice(a.indexOf('export async function updateDocOption'));
  assert.ok(fn.indexOf('await requireAccessOrThrow(projetId)') < fn.indexOf('createAdminClient()'));
  assert.match(fn, /type !== "documents" && type !== "essayages" && type !== "costume"/);
  assert.match(fn, /hasOwnProperty\.call\(COLONNES_OPTIONS_DOC, cle\)/);
  assert.match(fn, /typeof valeur !== "boolean"/);
});

test('pages publiques : ce qui est décoché n\'est ni affiché ni proposé', () => {
  for (const f of ['src/app/partage/documents/[token]/trombis/page.tsx', 'src/app/partage/documents/[token]/fiches/page.tsx']) {
    const src = lire(f);
    assert.match(src, /options\.age \? \[\] : \(\["age"\]/, f);
    assert.match(src, /options\.ville \? \[\] : \(\["ville"\]/, f);
    assert.match(src, /for \(const champ of retires\) selectedFields\.delete\(champ\)/, f);
    assert.match(src, /excludeFields=\{retires\}/, f);
  }
  const fichesDoc = lire('src/app/partage/documents/[token]/fiches/page.tsx');
  assert.match(fichesDoc, /options\.autresDates \? getProjetBookingDatesByFigurant\(projet\.id, figurantIds\)/);
  const fichesEss = lire('src/app/partage/essayages/[token]/fiches/page.tsx');
  assert.match(fichesEss, /options\.contacts \? f\.telephone : null/);
  assert.match(fichesEss, /options\.contacts \? f\.email : null/);
  assert.match(fichesEss, /options\.age && age !== null/);
  for (const f of ['src/components/partage/contenu-essayages.tsx', 'src/app/partage/essayages/[token]/planning/page.tsx']) {
    const src = lire(f);
    // Les notes retirées ne quittent pas le serveur.
    assert.match(src, /options\.notes \? e : \{ \.\.\.e, notes: null \}/, f);
    assert.match(src, /options\.autresDates \? getProjetBookingDatesByFigurant/, f);
  }
});

test('commentaires par profil : réglage vérifié, profil vérifié sur le lien, visiteur connu', () => {
  const s = lire('src/lib/partage/suivi.ts');
  const lien = s.slice(s.indexOf('async function lienDocCommentable'), s.indexOf('async function profilSurLeLien'));
  assert.match(lien, /lien\.type !== "documents" && lien\.type !== "essayages" && lien\.type !== "costume"/);
  assert.match(lien, /COLONNES_OPTIONS_DOC\.commentairesProfil\] \? lien : null/);
  const profil = s.slice(s.indexOf('async function profilSurLeLien'), s.indexOf('export async function commentairesProfilsDuLien'));
  assert.match(profil, /\.eq\("projet_id", lien\.projetId\)\.eq\("figurant_id", figurantId\)\.in\("statut", \["confirmé", "fait"\]\)/);
  assert.match(profil, /\.eq\("projet_id", lien\.projetId\)\.eq\("figurant_id", figurantId\)\.neq\("statut", "annulé"\)/);
  // Lien costume : la personne est sur l'un des deux (journées ou essayages).
  assert.match(profil, /lien\.type === "costume" \? \[booke\(\), enEssayage\(\)\]/);
  const ecrire = s.slice(s.indexOf('export async function commenterProfilPartage'), s.indexOf('// ---------- Côté équipe'));
  assert.match(ecrire, /if \(!nom\) return \{ error: "Ce profil n'est plus sur le lien\." \}/);
  assert.match(ecrire, /if \(!v\) return \{ error: "Indique d'abord ton prénom\." \}/);
  assert.match(ecrire, /slice\(0, 2000\)/);
  assert.match(ecrire, /createNotification\("partage"/);
  // Côté équipe, le suivi du lien nomme le profil commenté.
  assert.match(s, /c\.figurants \? nomComplet\(c\.figurants\) : null/);
});

test('écrans : réglages sous les liens Documents et Essayages, bloc de commentaires jamais imprimé', () => {
  // Lien Documents (et lien costume) : réglés dans la fenêtre du lien, sur la page Partage.
  assert.match(lire('src/components/partage/liens-actifs.tsx'), /<PartageDocOptions projetId=\{lienOuvert\.projetId\} type=\{lienOuvert\.genre\} options=\{lienOuvert\.options\} \/>/);
  assert.match(lire('src/components/essayages/essayages-projet.tsx'), /<PartageDocOptions projetId=\{projetId\} type="essayages"/);
  const bloc = lire('src/components/partage/commentaires-profil-partage.tsx');
  assert.match(bloc, /className="print-hide /);
  assert.match(bloc, /<AccueilVisiteur inline lang=\{lang\} \/>/);
  const aide = lire('src/app/aide/page.tsx');
  assert.match(aide, /Régler ce que montre un lien/);
  assert.match(aide, /Commentaires par profil<\/strong>/);
});

test('date d\'un commentaire : jour et heure dans le même fuseau (plus de « veille » après minuit)', async () => {
  const src = lire('src/lib/i18n/suivi.ts');
  const fn = src.slice(src.indexOf('export function dateHeure'));
  assert.match(fn, /d\.getDate\(\)/);
  assert.doesNotMatch(fn.slice(0, fn.indexOf('\n}')), /formatDateShort\(iso\)/);
});
