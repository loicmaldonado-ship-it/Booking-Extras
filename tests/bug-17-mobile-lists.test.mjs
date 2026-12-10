import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const cases = [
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

// 10/12/2026 : la liste des annonces est passée du tableau aux cartes, comme la page Projets.
test("BUG-17: annonces shows one card per annonce, one column on phones, filters wrap", () => {
  const page = readFileSync("src/app/annonces/page.tsx", "utf8");
  const grille = readFileSync("src/components/annonces/grille-annonces.tsx", "utf8");
  assert.doesNotMatch(page, /<table/);
  assert.match(grille, /className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Liste des annonces"/);
  assert.match(grille, /className="flex flex-wrap gap-2" role="group" aria-label="État des annonces"/);
  assert.match(grille, /className="flex flex-wrap items-center gap-2" role="group" aria-label="Projet"/);
  assert.match(grille, /aria-label="Chercher une annonce"/);
  assert.ok(grille.includes("Aucune annonce pour l’instant."));
  assert.ok(grille.includes("href={a.href}"));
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
