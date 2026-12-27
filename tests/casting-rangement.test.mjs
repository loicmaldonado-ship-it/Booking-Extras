// Rangement des profils d'un rôle par statut (À traiter, Incomplet, Complet…), du plus urgent au plus avancé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const charger = (chemin, mocks = {}) => {
  const js = ts.transpileModule(readFileSync(new URL(chemin, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const ex = {};
  new Function('require', 'exports', js)((n) => { assert.ok(n in mocks, 'require ' + n); return mocks[n]; }, ex);
  return ex;
};
const bookingsTypes = charger('../src/lib/bookings/types.ts');
const castingTypes = charger('../src/lib/casting/types.ts', {
  '@/lib/bookings/types': bookingsTypes,
  '@/lib/format-date': { formatDateShort: (d) => d, formatDateLong: (d) => d },
});
const vueGlobale = charger('../src/lib/casting/vue-globale.ts');
const { grouperParStatut, grouperParMode, selftapeEnvoyee, envoyesDabord, ORDRE_AVANCEMENT } = charger('../src/lib/casting/rangement.ts', { './types': castingTypes, './vue-globale': vueGlobale });
const plain = (x) => JSON.parse(JSON.stringify(x));
const e = (id, statut) => ({ id, statut });

test('un groupe par statut présent, du plus urgent au plus avancé, avec le libellé du casting', () => {
  const groupes = plain(grouperParStatut([e('a', 'valide'), e('b', 'proposé'), e('c', 'envoyé'), e('d', 'attente_validation'), e('e', 'confirmé')]));
  assert.deepEqual(groupes.map((g) => g.label), ['À traiter', 'Incomplet', 'Complet', 'Validé', 'CONFIRMÉ']);
  assert.deepEqual(groupes.map((g) => g.statut), ['envoyé', 'proposé', 'attente_validation', 'valide', 'confirmé']);
});

test('l\'ordre reçu (alphabétique) est conservé à l\'intérieur d\'un groupe ; aucun profil perdu ni dupliqué', () => {
  const entrees = [e('a', 'proposé'), e('b', 'envoyé'), e('c', 'proposé'), e('d', 'envoyé'), e('f', 'proposé')];
  const groupes = plain(grouperParStatut(entrees));
  assert.deepEqual(groupes.find((g) => g.statut === 'proposé').entries.map((x) => x.id), ['a', 'c', 'f']);
  assert.deepEqual(groupes.find((g) => g.statut === 'envoyé').entries.map((x) => x.id), ['b', 'd']);
  assert.deepEqual(groupes.flatMap((g) => g.entries.map((x) => x.id)).sort(), ['a', 'b', 'c', 'd', 'f']);
});

test('les groupes vides n\'existent pas ; un rôle sans profil n\'a aucun groupe', () => {
  assert.deepEqual(plain(grouperParStatut([])), []);
  assert.equal(grouperParStatut([e('a', 'valide')]).length, 1);
});

test('un statut inconnu va en fin de liste au lieu de disparaître', () => {
  const groupes = plain(grouperParStatut([e('a', 'statut_futur'), e('b', 'valide')]));
  assert.deepEqual(groupes.map((g) => g.statut), ['valide', 'statut_futur']);
  assert.equal(groupes[1].entries[0].id, 'a');
});

test('tous les statuts du casting ont une place dans l\'ordre d\'avancement', () => {
  const tous = castingTypes.CASTING_STATUTS.map((s) => s.value);
  assert.deepEqual(plain(tous).filter((s) => !ORDRE_AVANCEMENT.includes(s)), []);
  assert.equal(new Set(ORDRE_AVANCEMENT).size, ORDRE_AVANCEMENT.length, 'pas de doublon');
});

test('avec « tous les statuts » : les 15 statuts ont leur groupe, vides compris, dans l\'ordre d\'avancement', () => {
  const groupes = plain(grouperParStatut([e('a', 'valide'), e('b', 'envoyé')], { tousLesStatuts: true }));
  assert.deepEqual(groupes.map((g) => g.statut), ORDRE_AVANCEMENT);
  assert.deepEqual(groupes.filter((g) => g.entries.length).map((g) => g.statut), ['envoyé', 'valide']);
  assert.equal(groupes.find((g) => g.statut === 'a_relancer').entries.length, 0);
  assert.equal(groupes.find((g) => g.statut === 'a_relancer').label, 'À relancer');
  // Sans l'option : seulement les statuts présents (comportement d'avant).
  assert.equal(grouperParStatut([e('a', 'valide')]).length, 1);
  // Un rôle vide montre quand même tous les statuts ; aucun profil perdu avec un statut inconnu.
  assert.equal(grouperParStatut([], { tousLesStatuts: true }).length, ORDRE_AVANCEMENT.length);
  assert.equal(grouperParStatut([e('x', 'statut_futur')], { tousLesStatuts: true }).at(-1).entries[0].id, 'x');
});

test('rangement Selftape / Présentiel : selftapes, puis chaque jour dans l\'ordre (par heure), puis jour pas choisi', () => {
  const { grouperParMode } = charger('../src/lib/casting/rangement.ts', { './types': castingTypes, './vue-globale': vueGlobale });
  const m = (id, mode) => ({ id, mode, figurant_id: id });
  const places = {
    b: { date: '2026-12-18', dateLabel: 'Ven. 18/12', heureDebut: '11:00' },
    c: { date: '2026-12-17', dateLabel: 'Jeu. 17/12', heureDebut: '10:30' },
    d: { date: '2026-12-18', dateLabel: 'Ven. 18/12', heureDebut: '09:00' },
    f: { date: '2026-12-18', dateLabel: 'Ven. 18/12', heureDebut: null },
  };
  const groupes = plain(grouperParMode([m('a', 'selftape'), m('b', 'presentiel'), m('c', 'presentiel'), m('d', 'presentiel'), m('e', 'presentiel'), m('f', 'presentiel'), m('g', 'selftape')], (x) => places[x.id] ?? null));
  assert.deepEqual(groupes.map((g) => g.label), ['🎥 Selftape', '📅 Présentiel · Jeu. 17/12', '📅 Présentiel · Ven. 18/12', '📅 Présentiel · jour pas encore choisi']);
  assert.deepEqual(groupes.map((g) => g.entries.map((x) => x.id)), [['a', 'g'], ['c'], ['d', 'b', 'f'], ['e']]);
  assert.deepEqual(plain(grouperParMode([], () => null)), []);
  const section = readFileSync(new URL('../src/components/casting/casting-role-section.tsx', import.meta.url), 'utf8');
  assert.match(section, /\["mode", "Selftape \/ Présentiel"\]/);
});

test('statut « Créneau proposé » (jaune vif) partout, et accepté par la base pour Bookings, Casting et Présentiel', () => {
  const types = readFileSync(new URL('../src/lib/bookings/types.ts', import.meta.url), 'utf8');
  assert.match(types, /\{ value: "creneau_propose", label: "Créneau proposé", tone: "jaune" \}/);
  assert.ok(ORDRE_AVANCEMENT.includes('creneau_propose'));
  for (const f of ['../src/components/ui/status-select.tsx', '../src/components/ui/card.tsx', '../src/components/bookings/bookings-table.tsx', '../src/components/casting/casting-role-section.tsx']) {
    assert.match(readFileSync(new URL(f, import.meta.url), 'utf8'), /jaune: /, f);
  }
  const migration = readFileSync(new URL('../supabase/migrations/20261210000002_statut_creneau_propose.sql', import.meta.url), 'utf8');
  for (const t of ['bookings', 'casting_entries', 'casting_presentiel_entries']) {
    assert.match(migration, new RegExp(`alter table public\\.${t} add constraint ${t}_statut_check[^;]*'creneau_propose'[^;]*'a_rebooker'`));
  }
});

// 13/12/2026, Loïc : « une pastille sur les cartes des profils quand ils ont envoyé leur selftape et que ça les
// remonte […] le tri actif selon leur statut et le fait qu'ils ont envoyé pour les différencier ».
test('selftape envoyée : dans chaque statut, celles et ceux qui ont envoyé remontent en tête, ordre alphabétique gardé', () => {
  const s = (id, statut, submitted_at = null) => ({ id, statut, submitted_at });
  assert.equal(selftapeEnvoyee(s('a', 'valide', '2026-12-12T10:00:00Z')), true);
  assert.equal(selftapeEnvoyee(s('a', 'valide')), false);
  assert.equal(selftapeEnvoyee({ id: 'sans champ' }), false);
  const entrees = [s('a', 'valide'), s('b', 'valide', '2026-12-12T10:00:00Z'), s('c', 'proposé'), s('d', 'valide'), s('e', 'valide', '2026-12-10T08:00:00Z'), s('f', 'proposé')];
  const groupes = plain(grouperParStatut(entrees));
  // Le statut reste le premier critère ; l'envoi ne fait que ranger à l'intérieur.
  assert.deepEqual(groupes.map((g) => g.statut), ['proposé', 'valide']);
  assert.deepEqual(groupes.find((g) => g.statut === 'valide').entries.map((x) => x.id), ['b', 'e', 'a', 'd']);
  assert.deepEqual(groupes.find((g) => g.statut === 'proposé').entries.map((x) => x.id), ['c', 'f']);
  assert.deepEqual(plain(envoyesDabord(entrees)).map((x) => x.id), ['b', 'e', 'a', 'c', 'd', 'f']);
  // Rangement Selftape / Présentiel : même règle dans le groupe des selftapes.
  const parMode = plain(grouperParMode([{ id: 'a', mode: 'selftape' }, { id: 'b', mode: 'selftape', submitted_at: '2026-12-12T10:00:00Z' }], () => null));
  assert.deepEqual(parMode[0].entries.map((x) => x.id), ['b', 'a']);
});

test('carte et rôle : pastille « Selftape envoyée » sous le nom, compte par statut, bouton pour ne voir qu’elles', () => {
  const carte = readFileSync(new URL('../src/components/casting/casting-entry-manage-card.tsx', import.meta.url), 'utf8');
  assert.match(carte, /\{selftapeEnvoyee\(entry\) && \(/);
  // Texte et pictogramme (jamais la couleur seule), avec la date d'envoi.
  assert.match(carte, /🎥 Selftape envoyée · \{formatDayMonth\(entry\.submitted_at!\)\}/);
  const role = readFileSync(new URL('../src/components/casting/casting-role-section.tsx', import.meta.url), 'utf8');
  assert.match(role, /const entriesVues = entries\.filter\(\(e\) => \(!filtreEnvoyees \|\| selftapeEnvoyee\(e\)\) && \(!filtreAvis \|\| aCetAvis\(e, filtreAvis\)\)\);/);
  assert.match(role, /🎥 Selftapes envoyées \(\{nbEnvoyees\}\)/);
  assert.match(role, /aria-pressed=\{filtreEnvoyees\}/);
  assert.match(role, /selftape\{nbEnvoyeesDe\(g\.entries\) > 1 \? "s" : ""\} envoyée/);
});

test('Casting principal (16/12) : rangement « Lien réal / selftape » par défaut, comme la vue globale', () => {
  const { grouperParPartie } = charger('../src/lib/casting/rangement.ts', { './types': castingTypes, './vue-globale': vueGlobale });
  const p = (id, statut, x = {}) => ({ id, statut, ...x });
  const groupes = plain(
    grouperParPartie([
      p('a', 'valide', { visible_partage: true }),
      p('b', 'envoyé', { submitted_at: '2026-12-14T10:00:00Z', mode: 'selftape' }),
      p('c', 'proposé', { mode: 'selftape' }),
      p('d', 'attente_selftape', { mode: 'selftape' }),
      p('e', 'proposé', { mode: 'presentiel' }),
      p('f', 'proposé', { visible_partage: true }),
      p('g', 'proposé', { mode: 'selftape' }),
    ])
  );
  // Parties dans l'ordre de la vue globale, vides absentes ; dans une partie : statut (ordre de la vue globale), puis l'ordre reçu.
  assert.deepEqual(groupes.map((g) => [g.cle, g.entries.map((x) => x.id)]), [
    ['reel', ['f', 'a']],
    ['recue', ['b']],
    ['pas_recue', ['c', 'g', 'd']],
    ['presentiel', ['e']],
  ]);
  assert.equal(groupes[0].label, '👁️ Dans le lien réal');
  // Aucun titre ne passe par la seule couleur : chaque partie a son texte.
  assert.ok(groupes.every((g) => g.label && g.tone));
  const section = readFileSync(new URL('../src/components/casting/casting-role-section.tsx', import.meta.url), 'utf8');
  assert.match(section, /useState<Rangement>\("reel"\)/);
  assert.match(section, /\["reel", "Lien réal \/ selftape"\]/);
  // Nouvelle mémoire : le nouveau rangement s'applique une première fois à tout le monde.
  assert.match(section, /"casting-rangement-v2"/);
  assert.doesNotMatch(section, /"casting-rangement"\)/);
});
