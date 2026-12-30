import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const charger = (f) => {
  const exports = {};
  new Function('exports', ts.transpileModule(lire(f), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(exports);
  return exports;
};

// 30/12/2026, Loïc : « Fais les six sur le site local et montre-moi » — six petites améliorations, sans base de données.

test('titre de l\'onglet : morceaux joints, jour court, compteur devant', () => {
  const r = charger('src/lib/onglet/titre-regles.ts');
  assert.equal(r.titrePage('Bookings', 'HG', r.jourCourt('2026-12-19')), 'Bookings · HG · 19/12');
  assert.equal(r.titrePage('Casting', null, ''), 'Casting');
  assert.equal(r.titrePage('Projet', '  Les   Heureux\nGagnants '), 'Projet · Les Heureux Gagnants');
  assert.equal(r.titrePage('x'.repeat(120)).length, 70);
  assert.equal(r.jourCourt('pas une date'), '');
  assert.equal(r.titreAffiche('Booking Extras', null, 0), 'Booking Extras');
  assert.equal(r.titreAffiche('Booking Extras', 'Casting · HG', 0), 'Casting · HG');
  assert.equal(r.titreAffiche('Booking Extras', 'Casting · HG', 3), '(3) Casting · HG');
  assert.equal(r.titreAffiche('Base Profils', null, 120), '(99+) Base Profils');
  assert.equal(r.titreAffiche('Base Profils', null, -2), 'Base Profils');
});

test('titre de l\'onglet : posé par les pages sans lecture de plus, compteur « À faire » de la cloche', () => {
  // Les pages donnent leur titre avec ce qu'elles ont déjà lu (pas de generateMetadata, donc pas de requête en plus).
  assert.match(lire('src/app/bookings/documents/page.tsx'), /<TitreOnglet titre=\{titrePage\("Bookings", projet\?\.nom, jourCourt\(date\)\)\} \/>/);
  assert.match(lire('src/app/casting/page.tsx'), /<TitreOnglet titre=\{titrePage\("Casting", projet\?\.nom\)\} \/>/);
  assert.match(lire('src/app/figurants/[id]/page.tsx'), /<TitreOnglet titre=\{nomComplet\(figurant\) \|\| "Fiche profil"\} \/>/);
  assert.match(lire('src/app/figurants/page.tsx'), /export const metadata = \{ title: "Base Profils" \};/);
  for (const f of ['bookings/documents/page.tsx', 'casting/page.tsx', 'figurants/[id]/page.tsx', 'candidatures/page.tsx', 'projets/[id]/page.tsx']) {
    assert.doesNotMatch(lire(`src/app/${f}`), /generateMetadata/, f);
  }
  // Le site garde la main sur son propre titre : un titre changé par lui redevient la base ; plus rien à dire = on le rend.
  const t = lire('src/lib/onglet/titre.ts');
  assert.match(t, /if \(base === null \|\| \(pose !== null && document\.title !== pose && document\.title !== ""\)\) base = document\.title;/);
  assert.match(t, /if \(titre === null && compteur === 0\) \{[\s\S]*window\.clearInterval\(veille\);/);
  // Seulement « À faire » (comme le son), et remis à zéro quand la cloche quitte l'écran.
  const c = lire('src/components/notifications-bell.tsx');
  assert.match(c, /const aFaireNonLues = rangement\.aFaire\.reduce\(/);
  assert.match(c, /definirCompteurOnglet\(aFaireNonLues\);/);
  assert.match(c, /useEffect\(\(\) => \(\) => definirCompteurOnglet\(0\), \[\]\);/);
});

test('« Aujourd\'hui » : la journée du jour, sinon la prochaine, sinon rien', () => {
  const { journeeDuJour } = charger('src/lib/bookings/journee-du-jour.ts');
  const j = [{ date: '2026-12-21', numero: 3 }, { date: '2026-12-14', numero: 1 }, { date: '2026-12-19', numero: 2 }];
  assert.deepEqual(journeeDuJour(j, '2026-12-19'), { journee: j[2], exact: true });
  assert.deepEqual(journeeDuJour(j, '2026-12-15'), { journee: j[2], exact: false });
  assert.deepEqual(journeeDuJour(j, '2026-12-20'), { journee: j[0], exact: false });
  assert.equal(journeeDuJour(j, '2026-12-22'), null);
  assert.equal(journeeDuJour([], '2026-12-22'), null);
  // Le bouton ne s'affiche pas sur la journée où l'on est déjà ; le libellé dit ce qu'il fait.
  const p = lire('src/app/bookings/documents/page.tsx');
  assert.match(p, /\{cibleJour && cibleJour\.journee\.date !== date \? \(/);
  assert.match(p, /\{cibleJour\.exact \? "📍 Aujourd'hui" : "📍 Prochaine journée"\}/);
});

test('« Copier les noms » : Prénom NOM, par ordre alphabétique, une personne par ligne, le bouton le dit', () => {
  const b = lire('src/components/bookings/bookings-table.tsx');
  assert.match(b, /async function copierNoms\(\) \{[\s\S]{0,300}\.sort\(\(a, b\) => comparerNoms\(a\.figurants, b\.figurants\)\)\s*\.map\(\(r\) => nomComplet\(r\.figurants\)\.trim\(\)\)/);
  assert.match(b, /await copyTextToClipboard\(noms\.join\("\\n"\)\);/);
  assert.match(b, /\$\{nomsCopies\} nom\$\{nomsCopies > 1 \? "s" : ""\} copié/);
});

test('« Haut de page » : seulement après avoir beaucoup défilé, jamais à l\'impression, sans mouvement si demandé', () => {
  const h = lire('src/components/haut-de-page.tsx');
  assert.match(h, /const SEUIL_PX = 1400;/);
  assert.match(h, /if \(!visible\) return null;/);
  assert.match(h, /window\.addEventListener\("scroll", voir, \{ passive: true \}\);/);
  assert.match(h, /prefers-reduced-motion: reduce\)"\)\.matches \? "auto" : "smooth"/);
  assert.match(h, /print:hidden fixed bottom-4 left-4/);
  assert.match(lire('src/components/app-shell.tsx'), /\{profile && <HautDePage \/>\}/);
});

test('« Fiche mise à jour le… » : la date à Paris et son ancienneté en clair', () => {
  const { libelleMiseAJour, ilYA } = charger('src/lib/figurants/mise-a-jour-regles.ts');
  const maintenant = new Date('2026-12-30T10:00:00Z');
  assert.equal(libelleMiseAJour('2026-12-30T08:00:00Z', maintenant), "Fiche mise à jour le 30/12/2026 (aujourd'hui)");
  // 23 h 30 à Londres le 28 = 0 h 30 à Paris le 29 : c'est « hier ».
  assert.equal(libelleMiseAJour('2026-12-28T23:30:00Z', maintenant), 'Fiche mise à jour le 29/12/2026 (hier)');
  assert.equal(libelleMiseAJour('2026-11-11T12:00:00Z', maintenant), 'Fiche mise à jour le 11/11/2026 (il y a 7 semaines)');
  assert.equal(libelleMiseAJour('2024-10-01T12:00:00Z', maintenant), 'Fiche mise à jour le 01/10/2024 (il y a 2 ans)');
  assert.equal(libelleMiseAJour(null, maintenant), null);
  assert.equal(libelleMiseAJour('n\'importe quoi', maintenant), null);
  assert.equal(ilYA(5), 'il y a 5 jours');
  assert.equal(ilYA(200), 'il y a 6 mois');
  assert.match(lire('src/app/figurants/[id]/page.tsx'), /\{miseAJour && <p className="mt-1 text-sm text-text-muted">🕓 \{miseAJour\}<\/p>\}/);
});

test('guide à jour', () => {
  const a = lire('src/app/aide/page.tsx');
  assert.match(a, /L&apos;onglet du navigateur dit où tu es/);
  assert.match(a, /<UI>📍 Aujourd&apos;hui<\/UI>/);
  assert.match(a, /<UI>📋 Copier les noms<\/UI>/);
  assert.match(a, /<UI>↑ Haut de page<\/UI>/);
  assert.match(a, /🕓 Fiche mise à jour le…/);
});
