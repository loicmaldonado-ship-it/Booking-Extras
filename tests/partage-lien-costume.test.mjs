import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resumeDoc, resumeJournee, phraseActivite, rangerLiens, GENRES, ORDRE_GENRES } from '../src/lib/partage/liens-actifs-regles.ts';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// 11/12/2026, Loïc : « un lien spécial costume qu'elles voient : les trombis et fiches mensu ET les propositions de
// tenues ET les essayages », « sur une seule page divisée en trois onglets » ; et sur la page Partage : « voir les
// liens actifs et avoir un aperçu de ce que les collègues voient ».

test('migration : le type « costume » existe pour les liens, les visites et les commentaires', () => {
  const m = lire('supabase/migrations/20261211000002_lien_costume.sql');
  assert.match(m, /partage_liens_type_check\s+check \(type in \('documents', 'essayages', 'casting', 'tenues', 'costume'\)\)/);
  for (const t of ['partage_visites', 'partage_commentaires']) {
    assert.match(m, new RegExp(`${t}_lien_type_check\\s+check \\(lien_type in \\([^)]*'costume'\\)\\)`), t);
  }
});

test('un seul jeton ouvre les trois volets, et seulement eux', () => {
  const data = lire('src/lib/partage/data.ts');
  assert.match(data, /export const VOLETS_COSTUME = \["documents", "tenues", "essayages"\] as const;/);
  // Une page accepte son type, plus le lien costume si elle est l'un de ses volets : jamais le lien réal du casting.
  assert.match(data, /\(VOLETS_COSTUME as readonly string\[\]\)\.includes\(type\) \? \[type, "costume"\] : \[type\]/);
  assert.match(data, /\.eq\("token", token\)\s+\.in\("type", typesAcceptes\(type\)\)/);
  // Réglages lus sur la ligne du lien costume lui-même.
  assert.match(data, /q\.eq\("token", filtre\.token\)\.in\("type", typesAcceptes\(filtre\.type\)\)/);
  assert.match(lire('src/lib/tenues/data.ts'), /\.eq\("token", token\)\.in\("type", \["tenues", "costume"\]\)/);
});

test('page costume : publique, trois onglets, non indexée, aperçu gardé d\'un onglet à l\'autre', () => {
  for (const f of ['src/middleware.ts', 'src/components/app-shell.tsx']) assert.match(lire(f), /"\/partage\/costume"/, f);
  const page = lire('src/app/partage/costume/[token]/page.tsx');
  assert.match(page, /resolvePartageToken\(token, "costume"\)/);
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  // Les onglets sont une brique à part, reprise en haut des trombis et des fiches.
  assert.match(page, /<OngletsCostume token=\{token\} projetId=\{projet\.id\} actif=\{onglet\} lang=\{lang\} apercu=\{apercu\} \/>/);
  const onglets = lire('src/components/partage/onglets-costume.tsx');
  assert.match(onglets, /VOLETS_COSTUME\.map\(/);
  assert.match(onglets, /aria-current=\{courant \? "page" : undefined\}/);
  assert.match(onglets, /href=\{accueilLien\(token, v, true, lang, apercu\)\}/);
  for (const c of ['<ContenuDocuments', '<ContenuTenuesCostume', '<ContenuEssayages', '<PresencePartage']) assert.ok(page.includes(c), c);
  assert.match(page, /\$\{apercu \? "&apercu=1" : ""\}/);
  // Les mêmes contenus servent aux pages d'origine : rien n'est dupliqué.
  assert.match(lire('src/app/partage/documents/[token]/page.tsx'), /<ContenuDocuments token=\{token\} share=\{share\} lang=\{lang\} apercu=/);
  assert.match(lire('src/app/partage/essayages/[token]/page.tsx'), /<ContenuEssayages token=\{token\} projet=\{projet\} lang=\{lang\} confirmesSeulement=\{projet\.lienCostume\} \/>/);
  assert.match(lire('src/app/partage/tenues/[token]/page.tsx'), /<ContenuTenuesCostume token=\{token\}/);
});

test('documents imprimables ouverts par le lien costume : le retour ramène à ses onglets', () => {
  // Depuis un trombi ou des fiches : retour au booking de la même journée, dans l'espace costume si le lien en vient.
  assert.match(lire('src/components/partage/onglets-documents.tsx'), /href=\{adresseJournee\(token, date, share\.costume, lang, apercu\)\}/);
  assert.match(lire('src/lib/partage/data.ts'), /return costume \? `\/partage\/costume\/\$\{token\}\?onglet=documents&\$\{suite\}` : `\/partage\/documents\/\$\{token\}\?\$\{suite\}`;/);
  for (const f of ['src/app/partage/essayages/[token]/planning/page.tsx', 'src/app/partage/essayages/[token]/fiches/page.tsx']) {
    assert.match(lire(f), /href=\{accueilLien\(token, "essayages", projet\.lienCostume, lang\)\}/, f);
  }
});

test('suivi : visites et commentaires rattachés au lien costume', () => {
  const s = lire('src/lib/partage/suivi.ts');
  assert.match(s, /\["casting", "documents", "essayages", "tenues", "costume"\]\.includes\(lien\.type\)/);
  assert.match(s, /costume: "le lien costume"/);
});

test('page Partage : tous les types de lien, lus sans coupure à 1000 lignes', () => {
  const c = lire('src/lib/partage/liens-actifs.ts');
  for (const t of ['"partage_liens"', '"partage_journee_liens"', '"liens_validation"']) assert.ok(c.includes(`lire<`) && c.includes(t), t);
  assert.match(c, /projetIds === null\s+\? await fetchAll</);
  assert.match(c, /: await lireParLots</);
  assert.match(c, /\.order\("created_at"\)\.order\("id"\)\.range\(from, to\)/);
  // La page ne charge que les projets accessibles ; sans compte, aucun.
  const page = lire('src/app/partage/page.tsx');
  assert.match(page, /const accessibleIds = profile \? await getAccessibleProjetIds\(profile\) : \[\];/);
  assert.match(page, /chargerLiensActifs\(accessibleIds, origin\)/);
});

test('page Partage : aperçu, réglages en fenêtre, coupure et nouvelle adresse toujours confirmées', () => {
  const e = lire('src/components/partage/liens-actifs.tsx');
  assert.match(e, /<a href=\{lien\.apercu\} target="_blank" rel="noopener noreferrer"/);
  assert.match(e, /<Modale titre="Couper ce lien \?"/);
  assert.match(e, /Oui, couper le lien/);
  assert.match(e, /Oui, changer l&apos;adresse/);
  // Aucune action directe sur le bouton de la ligne : il ouvre la fenêtre.
  assert.match(e, /onCouper=\{\(\) => setFenetre\(\{ cle: l\.cle, mode: "couper" \}\)\}/);
  assert.doesNotMatch(e, /onClick=\{\(\) => couper\(l\)\}/);
  assert.match(e, /＋ Lien costume/);
  assert.match(e, /archiver un projet ne\s+coupe pas ses liens/);
});

test('règles : résumés en toutes lettres', () => {
  const tout = { contacts: true, age: true, ville: true, autresDates: true, notes: true, commentairesProfil: true };
  assert.deepEqual(resumeDoc('documents', tout).masque, []);
  assert.ok(!resumeDoc('documents', tout).montre.includes('notes des essayages'));
  const r = resumeDoc('costume', { ...tout, contacts: false, notes: false });
  assert.deepEqual(r.masque, ['téléphone et email', 'notes des essayages']);
  assert.equal(r.montre[0], 'nom, photos, mensurations');
  assert.deepEqual(resumeJournee(false).masque, ['téléphone et email']);
  assert.equal(phraseActivite({ visiteurs: 0, enLigne: 0, commentaires: 0 }), "Personne ne l'a encore ouvert");
  assert.equal(phraseActivite({ visiteurs: 3, enLigne: 1, commentaires: 2 }), 'Ouvert par 3 personnes · 1 en ligne · 2 commentaires');
  assert.equal(phraseActivite({ visiteurs: 1, enLigne: 0, commentaires: 1 }), 'Ouvert par 1 personne · 1 commentaire');
  // Seul le lien réal est rangé côté Casting.
  assert.deepEqual(ORDRE_GENRES.filter((g) => GENRES[g].famille === 'casting'), ['casting']);
});

test('règles : rangement par projet, filtres, projets archivés', () => {
  const projets = [
    { id: 'b', nom: 'Été', archive: false },
    { id: 'a', nom: 'Bluebird', archive: false },
    { id: 'c', nom: 'Vieux film', archive: true },
    { id: 'd', nom: 'Zéro lien archivé', archive: true },
    { id: 'e', nom: 'Sans lien', archive: false },
  ];
  const lien = (cle, projetId, genre, titre = genre) => ({ cle, projetId, genre, titre, url: '', apercu: '', creeLe: null, montre: [], masque: [], visiteurs: 0, enLigne: 0, commentaires: 0, derniereVisite: null });
  const liens = [lien('1', 'b', 'casting'), lien('2', 'b', 'documents'), lien('3', 'b', 'costume'), lien('4', 'a', 'journee', 'Journée du 16'), lien('5', 'a', 'journee', 'Journée du 15'), lien('6', 'c', 'essayages')];

  const tout = rangerLiens(projets, liens);
  // Alphabétique ; un projet archivé reste visible tant qu'un lien y est ouvert ; sans lien, absent par défaut.
  assert.deepEqual(tout.map((p) => p.nom), ['Bluebird', 'Été', 'Vieux film']);
  assert.deepEqual(tout[1].liens.map((l) => l.genre), ['costume', 'documents', 'casting']);
  assert.deepEqual(tout[0].liens.map((l) => l.titre), ['Journée du 15', 'Journée du 16']);

  assert.deepEqual(rangerLiens(projets, liens, { sansLien: true }).map((p) => p.nom), ['Bluebird', 'Été', 'Sans lien', 'Vieux film']);
  assert.deepEqual(rangerLiens(projets, liens, { genre: 'costume', sansLien: true }).map((p) => p.nom), ['Été']);
  assert.deepEqual(rangerLiens(projets, liens, { recherche: 'ete' }).map((p) => p.nom), ['Été']);
});

// 11/12/2026, Loïc : « dans trombis et fiches pour tout le monde ce serait bien de faire en onglet et pas que ça parte
// dans une autre fenêtre. Et que ce soit toujours rangé par fonction et cachet : silhouettes et doublures d'abord,
// puis groupes de figurants (tous les passants puis tous les clients de bar, etc.) ».
test('trombis et fiches : des onglets en haut de la page, jamais une autre fenêtre', () => {
  const onglets = lire('src/components/partage/onglets-documents.tsx');
  assert.match(onglets, /share\.costume && <OngletsCostume token=\{token\} projetId=\{projet\.id\} actif="documents"/);
  // (14/12/2026 : la catégorie choisie — silhouettes, doublures, figurant·es — suit d'une journée à l'autre.)
  assert.match(onglets, /href=\{adresseDocument\(token, actif, j\.date, lang, apercu, false, \{ famille \}\)\}/);
  assert.match(onglets, /\(\["trombis", "fiches"\] as const\)\.map/);
  assert.match(onglets, /className="print-hide flex flex-col gap-4"/);
  assert.match(onglets, /<NeViennentPlus liste=\{sorties\.nomsParDate\.get\(date\)\}/);
  for (const [f, actif] of [['trombis', 'trombis'], ['fiches', 'fiches']]) {
    const src = lire(`src/app/partage/documents/[token]/${f}/page.tsx`);
    assert.match(src, new RegExp(`<OngletsDocuments token=\\{token\\} share=\\{share\\} date=\\{date\\} actif="${actif}" lang=\\{lang\\} apercu=\\{apercu\\} famille=\\{famille\\} />`), f);
    assert.doesNotMatch(src, /target="_blank"/, f);
    assert.match(src, /getConfirmedBookings\(projet\.id, date\)/, f);
  }
  assert.doesNotMatch(lire('src/components/partage/contenu-documents.tsx'), /target="_blank"/);
});

// 11/12/2026, Loïc : « j'aimerais que ce soit un peu un aperçu du booking avec possibilité de télécharger les trombis
// et les fiches mensu ».
test('aperçu du booking : journée choisie, confirmé·es rangé·es, trombi et fiches à télécharger', async () => {
  const { journeeAffichee } = await import('../src/lib/partage/journee-affichee.ts');
  const dates = ['2026-12-16', '2026-12-10', '2026-12-15'];
  assert.equal(journeeAffichee(dates, undefined, '2026-12-11'), '2026-12-15');
  assert.equal(journeeAffichee(dates, undefined, '2026-12-15'), '2026-12-15');
  assert.equal(journeeAffichee(dates, undefined, '2026-12-20'), '2026-12-16');
  assert.equal(journeeAffichee(dates, '2026-12-10', '2026-12-11'), '2026-12-10');
  // Une date qui n'est pas une journée du projet n'est jamais suivie.
  assert.equal(journeeAffichee(dates, '2027-01-01', '2026-12-11'), '2026-12-15');
  assert.equal(journeeAffichee([], '2026-12-10', '2026-12-11'), null);

  const contenu = lire('src/components/partage/contenu-documents.tsx');
  // Un lien d'une seule journée ne suit jamais une autre date.
  assert.match(contenu, /const date = dateLock \?\? journeeAffichee\(/);
  // Seulement les confirmé·es, dans l'ordre du trombi.
  assert.match(contenu, /rangerParCachetEtFonction\(await getConfirmedBookings\(projet\.id, date\)/);
  // Réglages du lien respectés : contacts, âge, ville.
  assert.match(contenu, /showContacts && f\.telephone && \(/);
  assert.match(contenu, /showContacts && f\.email && \(/);
  assert.match(contenu, /options\.age \? computeAge/);
  assert.match(contenu, /options\.ville \? f\.ville : null/);
  // Téléchargement direct : la page du document s'ouvre et son PDF part tout seul.
  assert.match(contenu, /adresseDocument\(token, "trombis", date, lang, apercu, true\)/);
  assert.match(contenu, /adresseDocument\(token, "fiches", date, lang, apercu, true\)/);
  assert.match(contenu, /<NeViennentPlus liste=\{sorties\.nomsParDate\.get\(date\)\}/);
  assert.match(lire('src/lib/partage/data.ts'), /telecharger \? "&telecharger=1" : ""/);
  for (const f of ['trombis', 'fiches']) {
    assert.match(lire(`src/app/partage/documents/[token]/${f}/page.tsx`), /auto=\{telecharger === "1"\}/, f);
  }
  const bouton = lire('src/components/documents/download-pdf-button.tsx');
  // Une seule fois : l'adresse perd son ?telecharger=1 avant la génération.
  assert.match(bouton, /adresse\.searchParams\.delete\("telecharger"\)/);
  assert.match(bouton, /if \(!auto \|\| lance\.current\) return;/);
  // Le retour depuis un trombi ramène au booking de la même journée.
  assert.match(lire('src/components/partage/onglets-documents.tsx'), /href=\{adresseJournee\(token, date, share\.costume, lang, apercu\)\}/);
  // Lien costume : le rôle « Costumes » est proposé d'office à la première ouverture.
  assert.match(lire('src/app/partage/costume/[token]/page.tsx'), /<PresencePartage token=\{token\} lang=\{lang\} costume \/>/);
  assert.match(lire('src/components/partage/visiteur.tsx'), /r\.startsWith\("Costume"\)/);
});

test('ordre des trombis et fiches : silhouettes, doublures, puis figurant·es par fonction', async () => {
  const { rangerParCachetEtFonction, cleGroupe } = await import('../src/lib/documents/ordre.ts');
  const p = (prenom, nom, cachet, fonction) => ({ prenom, nom, cachet, fonction });
  const ranges = rangerParCachetEtFonction(
    [
      p('Zoé', 'Martin', 'Figurant', 'Passant'),
      p('Ali', 'Benali', 'Figurant', 'Client de bar'),
      p('Léa', 'Durand', 'Doublure simple', 'Doublure Paul'),
      p('Tom', 'Abel', 'Figurant', 'Passant'),
      p('Eva', 'Zola', 'Silhouette', 'Policier'),
      p('Noé', 'Costa', 'Figurant', 'client de bar'),
      p('Lou', 'Roux', 'Figurant', null),
      p('Max', 'Petit', null, 'Serveur'),
      p('Ida', 'Blanc', 'Silhouette parlante', 'Juge'),
    ],
    (x) => x
  );
  assert.deepEqual(
    ranges.map((x) => `${x.nom} (${x.cachet ?? '—'} · ${x.fonction ?? '—'})`),
    [
      'Zola (Silhouette · Policier)',
      'Blanc (Silhouette parlante · Juge)',
      'Durand (Doublure simple · Doublure Paul)',
      'Benali (Figurant · Client de bar)',
      'Costa (Figurant · client de bar)',
      'Abel (Figurant · Passant)',
      'Martin (Figurant · Passant)',
      'Roux (Figurant · —)',
      'Petit (— · Serveur)',
    ]
  );
  // « Client de bar » et « client de bar » : un seul groupe.
  assert.equal(cleGroupe(p('', '', 'Figurant', 'Client de bar')), cleGroupe(p('', '', 'Figurant', 'client de bar ')));
  for (const f of ['trombis', 'fiches']) assert.match(lire(`src/app/partage/documents/[token]/${f}/page.tsx`), /rangerParCachetEtFonction\(/, f);
  // L'ordre ne dépend plus de la case « Fonction » : un intertitre par cachet et fonction.
  // (14/12/2026 : la mise en pages se fait catégorie par catégorie, chacune sur ses propres feuilles.)
  const trombi = lire('src/app/partage/documents/[token]/trombis/page.tsx');
  assert.match(trombi, /const items = rangerPourTrombi\(bookings, lang\);/);
  assert.match(trombi, /remplirFeuilles\(g\.membres, \(i\) => i\.groupe, lignes\)/);
});

// 11/12/2026, Loïc : « faudra que ça garde la trace des gens annulés, supprimés, désistés, pour qu'elles ne continuent
// pas à essayer de les contacter » ; « ça doit toujours suivre l'évolution des gens confirmés. On ne doit pas voir des
// gens qui sont PER » ; « dans les propositions de tenues, mettre les numéros de tél et mail ».
test('journal des sorties : table protégée, écrite par la base à chaque annulation ou suppression', () => {
  const m = lire('supabase/migrations/20261211000003_booking_sorties.sql');
  assert.match(m, /create table public\.booking_sorties/);
  assert.match(m, /alter table public\.booking_sorties enable row level security/);
  assert.match(m, /grant all on public\.booking_sorties to service_role/);
  assert.doesNotMatch(m.replace(/--[^\n]*/g, ''), /to anon/);
  assert.match(m, /after update of statut on public\.bookings/);
  assert.match(m, /after delete on public\.bookings/);
  // Projet ou fiche supprimés (cascade) : pas de trace orpheline, donc pas d'erreur.
  assert.match(m, /if exists \(select 1 from public\.projets where id = old\.projet_id\)\s+and exists \(select 1 from public\.figurants where id = old\.figurant_id\)/);
  assert.match(m, /references public\.figurants \(id\) on delete cascade/);
});

test('qui ne vient plus, et qui l\'équipe costume voit', async () => {
  const { calculerSorties, visibleCostumeJournee, visibleCostumeProjet, cleSortie } = await import('../src/lib/bookings/sorties-regles.ts');
  const J1 = '2026-12-15', J2 = '2026-12-16';
  const b = (figurantId, date, statut) => ({ figurantId, date, statut });
  const tr = (figurantId, date, statutAvant, motif, le) => ({ figurantId, date, statutAvant, motif, le });
  const s = calculerSorties(
    [
      b('conf', J1, 'confirmé'),
      b('per', J1, 'envoyé'),
      b('desiste', J1, 'indisponible'),
      b('per-annule', J1, 'annulé'),
      b('deux-jours', J1, 'annulé'),
      b('deux-jours', J2, 'confirmé'),
      b('rebooke', J1, 'confirmé'),
    ],
    [
      tr('desiste', J1, 'confirmé', 'indisponible', '2026-12-10T10:00:00Z'),
      tr('per-annule', J1, 'envoyé', 'annulé', '2026-12-10T11:00:00Z'),
      tr('deux-jours', J1, 'confirmé', 'annulé', '2026-12-10T12:00:00Z'),
      tr('supprime', J1, 'confirmé', 'supprimé', '2026-12-10T13:00:00Z'),
      // Annulé puis rebooké et reconfirmé le même jour : la vieille trace ne compte plus.
      tr('rebooke', J1, 'confirmé', 'annulé', '2026-12-09T09:00:00Z'),
    ]
  );
  assert.equal(s.parCle.get(cleSortie('desiste', J1)), 'indisponible');
  assert.equal(s.parCle.get(cleSortie('supprime', J1)), 'supprimé');
  assert.equal(s.parCle.has(cleSortie('rebooke', J1)), false);
  assert.equal(s.parCle.has(cleSortie('conf', J1)), false);
  // « Ne viennent plus » d'une journée : seulement celles et ceux qui avaient été confirmés.
  assert.deepEqual((s.confirmesSortis.get(J1) ?? []).map((x) => x.figurantId).sort(), ['desiste', 'deux-jours', 'supprime']);
  // Quelqu'un qui garde une autre journée n'est pas sorti du projet.
  assert.equal(s.duProjet.has('deux-jours'), false);
  assert.equal(s.duProjet.get('desiste'), 'indisponible');

  // Journée : les confirmé·es, plus celles et ceux qui l'ont été et ne viennent plus. Jamais une personne en PER.
  assert.equal(visibleCostumeJournee(s, 'conf', J1), true);
  assert.equal(visibleCostumeJournee(s, 'desiste', J1), true);
  assert.equal(visibleCostumeJournee(s, 'supprime', J1), true);
  assert.equal(visibleCostumeJournee(s, 'per', J1), false);
  assert.equal(visibleCostumeJournee(s, 'per-annule', J1), false);
  assert.equal(visibleCostumeJournee(s, 'deux-jours', J2), true);
  // Projet (essayages) : même règle ; une personne sans aucun booking (essayage seul) reste visible.
  assert.equal(visibleCostumeProjet(s, 'conf'), true);
  assert.equal(visibleCostumeProjet(s, 'per'), false);
  assert.equal(visibleCostumeProjet(s, 'per-annule'), false);
  assert.equal(visibleCostumeProjet(s, 'supprime'), true);
  assert.equal(visibleCostumeProjet(s, 'jamais-booke'), true);
});

test('espace costume : confirmé·es seulement, sorties écrites en toutes lettres, contacts selon le réglage', () => {
  const tenues = lire('src/lib/tenues/data.ts');
  assert.match(tenues, /confirmesSeulement \? toutes\.filter\(\(d\) => visibleCostumeJournee\(sorties, d\.figurant_id, d\.date\)\) : toutes/);
  // Téléphone et email : lus seulement si le lien les montre, et jamais pour quelqu'un qui ne vient plus.
  assert.match(tenues, /figurants\(prenom, nom\$\{contacts \? ", telephone, email" : ""\}\)/);
  assert.match(tenues, /telephone: contacts && !motif \? d\.figurants\?\.telephone \?\? null : null/);
  const contenu = lire('src/components/tenues/contenu-tenues-costume.tsx');
  assert.match(contenu, /const \{ contacts \} = await getDocOptions\(\{ token, type: "tenues" \}\)/);
  assert.match(contenu, /\{ contacts, confirmesSeulement: true \}/);
  const fiche = lire('src/components/tenues/suivi-tenues.tsx');
  assert.match(fiche, /Ne vient plus ce jour-là \(\{d\.sortie\}\) — ne plus contacter\./);
  assert.match(fiche, /href=\{`tel:\$\{d\.telephone/);
  assert.match(fiche, /peutEcrire=\{ecrireAuxSortis \|\| !d\.sortie\}/);
  assert.match(lire('src/components/tenues/suivi-tenues-costume.tsx'), /ecrireAuxSortis=\{false\}/);
  assert.match(lire('src/lib/tenues/public-actions.ts'), /sorties\.parCle\.has\(cleSortie\(demande\.figurant_id, demande\.date\)\)\) return \{ error:/);
  // Essayages du lien costume : même règle, sur la liste, le planning et les fiches.
  assert.match(lire('src/components/partage/contenu-essayages.tsx'), /!confirmesSeulement \|\| !e\.figurants \|\| visibleCostumeProjet\(sorties, e\.figurants\.id\)/);
  for (const f of ['planning', 'fiches']) assert.match(lire(`src/app/partage/essayages/[token]/${f}/page.tsx`), /projet\.lienCostume \? await sortiesDuProjet\(projet\.id\) : null/, f);
  // Les autres dates d'une personne sur un lien public : seulement celles où elle est confirmée.
  const docs = lire('src/lib/documents/data.ts');
  const fn = docs.slice(docs.indexOf('export async function getProjetBookingDatesByFigurant'));
  assert.match(fn.slice(0, fn.indexOf('\nexport ')), /\.eq\("statut", "confirmé"\)/);
  // Le lien des propositions de tenues a lui aussi son réglage « Téléphone et email ».
  assert.match(lire('src/components/partage/partage-doc-options.tsx'), /tenues: \[\{ cle: "contacts", libelle: "Téléphone et email" \}\]/);
});
