// « + Ajouter un profil depuis la base » : des profils « n'apparaissaient pas » (liste coupée à 12 noms sans le dire).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chercherProfils, simplifierNom } from '../src/lib/figurants/recherche-choix.ts';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const p = (id, prenom, nom) => ({ id, prenom, nom });

test('recherche de profils : sans accents, tirets ni apostrophes, mots dans n’importe quel ordre', () => {
  const base = [p('1', 'Zoé', 'D’ANGELO'), p('2', 'Jean-Pierre', 'MARTIN'), p('3', 'Marie', 'DU PONT'), p('4', 'Annemarie', 'LEROY')];
  assert.equal(simplifierNom('  Jean-Pierre  D’Angélo '), 'jean pierre d angelo');
  const ids = (q) => chercherProfils(base, q).resultats.map((x) => x.id);
  assert.deepEqual(ids('zoe'), ['1']);
  assert.deepEqual(ids('dangelo'), ['1']);
  assert.deepEqual(ids('jeanpierre'), ['2']);
  assert.deepEqual(ids('angelo zoe'), ['1']);
  assert.deepEqual(ids('jean pierre'), ['2']);
  assert.deepEqual(ids('martin jean'), ['2']);
  assert.deepEqual(ids('pont marie'), ['3']);
  // « marie » : celle dont le prénom commence par Marie passe avant « Annemarie ».
  assert.deepEqual(ids('marie'), ['3', '4']);
  assert.deepEqual(chercherProfils(base, '   '), { resultats: [], total: 0 });
});

test('recherche de profils : le total est annoncé, même quand la liste est coupée', () => {
  const base = Array.from({ length: 150 }, (_, i) => p(String(i).padStart(3, '0'), 'Marie', `NOM${String(i).padStart(3, '0')}`));
  const { resultats, total } = chercherProfils(base, 'marie');
  assert.equal(total, 150);
  assert.equal(resultats.length, 60);
  // Ordre alphabétique (nom puis prénom) à rang égal.
  assert.deepEqual(resultats.slice(0, 2).map((x) => x.nom), ['NOM000', 'NOM001']);
  // Une lettre de plus retrouve la personne de fin d'alphabet.
  assert.deepEqual(chercherProfils(base, 'marie nom149').resultats.map((x) => x.nom), ['NOM149']);
});

test('casting : « + Ajouter un profil depuis la base » ouvre une fenêtre qui dit tout ce qu’elle a trouvé', () => {
  const fenetre = lire('src/components/casting/quick-add-figurant-casting.tsx');
  assert.match(fenetre, /<Modale titre=\{`Ajouter un profil au rôle « \$\{roleNom\} »`\}/);
  assert.match(fenetre, /chercherProfils\(profils \?\? \[\], rechercheSuivie, nbAffiches\)/);
  // Plus de liste coupée en silence : le total est écrit, et le reste s'affiche à la demande.
  assert.doesNotMatch(fenetre, /\.slice\(0, 12\)/);
  assert.match(fenetre, /trouvé\{total > 1 \? "s" : ""\}/);
  assert.match(fenetre, /Afficher plus \(\{total - resultats\.length\} restant/);
  // Une personne déjà dans le rôle reste visible, avec la raison écrite (pas seulement grisée).
  assert.match(fenetre, /"Déjà dans ce rôle"/);
  assert.match(fenetre, /Aucun profil de ce nom dans la base\./);
  assert.match(fenetre, /⚡ Ajout rapide/);
  // Un refus du serveur s'écrit sous le nom de la personne.
  assert.match(fenetre, /role="alert"[^>]*>\s*\{etat\.erreur\}/);
  assert.match(lire('src/components/casting/casting-role-section.tsx'), /<QuickAddFigurantCasting\s+roleId=\{role\.id\}\s+roleNom=\{role\.nom\}/);
});

test('photos de la fenêtre de recherche : seulement pour les fiches que le compte peut lire', () => {
  const actions = lire('src/lib/figurants/choix-actions.ts');
  assert.match(actions, /export async function portraitsDeProfils\(ids: string\[\]\)/);
  assert.match(actions, /ids\.length > 60/);
  // Lecture sous RLS avant de signer quoi que ce soit avec le client admin.
  assert.match(actions, /await createServerSupabaseClient\(\)\)\.from\("figurants"\)\.select\("id"\)\.in\("id", ids\)/);
  assert.match(actions, /getPortraitsByFigurantId\(autorises\)/);
});

test('bookings et essayages : même recherche, et la liste dit quand elle est coupée', () => {
  for (const f of ['src/components/bookings/quick-add-figurant.tsx', 'src/components/essayages/quick-add-figurant-essayage.tsx']) {
    const source = lire(f);
    assert.match(source, /chercherProfils\(/, f);
    assert.match(source, /affichés sur \{total\}/, f);
    assert.doesNotMatch(source, /\.slice\(0, 8\)/, f);
  }
});
