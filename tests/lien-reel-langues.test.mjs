import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resumeReel } from "../src/lib/partage/liens-actifs-regles.ts";

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8");

test("lien réal : « Langues parlées » est une case du lien, décochée par défaut (les liens déjà envoyés ne changent pas)", () => {
  const migration = lire("supabase/migrations/20261218000001_lien_reel_langues.sql");
  assert.match(migration, /add column if not exists reel_afficher_langues boolean not null default false/);
  const data = lire("src/lib/partage/data.ts");
  assert.match(data, /langues: "reel_afficher_langues"/);
  assert.match(data, /OPTIONS_REEL_PAR_DEFAUT[\s\S]*?langues: false/);
  assert.match(lire("src/components/casting/casting-reel-options.tsx"), /\{ cle: "langues", libelle: "Langues parlées" \}/);
});

test("lien réal : les langues n'arrivent sur la page du réal que si la case est cochée", () => {
  const page = lire("src/app/partage/casting/[token]/page.tsx");
  assert.match(page, /langues: options\.langues \? \(entry\.figurants\?\.langues \?\? \[\]\)/);
  assert.match(lire("src/lib/casting/data.ts"), /figurants\(prenom, nom, email, telephone, adresse, code_postal, ville, langues,/);
  const carte = lire("src/components/casting/casting-real-entry-card.tsx");
  assert.match(carte, /t\(lang, "langues_label"\)/);
  assert.match(lire("src/lib/i18n/partage.ts"), /langues_label: \{ fr: "Langues", en: "Languages" \}/);
  assert.match(lire("src/app/casting/apercu/page.tsx"), /\["Langues parlées", options\.langues\]/);
});

test("résumé du lien (Partage) : les langues parlées sont dites montrées ou masquées", () => {
  const base = { age: true, ville: false, taille: true, mensurations: true, reponses: true, avis: false, commentairesProfil: false };
  assert.ok(resumeReel({ ...base, langues: true }).montre.includes("langues parlées"));
  assert.ok(resumeReel({ ...base, langues: false }).masque.includes("langues parlées"));
});
