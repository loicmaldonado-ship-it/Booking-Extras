// Suppression d'un rôle du Casting : jamais d'un seul clic, nom à écrire si le rôle contient des profils (15/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL('../' + chemin, import.meta.url), 'utf8');
const charger = (chemin) => {
  const js = ts.transpileModule(lire(chemin), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const ex = {};
  new Function('require', 'exports', js)(() => ({}), ex);
  return ex;
};
const { nomDeRoleConfirme, suppressionDemandeLeNom, contenuDuRole } = charger('src/lib/casting/suppression-role.ts');

test('le nom écrit doit être celui du rôle, sans piège sur la casse, les accents ou les espaces', () => {
  assert.equal(nomDeRoleConfirme('Chauffeur de taxi', 'Chauffeur de taxi'), true);
  assert.equal(nomDeRoleConfirme('  chauffeur  de TAXI ', 'Chauffeur de taxi'), true);
  assert.equal(nomDeRoleConfirme('L’infirmiere', "L'infirmière"), true);
  assert.equal(nomDeRoleConfirme('Chauffeur', 'Chauffeur de taxi'), false);
  assert.equal(nomDeRoleConfirme('', 'Chauffeur de taxi'), false);
  assert.equal(nomDeRoleConfirme(undefined, 'Chauffeur de taxi'), false);
  assert.equal(nomDeRoleConfirme(null, 'Chauffeur de taxi'), false);
  // Un rôle sans nom lisible ne se confirme pas avec un champ vide.
  assert.equal(nomDeRoleConfirme('', '   '), false);
});

test('le nom est exigé dès que le rôle contient quelqu’un', () => {
  assert.equal(suppressionDemandeLeNom(0, 0), false);
  assert.equal(suppressionDemandeLeNom(1, 0), true);
  assert.equal(suppressionDemandeLeNom(0, 2), true);
  assert.equal(contenuDuRole(1, 0), '1 profil');
  assert.equal(contenuDuRole(12, 1), '12 profils et 1 passage en présentiel');
  assert.equal(contenuDuRole(0, 3), '3 passages en présentiel');
});

const corpsAction = (source, nom) => {
  const debut = source.indexOf(`export async function ${nom}(`);
  assert.ok(debut >= 0, nom);
  const fin = source.indexOf('\nexport async function ', debut + 1);
  return source.slice(debut, fin === -1 ? undefined : fin);
};

test('le serveur refuse la suppression d’un rôle non vide sans le nom, avant de supprimer quoi que ce soit', () => {
  const corps = corpsAction(lire('src/lib/casting/actions.ts'), 'deleteCastingRole');
  const droits = corps.indexOf('checkProjetAccess(role.projet_id)');
  const garde = corps.indexOf('suppressionDemandeLeNom(profils, presentiel ?? 0) && !nomDeRoleConfirme(nomSaisi, role.nom)');
  const suppression = corps.indexOf('.from("casting_roles").delete()');
  // Corbeille de 30 jours (29/12/2026) : la copie se fait après la vérification du nom et avant la suppression ;
  // les vidéos ne sont plus effacées ici (elles partent avec la copie, à la purge).
  const copie = corps.indexOf('mettreALaCorbeille(supabase, {');
  assert.ok(droits >= 0 && garde > droits, 'les droits passent avant, la sécurité ensuite');
  assert.ok(copie > garde && suppression > copie, 'rien n’est copié ni supprimé avant la vérification du nom');
  assert.doesNotMatch(corps, /storage\.from\(/);
  // Les passages en présentiel rattachés comptent aussi.
  assert.match(corps, /from\("casting_presentiel_entries"\)[\s\S]*?\.eq\("role_id", roleId\)/);
  // Un échec de lecture ne laisse pas passer la suppression.
  assert.match(corps, /if \(presentielError\) return \{ error:/);
  assert.match(corps, /Rien n'a été supprimé/);
});

test('à l’écran : plus de suppression d’un seul clic, une fenêtre, et le nom à écrire', () => {
  const section = lire('src/components/casting/casting-role-section.tsx');
  assert.doesNotMatch(section, /deleteCastingRole/);
  assert.doesNotMatch(section, /alert\(/);
  assert.match(section, /<SupprimerRole roleId=\{role\.id\} nom=\{role\.nom\} profils=\{entries\.length\}/);
  const fenetre = lire('src/components/casting/supprimer-role.tsx');
  // Le clic sur le bouton ouvre la fenêtre : la seule suppression part du bouton de la fenêtre.
  assert.match(fenetre, /onClick=\{\(\) => setOuvert\(true\)\}/);
  assert.equal(fenetre.match(/deleteCastingRole\(/g)?.length, 1);
  assert.match(fenetre, /disabled=\{!pret \|\| pending\}/);
  assert.match(fenetre, /const pret = !demandeLeNom \|\| nomDeRoleConfirme\(saisi, nom\);/);
  assert.match(fenetre, /Annuler, garder le rôle/);
  assert.match(fenetre, /Supprimer définitivement/);
  // Pas d'information par la seule couleur : un mot et un signe.
  assert.match(fenetre, /⚠️ Attention : ce rôle n&apos;est pas vide\./);
  assert.match(lire('src/app/aide/page.tsx'), /écrire le nom du rôle/);
});
