import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Durées du guide de la commission des enfants du spectacle d'Île-de-France (DRIEETS, 24/10/2022) : le tableau ne
// doit pas bouger sans qu'on le veuille.
const src = readFileSync(new URL("../src/lib/minors/temps-travail.ts", import.meta.url), "utf8");
const ligne = (tranche) => src.split("\n").find((l) => l.includes(`moins16("${tranche}"`)) ?? "";

test("temps de tournage : les quatre tranches du guide de la commission", () => {
  assert.match(ligne("Moins de 3 ans"), /\["1 h", "30 min"\], \["1 h", "30 min"\]/);
  assert.match(ligne("3 à 5 ans"), /\["2 h", "1 h"\], \["2 h", "1 h"\]/);
  assert.match(ligne("6 à 11 ans"), /\["3 h", "1 h 30"\], \["4 h", "2 h"\]/);
  assert.match(ligne("12 à 15 ans"), /\["4 h", "2 h"\], \["6 h", "3 h"\]/);
  assert.match(src, /age < 3\b[\s\S]*age < 6\b[\s\S]*age < 12\b[\s\S]*age < 16\b/);
});

test("temps de tournage : rappelé sur les cartes de Booking et dans le dossier mineur", () => {
  const table = readFileSync(new URL("../src/components/bookings/bookings-table.tsx", import.meta.url), "utf8");
  // Ligne de liste, carte classique et carte Portrait (30/12/2026). La carte Visages ne porte que photo, nom et statut.
  assert.equal((table.match(/<TempsTravailMineur /g) ?? []).length, 3);
  const page = readFileSync(new URL("../src/app/projets/[id]/mineurs/page.tsx", import.meta.url), "utf8");
  assert.match(page, /<TempsTravailMineur /);
});
