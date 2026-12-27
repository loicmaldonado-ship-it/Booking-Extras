import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const racine = new URL('../src/', import.meta.url).pathname;
const fichiers = (dossier, ext) => readdirSync(dossier).flatMap((n) => {
  const chemin = join(dossier, n);
  return statSync(chemin).isDirectory() ? fichiers(chemin, ext) : chemin.endsWith(ext) ? [chemin] : [];
});
const lire = (chemin) => readFileSync(chemin, 'utf8');

// Toute action du site dont le nom dit qu'elle supprime, retire, vide ou révoque quelque chose.
const NOM = /export async function ((?:delete|supprimer|retirer|remove|effacer|vider|revoke|revoquer)[A-Za-z0-9_]*)/g;
const actions = new Set(fichiers(join(racine, 'lib'), '.ts').flatMap((f) => [...lire(f).matchAll(NOM)].map((m) => m[1])));

// Ce qui compte comme une sécurité avant de supprimer : la fenêtre commune, ou une confirmation déjà en place
// (deuxième bouton « Oui, supprimer », mot à écrire). Plus jamais la question du navigateur : voir le test plus bas.
const SECURITE = /useConfirmation|BoutonEnvoiConfirme|confirmation=\{\{|aSupprimer|aRetirer|confirmeSuppression|setConfirme\(|confirmerSuppression|Confirmer la suppression|Oui, couper le lien|SupprimerRole/;

// Appels qui ne sont pas un bouton de suppression : chacun avec sa raison.
const EXCEPTIONS = {
  'components/figurants/availability-calendar.tsx': 'case du calendrier : un clic coche, un clic décoche',
  'components/casting-presentiel/journee-contenu.tsx': 'passe l’action au panneau des créneaux, qui demande confirmation',
  'components/casting/panneau-presentiel.tsx': 'passe les actions au panneau des créneaux et au bouton de journée, qui demandent confirmation',
  'app/essayages/journee/page.tsx': 'passe l’action au panneau des créneaux, qui demande confirmation',
  'app/casting/presentiel/page.tsx': 'passe l’action au bouton de journée, qui demande confirmation',
};

test('aucun écran n’appelle une action de suppression sans sécurité', () => {
  assert.ok(actions.size > 40, `actions de suppression trouvées : ${actions.size}`);
  const sans = [];
  for (const f of fichiers(racine, '.tsx')) {
    const court = f.slice(racine.length);
    const code = lire(f);
    const appelees = [...actions].filter((a) => new RegExp(`\\b${a}\\b`).test(code));
    if (appelees.length === 0 || court in EXCEPTIONS) continue;
    if (!SECURITE.test(code)) sans.push(`${court} (${appelees.join(', ')})`);
  }
  assert.deepEqual(sans, [], 'ces écrans suppriment sans demander : ajoute useConfirmation (src/components/ui/confirmation.tsx)');
});

test('les exceptions existent toujours et délèguent bien', () => {
  for (const court of Object.keys(EXCEPTIONS)) assert.ok(lire(join(racine, court)).length > 0, court);
  assert.match(lire(join(racine, 'components/essayages/creneaux-panel.tsx')), /await confirmer\(\{ titre: `Supprimer le créneau/);
  assert.match(lire(join(racine, 'components/bookings/journee-delete-button.tsx')), /await confirmer\(\{ titre: "Supprimer cette journée vide \?", efface: `efface-\$\{journeeId\}` \}\)/);
});

// Demande de Loïc (27/12/2026) : la fenêtre du site (avec sa photo « Es-tu sûr·e ? ») partout, jamais la petite
// fenêtre grise du navigateur.
test('aucune fenêtre du navigateur : toutes les confirmations passent par la fenêtre du site', () => {
  const NAVIGATEUR = /(?:window\.|[^.\w])confirm\(/;
  const fautifs = [...fichiers(racine, '.tsx'), ...fichiers(racine, '.ts')]
    .filter((f) => NAVIGATEUR.test(lire(f)))
    .map((f) => f.slice(racine.length));
  assert.deepEqual(fautifs, [], 'remplace confirm() par useConfirmation (src/components/ui/confirmation.tsx)');
  // Le retrait d'un profil d'un rôle (le plus courant) passe bien par la fenêtre du site.
  assert.match(lire(join(racine, 'components/casting/casting-entry-manage-card.tsx')), /await confirmer\(\{\s+titre: `Retirer \$\{nom\} de ce rôle \?`/);
});

test('la fenêtre commune : Annuler par défaut, rien ne part sans « Oui »', () => {
  const code = lire(join(racine, 'components/ui/confirmation.tsx'));
  assert.match(code, /variant="ghost" autoFocus onClick=\{\(\) => repondre\(false\)\}/);
  assert.match(code, /onClose=\{\(\) => repondre\(false\)\}/);
  assert.match(code, /variant="danger" onClick=\{\(\) => repondre\(true\)\}/);
  assert.match(code, /Une suppression ne peut pas être annulée/);
  // Formulaire d'action serveur : l'envoi est retenu, puis relancé seulement après confirmation.
  assert.match(code, /e\.preventDefault\(\);\s+if \(formulaire && \(await confirmer\(demande\)\)\) formulaire\.requestSubmit\(\);/);
});

test('sortie de la réserve après un envoi en booking : pas de question (ce n’est pas une suppression)', () => {
  const code = lire(join(racine, 'components/bookings/reserve-panel.tsx'));
  assert.match(code, /setEnvoi\(false\);\s+sortir\(ids\);/);
  assert.match(code, /async function retirer\(ids: string\[\]\) \{\s+if \(!\(await confirmer\(/);
});

test('fiches booking, annonce et essayage : le bouton Supprimer passe par la fenêtre', () => {
  for (const page of ['app/bookings/[id]/page.tsx', 'app/annonces/[id]/page.tsx', 'app/essayages/[id]/page.tsx']) {
    const code = lire(join(racine, page));
    assert.match(code, /<BoutonEnvoiConfirme variant="ghost" demande=\{\{ titre: "Supprimer /, page);
    assert.doesNotMatch(code, /<Button type="submit" variant="ghost">\s+Supprimer/, page);
  }
});

test('étiquette « Es-tu sûr·e ? » : écrans de l’équipe seulement, jamais côté profils ni lien public', () => {
  const code = lire(join(racine, 'components/ui/confirmation.tsx'));
  assert.match(code, /useConfirmation\(\{ etiquette = true \}/);
  assert.match(code, /src: "\/etiquettes\/es-tu-sur\.webp"/);
  // 27/12/2026 : les étiquettes tournent — chaque image citée existe, et jamais la même deux fois de suite.
  const images = [...code.matchAll(/src: "(\/etiquettes\/[^"]+\.webp)", largeur: (\d+), hauteur: (\d+)/g)];
  assert.equal(images.length, 5);
  for (const [, src] of images) assert.ok(existsSync(join(racine, '..', 'public', src)), src);
  assert.match(code, /if \(paquet\[paquet\.length - 1\] === derniereEtiquette\) paquet\.unshift\(paquet\.pop\(\)!\);/);
  assert.match(code, /if \(etiquette\) setImage\(etiquetteSuivante\(\)\);/);
  assert.match(code, /alt=""/);
  for (const ecran of ['components/candidats/mes-photos-panel.tsx', 'components/candidats/indisponibilites-panel.tsx', 'components/tenues/depot-tenues.tsx']) {
    assert.match(lire(join(racine, ecran)), /useConfirmation\(\{ etiquette: false \}\)/, ecran);
  }
  // L'image reste derrière la connexion : pas dans les chemins publics du site.
  assert.doesNotMatch(lire(join(racine, 'middleware.ts')), /"\/etiquettes\//);
});
