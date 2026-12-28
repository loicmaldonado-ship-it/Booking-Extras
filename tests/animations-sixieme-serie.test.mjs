import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Animations, sixième série (27/12/2026, demande de Loïc : dix nouvelles, plus trois « plus spectaculaires » :
// confettis, carte qui se retourne, message qui s'envole). Mêmes règles : courtes, le texte dit toujours l'état, rien
// si la personne a demandé moins de mouvement.
const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const lire = (chemin) => readFileSync(join(racine, chemin), 'utf8');
const css = lire('src/app/globals.css');

test('sixième série : les styles existent et se coupent si on a demandé moins de mouvement', () => {
  for (const classe of ['.role-deplie', '.champ-enregistre', '.en-glisse', '.cible-depot', '.bloc-bascule', '.message-arrive', 'button.jour-calendrier', '.statut-vague', '.confettis', '.carte-pivot', '.avion-envoi']) {
    assert.ok(css.includes(`${classe} {`) || css.includes(`${classe},`) || css.includes(`${classe} >`), `style absent : ${classe}`);
  }
  const calme = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(calme, /\.role-deplie, \.message-arrive, \.statut-vague, \.cible-depot \{ animation: none; \}/);
  assert.match(calme, /\.confettis, \.avion-envoi, \.bloc-bascule \{ display: none; \}/);
  assert.match(calme, /button\.jour-calendrier \{ transition: none; scale: none; outline: none; \}/);
});

test('effets posés par-dessus la page : jamais si moins de mouvement demandé, et ils se retirent seuls', () => {
  const effets = lire('src/components/ui/effets.ts');
  assert.match(effets, /prefers-reduced-motion: reduce/);
  assert.match(effets, /export function lancerConfettis\([^)]*\) \{\s+if \(!depuis \|\| calme\(\)\) return;/);
  assert.match(effets, /export function lancerAvion\([^)]*\) \{\s+if \(calme\(\)\) return;/);
  assert.match(effets, /boite\.setAttribute\("aria-hidden", "true"\)/);
  assert.match(effets, /window\.setTimeout\(\(\) => boite\.remove\(\), \d+\)/);
  assert.match(effets, /window\.setTimeout\(\(\) => avion\.remove\(\), \d+ \+ retard\)/);
});

test('rôle déplié : il se déroule, et sa barre sait quand elle est accrochée en haut', () => {
  const liste = lire('src/components/casting/casting-roles-liste.tsx');
  assert.match(liste, /className="role-deplie col-span-full/);
  assert.match(liste, /<BarreAccrochee className="barre-role-ouvert sticky top-0/);
  assert.match(lire('src/components/ui/barre-accrochee.tsx'), /toggleAttribute\("data-accrochee"/);
  assert.match(css, /\.barre-role-ouvert\[data-accrochee\] \{ box-shadow:/);
});

test('glisser un rôle vers un onglet : la carte tenue et les onglets où la poser se voient', () => {
  const liste = lire('src/components/casting/casting-roles-liste.tsx');
  assert.match(liste, /tenu === it\.id && "en-glisse"/);
  assert.match(liste, /tenu && id !== "all" && "cible-depot"/);
  assert.match(liste, /onDragEnd=\{\(\) => \{\s+setTenu\(null\);/);
  assert.match(lire('src/components/casting-presentiel/bac-videos.tsx'), /glissees && "cible-depot"/);
});

test('compteurs des onglets du Casting : ils sautent quand ils changent, « +N » seulement à la hausse', () => {
  assert.match(lire('src/components/casting/casting-roles-liste.tsx'), /<CompteurAnime n=\{n\} \/>/);
  assert.match(lire('src/components/casting/casting-onglets-nav.tsx'), /<CompteurAnime n=\{comptes\[c\]\.roles\} \/>/);
  assert.match(lire('src/components/ui/compteur-anime.tsx'), /fini: n < precedent/);
});

test('barre de chargement : elle avance au lieu de passer en boucle', () => {
  assert.match(css, /animation: trait-avance 8s [^;]+ 120ms forwards;/);
  assert.doesNotMatch(css, /trait-passe/);
});

test('bascule qui glisse : Mail / Texto et genre, le texte du bouton porte toujours le choix', () => {
  assert.match(lire('src/components/messages/messages-journee.tsx'), /useBasculeGlissante\(bascule, canal\);/);
  assert.match(lire('src/components/figurants/recherche-profils.tsx'), /useBasculeGlissante\(bascule, valeurs\.genre \?\? "", "genre-base-profils"\);/);
  const bascule = lire('src/components/ui/use-bascule.ts');
  assert.match(bascule, /bloc\.setAttribute\("aria-hidden", "true"\)/);
  assert.match(bascule, /trajet\.onfinish = fin;/);
});

test('notes d’une carte : « ✓ Enregistré » s’écrit après l’enregistrement, jamais en cas d’erreur', () => {
  const notes = lire('src/components/casting/entry-notes-field.tsx');
  assert.match(notes, /if \(!result\.error\) setEnregistre\(\(n\) => n \+ 1\);/);
  assert.match(notes, /\{!pending && !error && enregistre > 0 && \(\s+<span key=\{enregistre\} role="status" className="champ-enregistre/);
});

test('message d’équipe : seules les bulles arrivées pendant qu’on regarde bougent (pas un changement de conversation)', () => {
  const fil = lire('src/components/equipe-fil/discussion-equipe.tsx');
  assert.match(fil, /const arrives = useNouveaux\(messages\.map\(\(m\) => m\.id\)\);/);
  assert.match(fil, /arrives\.size <= 3 && arrives\.has\(m\.id\) && \(!m\.deMoi \|\| !!m\.enAttente\)/);
});

test('calendriers : le jour choisi porte « data-choisi », sans coche ajoutée ni mouvement à l’ouverture', () => {
  for (const f of ['src/components/ui/multi-date-calendar.tsx', 'src/components/figurants/availability-calendar.tsx', 'src/components/candidatures/calendrier-indispos.tsx', 'src/components/bookings/calendrier-journees.tsx', 'src/components/essayages/ajouter-journees-form.tsx']) {
    const source = lire(f);
    assert.match(source, /data-choisi=\{/, `${f} : jour sans data-choisi`);
    assert.match(source, /jour-calendrier/, `${f} : jour sans classe`);
  }
  assert.match(css, /button\.jour-calendrier \{\s+transition: --pose 340ms/);
  assert.match(css, /button\.jour-calendrier:focus-visible \{ outline: 2px solid/);
});

test('statut en masse : la vague n’existe que juste après un changement groupé', () => {
  assert.match(lire('src/components/casting/actions-selection-role.tsx'), /lancerVague\(\);\s+const result = await updateCastingEntriesStatutBulk/);
  assert.match(lire('src/components/bookings/bookings-table.tsx'), /if \(changes\.statut\) lancerVague\(\);/);
  assert.match(lire('src/components/ui/menu-statut.tsx'), /ref=\{poserDansLaVague\} className="pastille-remplie w-full"/);
  assert.match(lire('src/components/ui/effets.ts'), /if \(Date\.now\(\) > vagueJusqua \|\| calme\(\)\) return null;/);
});

test('confettis : profil validé (avec le tampon) et besoin qui devient complet', () => {
  assert.match(lire('src/components/casting/casting-entry-manage-card.tsx'), /setTampon\(\(n\) => n \+ 1\);\s+lancerConfettis\(carte\.current\);/);
  assert.match(lire('src/components/bookings/besoins-panel.tsx'), /if \(devenuComplet\) lancerConfettis\(pastille\.current\);/);
});

test('carte qui se retourne (Base Profils) : deux faces, celle qu’on ne voit pas est inerte', () => {
  const grille = lire('src/components/figurants/figurants-trombi-grid.tsx');
  assert.match(grille, /className="carte-pivot rounded-lg" data-retournee=\{retournees\.has\(f\.id\)\}/);
  assert.match(grille, /className="face bg-ink-raised-2" inert=\{retournees\.has\(f\.id\)\}/);
  assert.match(grille, /inert=\{!retournees\.has\(f\.id\)\}/);
  assert.match(grille, /🔄 Infos/);
  assert.match(grille, /🔄 Photo/);
});

test('message qui s’envole : seulement pour un envoi (pas « Copié » ni « Enregistré »), une fois par envoi', () => {
  const libelle = lire('src/components/ui/libelle-envoi.tsx');
  assert.match(libelle, /const vole = avion \?\? \/envoy\/i\.test\(envoye\);/);
  // Huitième série : la feuille du message se plie et devient l'avion ; sans feuille à l'écran, l'avion part du bouton.
  assert.match(libelle, /if \(etat === "envoye" && precedent\.current !== "envoye" && vole\) lancerLettre\(libelle\.current\);/);
  // Envois groupés : un avion par destinataire (septième série), toujours seulement si quelque chose est parti.
  assert.match(lire('src/components/messages/messages-journee.tsx'), /if \(envoyes > 0\) lancerAvions\(choisis\.map\(\(r\) => r\.figurant_id \?\? ""\), document\.activeElement\);/);
  assert.match(lire('src/components/bookings/bookings-table.tsx'), /if \(result\.sent > 0\) lancerAvions\(convocationAEnvoyer\.map\(\(r\) => r\.figurant_id \?\? ""\), document\.activeElement\);/);
});
