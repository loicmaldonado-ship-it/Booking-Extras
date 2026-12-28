// Animations, septième série (28/12/2026) : envol partout, rafale d'avions, vague de coches, document qui sort,
// affiche qui se déroule, onglet de journée qui se dédouble.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8");
const css = lire("src/app/globals.css");
const effets = lire("src/components/ui/effets.ts");
const calme = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));

test("septième série : tout se coupe si on a demandé moins de mouvement", () => {
  assert.match(calme, /\.onglet-recoit, \.carte-recoit, \.coche-vague, \.carte-vague, \.affiche-deroule, \.affiche-tampon \{ animation: none; \}/);
  assert.match(calme, /\.affiche-rouleau \{ display: none; \}/);
  assert.match(calme, /\.imprimante-feuille \{ transition: none; \}/);
  assert.match(css, /@media print \{ \.imprimante \{ display: none; \} \}/);
  for (const nom of ["lancerAvions", "lancerVagueCoches"]) {
    assert.match(effets, new RegExp(`export function ${nom}\\([^)]*\\) \\{\\s+if \\(calme\\(\\)\\) return;`), nom);
  }
});

test("envol partout : réserve, essayage, autre journée, autre rôle, avec une arrivée de secours", () => {
  const bookings = lire("src/components/bookings/bookings-table.tsx");
  assert.match(bookings, /lancerEnvolVers\(\s*\['\[data-cible-envol="reserve"\]', 'nav\[aria-label="Sections"\] a\[href\^="\/bookings"\]'\],/);
  assert.match(bookings, /lancerEnvolVers\(\['\[data-cible-envol="essayages"\]', 'nav\[aria-label="Sections"\] a\[href\^="\/essayages"\]'\], figurantIds, result\.added \?\? 0\);/);
  assert.match(bookings, /profilIds=\{figee\.figurantIds\}/);
  assert.match(lire("src/components/bookings/change-date-bar.tsx"), /lancerEnvolVers\(\[`\[data-cible-envol="jour-\$\{target\}"\]`, .*\], profilIds, res\.moved\);/);
  assert.match(lire("src/components/casting/autres-roles-selection.tsx"), /\[`#role-carte-\$\{choisis\[0\]\}`, `#role-ouvert-\$\{choisis\[0\]\}`, 'nav\[aria-label="Sections"\] a\[href\^="\/casting"\]'\],\s+entryIds,\s+ok/);
  assert.match(lire("src/components/bookings/onglets-bookings.tsx"), /data-cible-envol=\{o\}\s+data-nom-envol=\{ONGLETS\[o\]\.libelle\}/);
  assert.match(lire("src/components/bookings/rangee-journees.tsx"), /data-cible-envol=\{`jour-\$\{j\.date\}`\}/);
});

test("rafale d'avions : un par carte à l'écran, sinon un seul depuis le bouton", () => {
  assert.match(effets, /if \(departs\.length === 0\) \{\s+lancerAvion\(depuis\);\s+return;\s+\}/);
  assert.match(effets, /departs\.forEach\(\(d, i\) => poserAvion\(d\.x, d\.y, i \* 110\)\);/);
  const messages = lire("src/components/messages/messages-journee.tsx");
  assert.equal(messages.split("data-envol={r.figurant_id}").length - 1, 2);
  assert.match(messages, /if \(res\.enFile > 0\) lancerAvions\(/);
});

test("vague de coches : seulement les cases nouvellement cochées, appelée avant de changer la sélection", () => {
  assert.match(effets, /const avant = new Set\(document\.querySelectorAll<HTMLElement>\(CASES_COCHEES\)\);/);
  assert.match(effets, /\.filter\(\(c\) => !avant\.has\(c\)\)/);
  for (const [chemin, motif] of [
    ["src/components/bookings/bookings-table.tsx", /function toggleAll\(\) \{\s+lancerVagueCoches\(\);/],
    ["src/components/bookings/bookings-table.tsx", /function toggleGroup\(groupRows: Row\[\]\) \{\s+lancerVagueCoches\(\);/],
    ["src/components/casting/casting-role-section.tsx", /function toggleSelectAll\(\) \{\s+lancerVagueCoches\(\);/],
    ["src/components/figurants/figurants-trombi-grid.tsx", /function toggleAll\(\) \{\s+lancerVagueCoches\(\);/],
    ["src/components/bookings/reserve-panel.tsx", /lancerVagueCoches\(\);\s+setSelection\(/],
    ["src/components/casting-presentiel/presentiel-journee-table.tsx", /lancerVagueCoches\(\);\s+setSelected\(/],
    ["src/components/messages/messages-journee.tsx", /lancerVagueCoches\(\);\s+const next = new Set\(cochés\);/],
  ]) assert.match(lire(chemin), motif, chemin);
});

test("document qui sort : la feuille avance avec les pages vraiment prêtes, le texte dit où on en est", () => {
  const bouton = lire("src/components/documents/download-pdf-button.tsx");
  assert.match(bouton, /setAvance\(\{ fait: 0, total: sheets\.length \}\);/);
  assert.match(bouton, /setAvance\(\{ fait: i \+ 1, total: sheets\.length \}\);/);
  assert.match(bouton, /<div className="imprimante print-hide" role="status">/);
  assert.match(bouton, /\{t\(lang, "generation_pdf"\)\} \{avance\.fait\} \/ \{avance\.total\}/);
  assert.match(bouton, /setLoading\(false\);\s+setAvance\(null\);/);
});

test("affiche qui se déroule : seulement si la mise en ligne a réussi, avec le texte écrit", () => {
  const enLigne = lire("src/components/annonces/en-ligne.tsx");
  assert.match(enLigne, /if \(res\.error\) setErreur\(res\.error\);\s+else setEnLigne\(true\);\s+router\.refresh\(\);/);
  // L'affiche tient même quand la page, à jour, ne dit plus l'annonce masquée ; sinon rien pour une annonce en ligne.
  assert.match(enLigne, /if \(!masquee\) return null;/);
  assert.match(lire("src/app/annonces/[id]/page.tsx"), /masquee=\{annonce\.en_ligne === false\}/);
  assert.match(enLigne, /✓ L&apos;annonce est en ligne\./);
  assert.match(enLigne, /<span className="affiche-tampon" aria-hidden="true">En ligne<\/span>/);
});

test("onglet qui se dédouble : seulement pour une journée apparue pendant que la page est affichée", () => {
  const rangee = lire("src/components/bookings/rangee-journees.tsx");
  assert.match(rangee, /const nouvelles = useNouveaux\(journees\.map\(\(j\) => j\.id\)\);/);
  assert.match(rangee, /nouvelles\.size === 0 \|\| window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches\) return;/);
  // Une seule fois par arrivée, et pas tant qu'une fenêtre cache la rangée.
  assert.match(rangee, /if \(fait \|\| !boite \|\| document\.querySelector\('\[role="dialog"\]'\)\) return;/);
  assert.match(rangee, /\}, \[nouvelles\]\);/);
  assert.match(rangee, /data-jour-nouveau=\{nouvelles\.has\(j\.id\) \? "" : undefined\}/);
});
