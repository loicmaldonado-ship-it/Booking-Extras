// Casting : nom du ou de la partenaire (couple) ; archivage : messages du projet effacés (chantier 4, 05/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('les couples du projet sont lus dans les deux sens', () => {
  const src = lire('src/lib/casting/partenaires.ts');
  assert.match(src, /\.eq\("candidatures\.annonces\.projet_id", projetId\)/);
  assert.match(src, /parCandidature\.set\(l\.candidature_id, partenaire\)/);
  assert.match(src, /parFigurant\.set\(c\.figurant_id, partenaire\)/);
  assert.match(src, /parFigurant\.set\(l\.partenaire\.id, \{ id: c\.figurant_id, nom: nomComplet\(c\.candidat\), prenom: c\.candidat\.prenom, nomFamille: c\.candidat\.nom, ville: c\.candidat\.ville \}\)/);
  // Une fiche rattachée à une candidature solo ne prend pas le couple d'une autre annonce.
  assert.match(src, /if \(e\.candidature_id\) return couples\.parCandidature\.get\(e\.candidature_id\) \?\? null;/);
  assert.match(src, /fetchAll</);
});

test('le casting affiche « 👫 avec … » : fiche, ajout depuis une annonce, fenêtre de Candidatures', () => {
  assert.match(lire('src/lib/casting/data.ts'), /const p = couples \? partenaireDeLEntree\(couples, e\) : null;/);
  assert.match(lire('src/lib/casting/data.ts'), /partenaire: p\?\.nom \?\? null/);
  // 28/12/2026 : le ou la partenaire s'ouvre sur place (aperçu), plus de simple mention.
  assert.match(lire('src/components/casting/casting-entry-manage-card.tsx'), /entry\.partenaire && entry\.partenaire_id && \(\s*<BoutonPartenaire/);
  assert.match(lire('src/lib/casting/actions.ts'), /partenaire: parCandidature\.get\(l\.id\)\?\.nom \?\? null/);
  assert.match(lire('src/components/casting/ajout-depuis-annonce.tsx'), /👫 avec \{c\.partenaire\}/);
  const table = lire('src/components/candidatures/candidatures-table.tsx');
  const modale = table.slice(table.indexOf('outil === "casting"'), table.indexOf('outil === "journee"'));
  assert.match(modale, /summaries\[r\.id\]\?\.partenaire/);
  assert.match(modale, /candidatureIdByFigurant=/);
  assert.match(lire('src/lib/casting/actions.ts'), /c\.annonces\?\.projet_id === role\.projet_id && candidatureIdByFigurant\?\.\[c\.figurant_id\] === c\.id/);
});

test('archiver un projet efface ses messages et ses envois suivis', () => {
  const projets = lire('src/lib/projets/actions.ts');
  const effacer = projets.slice(projets.indexOf('async function effacerMessagesProjet'), projets.indexOf('export async function archiverProjet'));
  assert.match(effacer, /from\("figurant_messages"\)\.delete\(\)\.eq\("projet_id", projetId\)/);
  assert.match(effacer, /from\("envois"\)\.delete\(\)\.eq\("projet_id", projetId\)/);
  const archiver = projets.slice(projets.indexOf('export async function archiverProjet'), projets.indexOf('export async function desarchiverProjet'));
  assert.match(archiver, /const messages = await effacerMessagesProjet\(id\);\s*\n\s*if \(messages\.error\)/);
  assert.match(lire('src/components/projets/archiver-projet-button.tsx'), /Les messages du projet/);
  // Le relevé des mails ne lit que les projets en cours : une réponse effacée n'est pas réimportée.
  assert.match(lire('src/lib/email/releve.ts'), /\.eq\("archive", false\)/);
});

test('lien réal : « 👫 En couple avec … » (fr / en)', () => {
  assert.match(lire('src/app/partage/casting/[token]/page.tsx'), /partenaire: entry\.partenaire \?\? null/);
  const carte = lire('src/components/casting/casting-real-entry-card.tsx');
  assert.equal((carte.match(/\{t\(lang, "en_couple_avec"\)\} \{item\.partenaire\}/g) ?? []).length, 2);
  assert.match(lire('src/lib/i18n/partage.ts'), /en_couple_avec: \{ fr: "👫 En couple avec", en: "👫 Couple with" \}/);
});

test('casting → booking : le ou la partenaire est booké·e aussi (export Myrole, fiche de paie)', () => {
  const src = lire('src/lib/casting/booking-actions.ts');
  assert.match(src, /const partenaires = entries\.map\(\(e\) => partenaireDeLEntree\(couples, e\)\?\.id\)/);
  assert.match(src, /const figurantIds = Array\.from\(new Set\(\[\.\.\.entries\.map\(\(e\) => e\.figurant_id\), \.\.\.partenaires\]\)\)/);
  assert.match(src, /createBookingsFromDropBulk\(figurantIds, role\.projet_id, jours, undefined, fonction\.trim\(\), cachet\)/);
});

test('« Ajouter depuis une annonce » : onglets de Candidatures (À trier, rangements, Tous sans OUT, OUT)', () => {
  const actions = lire('src/lib/casting/actions.ts');
  assert.match(actions, /\.select\("id, figurant_id, annonce_id, onglet_id, message/);
  assert.match(actions, /ongletId: l\.onglet_id/);
  assert.match(actions, /onglets: ongletsDe\(a\.id\)/);
  const ui = lire('src/components/casting/ajout-depuis-annonce.tsx');
  assert.match(ui, /if \(onglet === "a_trier"\) return c\.ongletId === null;/);
  assert.match(ui, /if \(onglet === "tous"\) return c\.ongletId === null \|\| c\.ongletId !== ongletOut;/);
  assert.match(ui, /aria-label="Onglets de Candidatures"/);
  // « Tout cocher » ne coche que l'onglet ouvert (cochables vient de la liste filtrée).
  assert.match(ui, /const cochables = visibles\.filter/);
});
