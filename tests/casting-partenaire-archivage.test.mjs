// Casting : nom du ou de la partenaire (couple) ; archivage : messages du projet effacés (chantier 4, 05/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('les couples du projet sont lus dans les deux sens', () => {
  const src = lire('src/lib/casting/partenaires.ts');
  assert.match(src, /\.eq\("candidatures\.annonces\.projet_id", projetId\)/);
  assert.match(src, /parCandidature\.set\(l\.candidature_id, nomPartenaire\)/);
  assert.match(src, /parFigurant\.set\(c\.figurant_id, nomPartenaire\)/);
  assert.match(src, /parFigurant\.set\(l\.partenaire\.id, nomComplet\(c\.candidat\)\)/);
  // Une fiche rattachée à une candidature solo ne prend pas le couple d'une autre annonce.
  assert.match(src, /if \(e\.candidature_id\) return couples\.parCandidature\.get\(e\.candidature_id\) \?\? null;/);
  assert.match(src, /fetchAll</);
});

test('le casting affiche « 👫 avec … » : fiche, ajout depuis une annonce, fenêtre de Candidatures', () => {
  assert.match(lire('src/lib/casting/data.ts'), /partenaire: couples \? partenaireDeLEntree\(couples, e\) : null/);
  assert.match(lire('src/components/casting/casting-entry-manage-card.tsx'), /👫 avec \{entry\.partenaire\}/);
  assert.match(lire('src/lib/casting/actions.ts'), /partenaire: parCandidature\.get\(l\.id\) \?\? null/);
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
