// 14/12/2026 — Loïc : « Dans les liens partagés costumes et MES il faudra bien séparer Figurants Silhouettes doublures,
// pour la présentation et le téléchargement. Et l'option de télécharger qu'une fiche mensu pour une personne. »
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('catégories : silhouettes, doublures, figurant·es, puis le reste', async () => {
  const { familleCachet, parFamille, parseFamille, familleATitrer, FAMILLES, LIBELLE_FAMILLE } = await import('../src/lib/documents/ordre.ts');
  assert.deepEqual([...FAMILLES], ['silhouettes', 'doublures', 'figurants', 'autres']);
  assert.equal(familleCachet('Silhouette'), 'silhouettes');
  assert.equal(familleCachet('Silhouette parlante'), 'silhouettes');
  assert.equal(familleCachet('Doublure simple'), 'doublures');
  assert.equal(familleCachet('Doublure polyvalente'), 'doublures');
  assert.equal(familleCachet('Figurant'), 'figurants');
  assert.equal(familleCachet(' figurant '), 'figurants');
  // 14/12/2026, Loïc : « Mets les sans cachet avec les figurants. »
  assert.equal(familleCachet(null), 'figurants');
  assert.equal(familleCachet(undefined), 'figurants');
  assert.equal(familleCachet('  '), 'figurants');
  // Hors de ces trois catégories (un « Rôle » resté dans un booking) : à part, jamais avec les figurant·es.
  assert.equal(familleCachet('Rôle'), 'autres');
  assert.equal(LIBELLE_FAMILLE.figurants.fr, 'Figurant·es');

  // Une liste déjà rangée garde son ordre dans chaque catégorie ; les catégories vides sont omises.
  const liste = ['Figurant', 'Silhouette parlante', null, 'Doublure simple', 'Silhouette', 'Figurant', 'Rôle'].map((cachet, i) => ({ cachet, i }));
  const groupes = parFamille(liste, (x) => x.cachet);
  assert.deepEqual(groupes.map((g) => [g.famille, g.membres.map((m) => m.i)]), [
    ['silhouettes', [1, 4]],
    ['doublures', [3]],
    ['figurants', [0, 2, 5]],
    ['autres', [6]],
  ]);
  assert.equal(familleATitrer(groupes), true);
  // Tout le monde sans cachet : un seul bloc « Figurant·es ».
  assert.deepEqual(parFamille([{ cachet: null }], (x) => x.cachet).map((g) => g.famille), ['figurants']);
  // Rien que du hors catégorie : pas d'intertitre « Autres » tout seul.
  assert.equal(familleATitrer(parFamille([{ cachet: 'Rôle' }], (x) => x.cachet)), false);

  // Dans l'adresse : seulement les valeurs connues.
  assert.equal(parseFamille('doublures'), 'doublures');
  assert.equal(parseFamille('nimporte'), null);
  assert.equal(parseFamille(['silhouettes']), null);
  assert.equal(parseFamille(undefined), null);
});

test('adresse d’un document : catégorie et personne en option, sans rien changer aux adresses existantes', () => {
  const data = lire('src/lib/partage/data.ts');
  assert.match(data, /filtre: \{ famille\?: string \| null; profil\?: string \| null \} = \{\}/);
  assert.match(data, /filtre\.famille \? `&famille=\$\{filtre\.famille\}` : ""/);
  assert.match(data, /filtre\.profil \? `&profil=\$\{filtre\.profil\}` : ""/);
});

test('lien costume, aperçu du booking : un bloc par catégorie avec ses PDF, et la fiche d’une seule personne', () => {
  const contenu = lire('src/components/partage/contenu-documents.tsx');
  assert.match(contenu, /parFamille\(bookings, \(b\) => b\.cachet\)/);
  assert.match(contenu, /LIBELLE_FAMILLE\[fam\.famille\]\[lang\]\} \(\{fam\.membres\.length\}\)/);
  // Les PDF d'une catégorie : trombi et fiches, téléchargés directement.
  assert.match(contenu, /adresseDocument\(token, "trombis", date, lang, apercu, true, \{ famille: fam\.famille \}\)/);
  assert.match(contenu, /adresseDocument\(token, "fiches", date, lang, apercu, true, \{ famille: fam\.famille \}\)/);
  // Sous chaque vignette : sa fiche seule.
  assert.match(contenu, /adresseDocument\(token, "fiches", date, lang, apercu, true, \{ profil: f\.id \}\)/);
  assert.match(contenu, /t\(lang, "telecharger_sa_fiche"\)/);
});

test('trombi : tri par catégorie, une catégorie par page, son nom rappelé en gras', () => {
  const page = lire('src/app/partage/documents/[token]/trombis/page.tsx');
  assert.match(page, /const famille = parseFamille\(familleRaw\);/);
  assert.match(page, /famille \? tous\.filter\(\(b\) => familleCachet\(b\.cachet\) === famille\) : tous/);
  assert.match(page, /parCategorie\.flatMap\(\(g\) =>\s+remplirFeuilles\(g\.membres, \(i\) => i\.groupe, lignes\)/);
  assert.match(page, /<strong className="font-bold uppercase text-black">\{rappel\}<\/strong>/);
  assert.match(page, /filename=\{`trombis-\$\{date\}\$\{famille \? `-\$\{famille\}` : ""\}\.pdf`\}/);
  assert.match(page, /<FiltreFamille token=\{token\} doc="trombis"/);
  // La catégorie est gardée en changeant de journée, de document, de langue ou de champs.
  assert.match(page, /<OngletsDocuments [^>]*famille=\{famille\}/);
  assert.match(page, /otherParams=\{\{ date, apercu: apercu \? "1" : undefined, famille: famille \?\? undefined \}\}/);
  assert.match(page, /extraHidden=\{\{ apercu: apercu \? "1" : undefined, famille: famille \?\? undefined \}\}/);
});

test('fiches mensuration : une catégorie, ou une seule personne (parmi les confirmé·es de la journée)', () => {
  const page = lire('src/app/partage/documents/[token]/fiches/page.tsx');
  // L'identifiant demandé ne sert qu'à trier la liste des confirmé·es : jamais une lecture à part.
  assert.match(page, /const profil = typeof profilRaw === "string" && UUID\.test\(profilRaw\) \? profilRaw : null;/);
  assert.match(page, /profil \? tous\.filter\(\(b\) => b\.figurant\.id === profil\) : famille \? tous\.filter\(\(b\) => familleCachet\(b\.cachet\) === famille\) : tous/);
  assert.doesNotMatch(page, /\.eq\("id", profil\)|\.eq\("figurant_id", profil\)/);
  // Le PDF porte le nom de la personne ; un bouton au-dessus de chaque fiche, et le retour à toutes les fiches.
  assert.match(page, /`fiche-mensuration-\$\{pourFichier\(nomComplet\(seule\.figurant\)\)\}-\$\{date\}\.pdf`/);
  assert.match(page, /adresseDocument\(token, "fiches", date, lang, apercu, true, \{ profil: f\.id \}\)/);
  assert.match(page, /t\(lang, "toutes_les_fiches"\)/);
  assert.match(page, /<FiltreFamille token=\{token\} doc="fiches"/);
});

test('rangée Catégorie : des boutons avec leur compte, le choisi coché, cachée s’il n’y a qu’une catégorie', () => {
  const filtre = lire('src/components/partage/filtre-famille.tsx');
  assert.match(filtre, /if \(comptes\.length < 2 && !actif\) return null;/);
  assert.match(filtre, /\{c\.famille === actif \? "✓ " : ""\}/);
  assert.match(filtre, /aria-current=\{c\.famille === actif \? "page" : undefined\}/);
  assert.match(filtre, /className="print-hide /);
});

test('lien mise en scène : le cachet du jour, un bloc par catégorie dans chaque journée, et un tri', () => {
  const data = lire('src/lib/validation/data.ts');
  assert.match(data, /\.select\("figurant_id, date, fonction, cachet"\)/);
  assert.match(data, /cachets: journees\.cachetsPar\.get\(f\.id\) \?\? \{\}/);
  const mes = lire('src/components/validation/validation-mes.tsx');
  assert.match(mes, /source === "bookings" && sec\.date \? parFamille\(sec\.items, \(\{ p \}\) => p\.cachets\[sec\.date!\]\)/);
  assert.match(mes, /LIBELLE_FAMILLE\[bloc\.famille\]\[lang\]\} \(\{bloc\.membres\.length\}\)/);
  assert.match(mes, /aria-pressed=\{familleFiltre === k\}/);
  assert.match(mes, /\{familleFiltre === k \? "✓ " : ""\}/);
  // Le cachet est écrit sur la carte, avec la fonction.
  assert.match(mes, /\[tCachet\(lang, p\.cachets\[sec\.date\] \?\? null\), p\.fonctions\[sec\.date\]\]\.filter\(Boolean\)\.join\(" · "\)/);
});

test('guide : les catégories et la fiche d’une seule personne y sont', () => {
  const aide = lire('src/app/aide/page.tsx');
  assert.match(aide, /Silhouettes, doublures, figurant·es séparés\./);
  assert.match(aide, /La fiche d&apos;une seule personne/);
  assert.match(aide, /la rangée <UI>Catégorie<\/UI> permet de n&apos;en garder qu&apos;une/);
});
