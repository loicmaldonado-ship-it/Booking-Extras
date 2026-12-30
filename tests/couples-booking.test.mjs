import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const r = {};
new Function('exports', ts.transpileModule(lire('src/lib/bookings/couples-regles.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(r);

const ligne = (id, statut, partenaire = null) => ({ id: `b-${id}`, figurantId: id, statut, nom: id.toUpperCase(), partenaire });

// 30/12/2026, Loïc : « des warning, attention il manque le/la partenaire ».
test('couples : la journée avertit quand il manque le ou la partenaire, ou qu\'il ou elle ne vient plus', () => {
  const lignes = [
    ligne('ana', 'confirmé', { id: 'bob', nom: 'BOB', manuel: false }), // Bob n'est pas dans la journée
    ligne('cleo', 'confirmé', { id: 'dan', nom: 'DAN', manuel: true }),
    ligne('dan', 'annulé', { id: 'cleo', nom: 'CLEO', manuel: true }), // Dan ne vient plus
    ligne('eve', 'envoyé', { id: 'fred', nom: 'FRED', manuel: false }),
    ligne('fred', 'confirmé', { id: 'eve', nom: 'EVE', manuel: false }), // couple entier
    ligne('gus', 'indisponible', { id: 'hal', nom: 'HAL', manuel: false }), // Gus ne vient plus : il n'avertit de rien
    ligne('seul', 'confirmé'),
  ];
  assert.deepEqual(r.couplesIncomplets(lignes), [
    { id: 'b-ana', personne: 'ANA', partenaire: 'BOB', etat: 'absent' },
    { id: 'b-cleo', personne: 'CLEO', partenaire: 'DAN', etat: 'sorti' },
  ]);
  assert.equal(
    r.phraseIncomplets(r.couplesIncomplets(lignes)),
    '2 couples incomplets dans cette journée : il manque BOB (partenaire de ANA) ; DAN ne vient plus (partenaire de CLEO).'
  );
  assert.equal(r.phraseIncomplets([]), '');
  assert.equal(r.etatPartenaire(undefined), 'absent');
  assert.equal(r.etatPartenaire('a_rebooker'), 'sorti');
  assert.equal(r.etatPartenaire('PER'), 'present');
});

// 30/12/2026, Loïc : « une option où on peut mettre nous les couples aussi ».
test('couples : on forme un couple avec exactement deux personnes libres, on ne sépare que ceux posés par l\'équipe', () => {
  const libreA = ligne('a', 'confirmé');
  const libreB = ligne('b', 'confirmé');
  const manuelC = ligne('c', 'confirmé', { id: 'd', nom: 'D', manuel: true });
  const manuelD = ligne('d', 'confirmé', { id: 'c', nom: 'C', manuel: true });
  const candidature = ligne('e', 'confirmé', { id: 'f', nom: 'F', manuel: false });
  assert.equal(r.choixCouple([libreA, libreB]).former, true);
  assert.equal(r.choixCouple([libreA]).former, false);
  assert.equal(r.choixCouple([libreA, libreB, ligne('z', 'confirmé')]).former, false);
  assert.equal(r.choixCouple([libreA, manuelC]).former, false); // déjà en couple
  assert.equal(r.choixCouple([libreA, { ...libreB, figurantId: null }]).former, false); // ligne sans fiche
  // Les deux du même couple cochés : une seule séparation.
  assert.deepEqual(r.choixCouple([manuelC, manuelD]).separer.map((l) => l.figurantId), ['c']);
  assert.deepEqual(r.choixCouple([candidature]).separer, []);
});

// 30/12/2026, Loïc : « comment les couples sortiront sur le trombi si on a pas mis les fonctions couples ? »
test('couples : sur le trombi, le ou la partenaire vient juste après, sans toucher à l\'ordre des autres', () => {
  const couples = new Map([['a', 'm'], ['m', 'a'], ['c', 'x']]); // x n'est pas dans la liste
  const ordre = r.rapprocherPartenaires(['a', 'b', 'c', 'm', 'z'], (i) => i, (id) => couples.get(id));
  assert.deepEqual(ordre, ['a', 'm', 'b', 'c', 'z']);
  assert.deepEqual(r.rapprocherPartenaires(['a', 'b'], (i) => i, () => undefined), ['a', 'b']);

  const trombi = lire('src/lib/documents/trombi.ts');
  // Rapproché dans son groupe seulement, et la mention n'est écrite que si les deux sont dans le document.
  assert.match(trombi, /return p && presents\.has\(p\.id\) \? p : undefined;/);
  assert.match(trombi, /avecCouples\(\[\.\.\.items\]\.sort\(nomSort\), couples, presents\)\.map\(\(i\) => \(\{ \.\.\.i, headerLabel: label, groupCount: items\.length \}\)\)/);
  assert.match(lire('src/components/documents/trombi-grid.tsx'), /\{item\.couple && \(\s*<span className="[^"]*">👫 avec \{item\.couple\}<\/span>\s*\)\}/);
  const page = lire('src/app/bookings/documents/trombis/page.tsx');
  // Lus avec le reste (pas de requête à la suite), et la ligne en plus compte dans la hauteur de la carte.
  assert.match(page, /getConfirmedBookings\(projet_id, date, docStatut\.statuts\),\s*couplesDuProjet\(projet_id\),\s*\]\);/);
  assert.match(page, /champs: selectedFields\.size \+ \(items\.some\(\(i\) => i\.couple\) \? 1 : 0\)/);
});

test('couples : côté serveur, chaque geste vérifie l\'accès au projet et la table reste fermée aux comptes', () => {
  const actions = lire('src/lib/bookings/couples-actions.ts');
  for (const nom of ['mettreEnCouple', 'separerCouple', 'ajouterPartenaireALaJournee']) {
    const corps = actions.slice(actions.indexOf(`export async function ${nom}`));
    const fin = corps.indexOf('\nexport async function', 10);
    assert.match(fin > 0 ? corps.slice(0, fin) : corps, /await checkProjetAccess\(/, nom);
  }
  // Le ou la partenaire ajouté·e reprend fonction, cachet et horaire ; rien n'est envoyé (aucun envoi dans le fichier).
  assert.match(actions, /fonction: booking\.fonction,\s*cachet: booking\.cachet,\s*heure_convocation: booking\.heure_convocation,/);
  assert.doesNotMatch(actions, /sendMail|envoyer|recordBookingMessage/);
  // Une personne déjà en couple (candidature à deux ou couple posé) ne peut pas l'être deux fois.
  assert.match(actions, /couples\.parFigurant\.has\(id\) \|\| manuels\.has\(id\)/);

  const migration = lire('supabase/migrations/20261230000001_projet_couples.sql');
  assert.match(migration, /alter table public\.projet_couples enable row level security;/);
  assert.match(migration, /grant all on public\.projet_couples to service_role;/);
  assert.doesNotMatch(migration, /create policy/);
  assert.match(migration, /check \(figurant_a_id <> figurant_b_id\)/);

  const table = lire('src/components/bookings/bookings-table.tsx');
  assert.match(table, /const incomplets = couplesIncomplets\(rows\.map\(versLigneCouple\)\);/);
  assert.match(table, /⚠️ \{incomplets\.length\} couple/);
  assert.match(table, /👫 Mettre en couple/);
  assert.match(table, /✂️ Séparer le couple/);
  // La séparation passe par la fenêtre de confirmation du site.
  assert.match(table, /titre: `Séparer \$\{couplesSelection\.separer\.length > 1 \? "ces couples" : "ce couple"\}/);
  assert.match(lire('src/app/aide/page.tsx'), /👫 Mettre en couple/);
});
