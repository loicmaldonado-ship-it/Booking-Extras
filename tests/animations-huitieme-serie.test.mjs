// Animations, huitième série (28/12/2026) : photo qui s'agrandit, lettre qui se plie, retour de l'avion, visages en
// éventail, cartes qui se rangent, ticket de cinéma, journée qui emmène son monde, réaction qui jaillit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8");
const css = lire("src/app/globals.css");
const effets = lire("src/components/ui/effets.ts");
const calme = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));

test("huitième série : tout se coupe si on a demandé moins de mouvement, rien à l'impression", () => {
  assert.match(calme, /\.photo-vol, \.lettre-pli, \.avion-retour, \.bouquet-reaction \{ display: none; \}/);
  assert.match(calme, /\.ticket-sort, \.ticket-sort > \*, \.ticket-talon \{ animation: none; \}/);
  assert.match(calme, /\.ticket-sort::before \{ display: none; \}/);
  assert.match(css, /@media print \{ \.photo-vol, \.lettre-pli, \.avion-retour, \.bouquet-reaction \{ display: none; \} \}/);
  for (const nom of ["noterDepartPhoto", "repartirPhoto", "lancerLettre", "lancerRetourAvion", "lancerRangement", "lancerBouquet"]) {
    assert.match(effets, new RegExp(`export function ${nom}\\([^)]*\\) \\{\\s+(departPhoto = null;\\s+)?if \\(calme\\(\\)\\) return;`), nom);
  }
  assert.match(effets, /if \(!d \|\| d\.id !== id \|\| calme\(\) \|\| performance\.now\(\) - d\.t > 6000\) return;/);
});

test("photo qui s'agrandit : la carte et la fiche sont désignées, la photo ne reste jamais posée sur la page", () => {
  assert.match(effets, /\[data-envol="\$\{CSS\.escape\(carte\)\}"\]/);
  assert.match(effets, /\[data-photo-fiche="\$\{CSS\.escape\(id\)\}"\]/);
  assert.match(effets, /window\.setTimeout\(fin, PHOTO_MS \+ 400\);/);
  assert.match(lire("src/app/figurants/[id]/page.tsx"), /data-envol=\{id\} data-photo-fiche=\{id\}/);
  assert.match(lire("src/app/figurants/[id]/page.tsx"), /<PhotoArrivee id=\{id\} \/>/);
  const apercu = lire("src/components/figurants/figurant-preview-modal.tsx");
  assert.match(apercu, /if \(profil\) noterDepartPhoto\(profil, envol \?\? profil\);/);
  assert.match(apercu, /if \(idOuvert\) repartirPhoto\(idOuvert, carte && carte\.id === idOuvert \? carte\.envol : idOuvert\);\s+fermerFenetre\(\);/);
  assert.match(apercu, /<div data-photo-fiche=\{item\.id\}/);
  // Dans le Casting, la carte porte l'id de la fiche casting : le bouton d'aperçu le reçoit.
  assert.match(lire("src/components/casting/casting-entry-manage-card.tsx"), /<PreviewButton items=\{previewItems\} index=\{previewIndex\} envol=\{entry\.id\} \/>/);
  for (const chemin of ["src/components/figurants/figurants-trombi-grid.tsx", "src/components/figurants/figurants-carte.tsx", "src/components/essayages/essayage-journee-table.tsx"]) {
    assert.match(lire(chemin), /onClick=\{\(\) => noterDepartPhoto\(/, chemin);
  }
});

test("lettre qui se plie : la feuille du message, sinon l'avion part du bouton comme avant", () => {
  assert.match(effets, /closest\('\[role="dialog"\], form, \[data-fenetre-lettre\]'\)\?\.querySelector<HTMLElement>\("\[data-lettre\]"\)/);
  // Envoi en masse : pas de bouton comme repère (grisé pendant l'envoi), la feuille affichée à l'écran.
  assert.match(effets, /: \[\.\.\.document\.querySelectorAll<HTMLElement>\("\[data-lettre\]"\)\]\.find\(\(c\) => aLEcran\(c\.getBoundingClientRect\(\)\)\);/);
  assert.match(effets, /if \(!r \|\| !aLEcran\(r\)\) \{\s+if \(avion\) lancerAvion\(depuis\);\s+return;\s+\}/);
  assert.match(effets, /window\.setTimeout\(\(\) => feuille\.remove\(\), LETTRE_MS \+ 60\);/);
  const messages = lire("src/components/messages/messages-journee.tsx");
  assert.match(messages, /if \(envoyes > 0\) lancerLettre\(null, false\);/);
  assert.match(messages, /if \(res\.enFile > 0\) lancerLettre\(null, false\);/);
  assert.equal(messages.split("data-lettre").length - 1, 2);
  for (const chemin of ["src/components/bookings/bookings-table.tsx", "src/components/candidatures/message-candidatures.tsx", "src/components/casting/actions-selection-role.tsx", "src/components/casting-presentiel/presentiel-journee-table.tsx"]) {
    assert.match(lire(chemin), /<textarea\s+data-lettre/, chemin);
  }
});

test("retour de l'avion : seulement pour une ligne déjà affichée sans réponse", () => {
  const crochet = lire("src/components/ui/use-retour-avion.ts");
  assert.match(crochet, /if \(!connues\) return;/);
  assert.match(crochet, /l\.reponse_recue && connues\.get\(l\.id\) === false/);
  assert.match(lire("src/components/bookings/bookings-table.tsx"), /useRetourAvion\(rows\);/);
  assert.match(lire("src/components/messages/messages-journee.tsx"), /useRetourAvion\(rows\);/);
});

// 30/12/2026, Loïc : « Enlève l'effet accordéon pour les cartes rôles repliées. Juste ça s'agrandit quand on passe la
// souris dessus » — l'éventail est retiré, seul le portrait pointé grossit.
test("visages : plus d'éventail au survol de la carte, seul le portrait pointé s'agrandit", () => {
  assert.doesNotMatch(css, /\.carte-role:hover \.visages/);
  assert.doesNotMatch(css, /--ecart|--milieu/);
  assert.match(css, /\.carte-role \.visages > \*:hover \{ position: relative; z-index: 1; transform: translateY\(-4px\) scale\(var\(--zoom-visage, 1\.45\)\); \}/);
  assert.match(css, /\n  \.carte-role \.visages > \*:hover \{ transform: none; \}/); // mouvement réduit
  assert.doesNotMatch(lire("src/components/casting/casting-roles-liste.tsx"), /--milieu|--rang/);
});

test("cartes qui se rangent : places relevées avant de changer de vue, seulement si la vue change", () => {
  assert.match(lire("src/components/messages/messages-journee.tsx"), /if \(v !== vue\) lancerRangement\(\);\s+onVue\(v\);/);
  assert.match(effets, /if \(avant\.size === 0\) return;/);
});

test("ticket de cinéma : seulement un lien apparu pendant que la page est affichée", () => {
  const liens = lire("src/components/partage/liens-actifs.tsx");
  assert.match(liens, /const nouveaux = useNouveaux\(liens\.map\(\(l\) => l\.cle\)\);/);
  assert.match(liens, /<div className=\{nouveau \? "ticket-sort" : undefined\}>/);
  assert.match(liens, /\{nouveau && <span className="ticket-talon">Nouveau lien<\/span>\}/);
});

test("journée qui emmène son monde : seulement si on reste sur place et que des profils ont été recopiés", () => {
  const dupliquer = lire("src/components/bookings/dupliquer-journee.tsx");
  assert.match(dupliquer, /if \(surPlace && bilan && bilan\.copies > 0 && nouvelleDate\) \{/);
  assert.match(dupliquer, /lancerEnvolVers\(\[cible\], cartesALEcran\(\), copies\)/);
  assert.match(dupliquer, /onClick=\{\(\) => fermer\(false\)\}/);
});

test("réaction qui jaillit : seulement quand on la pose, pas quand on la retire", () => {
  const fenetre = lire("src/components/equipe-fil/fenetre-equipe.tsx");
  assert.match(fenetre, /if \(pastille\?\.getAttribute\("aria-pressed"\) !== "true"\) lancerBouquet\(`\$\{id\}:\$\{emoji\}`, emoji\);/);
  assert.match(lire("src/components/equipe-fil/discussion-equipe.tsx"), /data-reaction=\{`\$\{m\.id\}:\$\{r\.emoji\}`\}/);
});
