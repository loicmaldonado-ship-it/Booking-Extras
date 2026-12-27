import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// 27/12/2026, Loïc : « propose-moi d'autres animations pour tout le site » puis « fais les dix ». Mêmes règles que
// les séries précédentes : courtes, une par geste, jamais seules porteuses d'une information, coupées pour qui a
// demandé moins de mouvement.

test('suppression : le bloc désigné s’efface dès le « oui », et revient si rien n’a été supprimé', () => {
  const css = lire('src/app/globals.css');
  assert.match(css, /\.part-en-suppression \{ animation: part-suppression 320ms ease-in forwards; pointer-events: none; \}/);
  const conf = lire('src/components/ui/confirmation.tsx');
  // Toujours désigné par l'appelant : jamais deviné d'après l'endroit du clic (une autre confirmation dans la même
  // carte effacerait la carte entière).
  assert.match(conf, /efface\?: BlocEfface \| BlocEfface\[\];/);
  assert.doesNotMatch(conf, /activeElement|closest\(/);
  assert.match(conf, /for \(const bloc of blocs\) \{\s+bloc\.classList\.add\("part-en-suppression"\);/);
  assert.match(conf, /window\.setTimeout\(\(\) => bloc\.classList\.remove\("part-en-suppression"\), 6000\);/);
  assert.match(lire('src/components/casting/casting-entry-manage-card.tsx'), /bouton: "Oui, retirer",\s+efface: carte\.current,/);
  assert.match(lire('src/components/figurants/photo-dropzones.tsx'), /efface: `photo-fiche-\$\{photoId\}`/);
  assert.match(lire('src/components/candidats/mes-photos-panel.tsx'), /efface: `ma-photo-\$\{photoId\}`/);
  // Rôle : il revient si le serveur refuse ou redemande le nom.
  assert.match(lire('src/components/casting/supprimer-role.tsx'), /if \(res\?\.error \|\| res\?\.confirmation\) bloc\?\.classList\.remove\("part-en-suppression"\);/);
});

test('tampon « Validé » : après la réponse du serveur, décoratif, le statut reste écrit dans son menu', () => {
  const css = lire('src/app/globals.css');
  assert.match(css, /\.tampon \{ animation: tampon 1500ms ease-out forwards; \}/);
  const carte = lire('src/components/casting/casting-entry-manage-card.tsx');
  assert.match(carte, /if \(statut === "valide" && !res\?\.error\) \{\s+setTampon\(\(n\) => n \+ 1\);/);
  assert.match(carte, /aria-hidden="true"\s+onAnimationEnd=\{\(\) => setTampon\(0\)\}\s+className="tampon pointer-events-none /);
});

test('barre de sections : le bloc clair glisse, et l’onglet garde son fond tant que rien n’est mesuré', () => {
  const css = lire('src/app/globals.css');
  // La pièce se place par rapport à la barre (et défile avec elle sur écran étroit).
  assert.match(css, /nav\[aria-label="Sections"\] \{ position: relative; \}/);
  assert.match(css, /nav\[data-glissant\] > \.bloc-onglet \{ display: block; \}/);
  assert.match(css, /nav\[data-glissant\] > a\[data-ici\] \{ background-color: transparent; \}/);
  assert.match(css, /\.onglet-glissant \{ transition: left 220ms ease-out, width 220ms ease-out; \}/);
  const nav = lire('src/components/navigation-rapide.tsx');
  assert.match(nav, /className="bloc-onglet pointer-events-none absolute inset-y-0 hidden bg-ink"/);
  // Le trait sous le nom reste : la section ouverte ne se reconnaît jamais à la seule couleur.
  assert.match(nav, /ici \? "bg-ink underline decoration-bande-trait/);
  assert.match(nav, /requestAnimationFrame\(\(\) => piece\.classList\.add\("onglet-glissant"\)\)/);
});

test('cloche : seules les notifications arrivées après le premier relevé descendent, une seule fois', () => {
  const cloche = lire('src/components/notifications-bell.tsx');
  assert.match(cloche, /const nouvelles = suivi\.connus \? idsPanneau\.filter\(\(id\) => !suivi\.connus!\.has\(id\)\) : \[\];/);
  assert.match(cloche, /arrivees\.has\(l\.cle\) && "ligne-arrivee"/);
  assert.match(cloche, /if \(e\.target !== e\.currentTarget\) return;/);
});

test('ordre : les cartes glissent seulement quand ce sont les mêmes dans un autre ordre', () => {
  const hook = lire('src/components/ui/use-glissement.ts');
  assert.match(hook, /const memesBlocs = autreOrdre && \[\.\.\.ancien\]\.sort\(\)\.join\(","\) === \[\.\.\.ids\]\.sort\(\)\.join\(","\);/);
  assert.match(hook, /prefers-reduced-motion: reduce/);
  const liste = lire('src/components/casting/casting-roles-liste.tsx');
  assert.match(liste, /useGlissement\(grille, visibles\.map\(\(it\) => it\.id\)\);/);
  assert.equal(liste.match(/data-glisse=\{it\.id\}/g).length, 2);
});

test('photo envoyée, compteur de recherche, avis du réal, visages, liste vide', () => {
  const css = lire('src/app/globals.css');
  assert.match(css, /\.photo-revelee \{ animation: photo-revelee 400ms ease-out; \}/);
  assert.match(lire('src/components/figurants/photo-dropzones.tsx'), /arrivees\.has\(photo\.id\) && "photo-revelee"/);
  // Compteur : un compteur CSS pour l'œil, le vrai nombre écrit pour les lecteurs d'écran.
  assert.match(css, /@property --nombre \{ syntax: "<integer>"; inherits: false; initial-value: 0; \}/);
  assert.match(css, /\.nombre-defile::after \{ content: counter\(nombre\); \}/);
  const base = lire('src/app/figurants/page.tsx');
  assert.match(base, /<span aria-hidden="true" className="nombre-defile [^"]*" style=\{\{ "--nombre": totalCount \?\? 0 \} as CSSProperties\} \/>\s+<span className="sr-only">\{totalCount \?\? 0\}<\/span>/);
  assert.match(css, /\.avis-pose \{ animation: avis-pose 320ms ease-out; transform-origin: left center; \}/);
  assert.match(lire('src/components/casting/avis-reel.tsx'), /&& "avis-pose"/);
  assert.match(lire('src/components/casting/casting-real-entry-card.tsx'), /&& "avis-pose"/);
  // Visages : à la souris seulement.
  assert.match(css, /@media \(hover: hover\) \{\n  \.visages > \* \{ transition: transform 180ms ease-out;/);
  assert.match(lire('src/components/casting/casting-roles-liste.tsx'), /<span className="visages flex items-center gap-1">/);
  assert.match(css, /\.liste-vide::before \{ content: "🎬";/);
  for (const p of ['src/app/candidatures/page.tsx', 'src/app/casting/page.tsx', 'src/app/bookings/page.tsx', 'src/components/notifications-bell.tsx']) {
    assert.match(lire(p), /className="liste-vide /, p);
  }
});

test('moins de mouvement demandé : tout est coupé', () => {
  const css = lire('src/app/globals.css');
  const bloc = css.slice(css.indexOf('cinquième série'));
  const coupe = bloc.slice(bloc.indexOf('@media (prefers-reduced-motion: reduce)'));
  for (const c of ['.part-en-suppression', '.tampon', '.photo-revelee', '.avis-pose', '.liste-vide::before', '.onglet-glissant', '.nombre-defile', '.visages > *']) {
    assert.ok(coupe.includes(c), c);
  }
});

test('suppression qui s’efface : branchée sur les listes, vignettes et lignes du site (27/12, demande de Loïc)', () => {
  // Chaque appel désigne son bloc par un « id » posé sur la ligne, la carte ou la vignette qui disparaît.
  const sites = [
    ['src/components/projets/indemnites-manager.tsx', 'ind.id'],
    ['src/components/annonces/dates-manager.tsx', 'd.id'],
    ['src/components/annonces/questions-manager.tsx', 'q.id'],
    ['src/components/annonces/profils-manager.tsx', 'p.id'],
    ['src/components/annonces/moodboard-panel.tsx', 'p.id'],
    ['src/components/bareme/bareme-majorations-editor.tsx', 'majoration.id'],
    ['src/components/bareme/bareme-cachets-editor.tsx', 'cachet.id'],
    ['src/components/bookings/reserve-panel.tsx', 'p.id'],
    ['src/components/bookings/besoins-panel.tsx', 'besoin.id'],
    ['src/components/essayages/creneaux-panel.tsx', 'c.id'],
    ['src/components/essayages/essayage-journee-table.tsx', 'r.id'],
    ['src/components/casting-presentiel/presentiel-journee-table.tsx', 'r.id'],
    ['src/components/casting-presentiel/bac-videos.tsx', 'v.id'],
    ['src/components/tenues/tenues-journee.tsx', 'img.id'],
    ['src/components/tenues/depot-tenues.tsx', 'p.id'],
    ['src/components/pieces/pieces-jointes.tsx', 'p.id'],
    ['src/components/admin/references-panel.tsx', 'reference.id'],
    ['src/components/casting/gestion-agents.tsx', 'a.id'],
    ['src/components/casting/boite-reception-agents.tsx', 'p.id'],
    ['src/components/casting/vue-globale-fiche.tsx', 'v.cle'],
    ['src/components/messages/messages-journee.tsx', 'envoi.id'],
  ];
  for (const [fichier, cle] of sites) {
    const source = lire(fichier);
    assert.ok(source.includes('id={`efface-${' + cle + '}`}'), `${fichier} : bloc sans id`);
    assert.match(source, /efface: (`efface-|ids\.map)/, `${fichier} : demande sans « efface »`);
  }
  // Le bouton est dans un composant, la ligne dans la page qui l'affiche.
  assert.match(lire('src/components/figurants/delete-lien-button.tsx'), /efface: `efface-\$\{lienId\}`/);
  assert.ok(lire('src/app/figurants/[id]/page.tsx').includes('<li key={l.id} id={`efface-${l.id}`}'));
  assert.match(lire('src/components/bookings/journee-delete-button.tsx'), /efface: `efface-\$\{journeeId\}`/);
  assert.ok(lire('src/app/casting/presentiel/page.tsx').includes('id={`efface-${j.id}`}'));
  // Retrait groupé de la réserve : tous les profils cochés s'effacent ensemble.
  assert.match(lire('src/components/bookings/reserve-panel.tsx'), /efface: ids\.map\(\(id\) => `efface-\$\{id\}`\)/);
  // Barème : c'est la ligne avec le bouton (chef·fes) qui porte l'id, pas la ligne en lecture seule.
  assert.match(lire('src/components/bareme/bareme-cachets-editor.tsx'), /  return \(\n    <tr id=\{`efface-\$\{cachet\.id\}`\}/);
});

test('cloche : une ancienne ligne qui remonte n’est pas prise pour une arrivée', () => {
  assert.match(lire('src/components/notifications-bell.tsx'), /\.\.\.rangement\.ancien\]\.flatMap\(\(l\) => \[/);
});
