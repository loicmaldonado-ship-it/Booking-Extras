import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const cases = [
  ["annonces", "Liste des annonces", "Aucune annonce", "href={hrefAnnonce(a.id)}"],
  ["rgpd", "Profils inactifs", "Aucun profil inactif", "AnonymiserButton"],
];

for (const [page, label, empty, linkOrAction] of cases) {
  test(`BUG-17: ${page} has a compact list and a desktop table`, () => {
    const source = readFileSync(`src/app/${page}/page.tsx`, "utf8");
    assert.match(source, /className="grid gap-3 md:hidden"/);
    assert.ok(source.includes(`aria-label="${label}"`));
    assert.match(source, /className="hidden overflow-x-auto p-0 md:block"/);
    assert.match(source, /min-w-\[\d+px\]/);
    assert.ok(source.includes(empty));
    assert.ok(source.includes(linkOrAction));
  });
}

test("BUG-17: both list filters remain usable on small screens", () => {
  for (const page of ["annonces"]) {
    const source = readFileSync(`src/app/${page}/page.tsx`, "utf8");
    assert.ok(source.includes("grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4"));
    assert.match(source, /className="sm:col-span-2[^"]*md:col-span-1"/);
  }
});

// 10/12/2026 : la page Projets est passée du tableau aux cartes (une colonne sur téléphone, sans défilement horizontal).
test("BUG-17: projets shows one card per project, one column on phones, filters wrap", () => {
  const page = readFileSync("src/app/projets/page.tsx", "utf8");
  const grille = readFileSync("src/components/projets/grille-projets.tsx", "utf8");
  assert.doesNotMatch(page, /<table/);
  assert.match(grille, /className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"/);
  assert.match(grille, /className="flex flex-wrap gap-2" role="group" aria-label="Type de projet"/);
  assert.match(grille, /aria-label="Chercher un projet"/);
  assert.ok(grille.includes("Aucun projet pour l’instant."));
  assert.ok(grille.includes("href={`/projets/${p.id}`}"));
});
