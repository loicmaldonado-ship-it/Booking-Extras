// Envoi en casting ou en booking : les photos s'envolent vers l'onglet (28/12/2026, choix de Loïc).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8");
const css = lire("src/app/globals.css");
const effets = lire("src/components/ui/effets.ts");

test("l'envol part des cartes désignées par l'écran et vise l'onglet de la barre de sections", () => {
  assert.match(effets, /export function lancerEnvol\(vers: "casting" \| "bookings" \| "essayages", ids: string\[\], nombre: number, depuis\?: Element \| null\)/);
  assert.match(effets, /export function lancerEnvolVers\(cibles: string\[\], ids: string\[\], nombre: number, depuis\?: Element \| null\) \{\s+if \(nombre <= 0 \|\| calme\(\)\) return;/);
  assert.match(effets, /nav\[aria-label="Sections"\] a\[href\^="\/\$\{vers\}"\]/);
  assert.match(effets, /querySelectorAll<HTMLElement>\("\[data-envol\]"\)/);
  // Jamais de carte devinée d'après l'endroit du clic.
  assert.doesNotMatch(effets, /activeElement/);
  // Le nombre écrit sur l'onglet est celui que le serveur a vraiment ajouté.
  assert.match(effets, /plus\.textContent = aLEcran \? `\+\$\{nombre\}`/);
});

test("rien ne vole si la personne a demandé moins de mouvement, ni à l'impression", () => {
  const calme = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(calme, /\.envol-photo, \.plus-envol \{ display: none; \}\s+\.onglet-recoit, \.carte-recoit, [^{]*\{ animation: none; \}/);
  assert.match(css, /@media print \{ \.envol-photo, \.plus-envol \{ display: none; \} \}/);
});

test("les trois envois lancent l'envol avec le nombre vraiment ajouté (zéro : rien ne part)", () => {
  const journee = lire("src/components/bookings/add-to-journee-bar.tsx");
  assert.match(journee, /lancerEnvol\("bookings", figurantIds, res\.ok, barre\.current\);/);
  const casting = lire("src/components/casting/add-to-casting-bar.tsx");
  assert.match(casting, /lancerEnvol\("casting", figurantIds, res\.ok \?\? 0, barre\.current\);/);
  const depuisCasting = lire("src/components/casting/envoyer-en-booking.tsx");
  assert.match(depuisCasting, /lancerEnvol\("bookings", idsValides, ok, cadre\.current\);/);
});

test("les cartes et lignes d'où partent des profils portent leur repère", () => {
  for (const [chemin, repere] of [
    ["src/components/figurants/figurants-trombi-grid.tsx", "data-envol={f.id}"],
    ["src/components/figurants/figurants-carte.tsx", "data-envol={p.id}"],
    ["src/components/bookings/reserve-panel.tsx", "data-envol={p.figurantId}"],
    ["src/components/casting/casting-entry-manage-card.tsx", "data-envol={entry.id}"],
    ["src/components/casting-presentiel/presentiel-journee-table.tsx", "data-envol={r.id}"],
    ["src/app/figurants/[id]/page.tsx", "data-envol={id}"],
  ]) assert.ok(lire(chemin).includes(repere), chemin);
  assert.equal(lire("src/components/candidatures/candidatures-table.tsx").split("data-envol={r.figurants?.id}").length - 1, 2);
  // Ligne de liste + les trois styles de cartes du trombinoscope (classiques, Portrait, Visages — 30/12/2026).
  assert.equal(lire("src/components/bookings/bookings-table.tsx").split("data-envol={r.figurant_id}").length - 1, 4);
});
