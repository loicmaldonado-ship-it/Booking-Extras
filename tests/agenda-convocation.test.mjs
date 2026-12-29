import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const regles = {};
new Function('exports', ts.transpileModule(lire('src/lib/bookings/agenda-regles.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(regles);

const maintenant = new Date('2026-12-10T09:00:00Z');
const base = { uid: 'booking-abc', date: '2026-12-19', heure: '07:30:00', titre: 'Tournage — HG', lieu: '12, rue des Lilas; Paris', description: 'Convocation à 07h30 précises.\nFonction : Client de bar.', maintenant };

// 29/12/2026, Loïc : « Les 6 sont de bonnes idées » — 4. « Ajouter à mon agenda » : la journée (date, horaire, lieu)
// dans le calendrier du téléphone de la personne.
test('agenda : heure de Paris convertie, hiver comme été', () => {
  assert.equal(regles.parisVersUtc('2026-12-19', '07:30:00').toISOString(), '2026-12-19T06:30:00.000Z');
  assert.equal(regles.parisVersUtc('2026-07-01', '07:30').toISOString(), '2026-07-01T05:30:00.000Z');
  assert.equal(regles.parisVersUtc('2026-12-19', 'bientôt'), null);
  assert.equal(regles.parisVersUtc('19/12/2026', '07:30'), null);
});

test('agenda : événement d\'une heure à l\'heure de convocation, lieu, rappel la veille, texte échappé', () => {
  // Lignes dépliées (une ligne longue est coupée, la suite commence par une espace).
  const fiche = regles.ficheAgenda(base).replace(/\r\n /g, '');
  assert.match(fiche, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  assert.match(fiche, /\r\nUID:booking-abc@bookingextras\.fr\r\n/);
  assert.match(fiche, /\r\nDTSTART:20261219T063000Z\r\nDTEND:20261219T073000Z\r\n/);
  assert.match(fiche, /\r\nSUMMARY:Tournage — HG\r\n/);
  assert.match(fiche, /\r\nLOCATION:12\\, rue des Lilas\\; Paris\r\n/);
  assert.match(fiche, /\r\nDESCRIPTION:Convocation à 07h30 précises\.\\nFonction : Client de bar\.\r\n/);
  assert.match(fiche, /\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\n[^]*TRIGGER:-P1D\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n$/);
});

test('agenda : sans heure, la journée entière ; date illisible, pas de fiche ; lignes longues pliées', () => {
  const fiche = regles.ficheAgenda({ ...base, heure: null, lieu: null });
  assert.match(fiche, /\r\nDTSTART;VALUE=DATE:20261219\r\nDTEND;VALUE=DATE:20261220\r\n/);
  assert.doesNotMatch(fiche, /LOCATION/);
  assert.equal(regles.ficheAgenda({ ...base, date: 'demain' }), null);
  const longue = regles.ficheAgenda({ ...base, description: 'x'.repeat(200) });
  for (const ligne of longue.split('\r\n')) assert.ok(Array.from(ligne).length <= 61, ligne);
  assert.match(longue, /\r\n x+\r\n/);
  // Dernier jour du mois : le lendemain passe au mois suivant.
  assert.match(regles.ficheAgenda({ ...base, heure: null, date: '2026-12-31' }), /DTEND;VALUE=DATE:20270101/);
});

test('agenda : lu dans le booking d\'aujourd\'hui, jamais pour qui ne vient plus ; bouton sur la page « Bien reçu »', () => {
  const a = lire('src/lib/bookings/agenda.ts');
  assert.match(a, /const SORTIS = new Set\(\["indisponible", "a_annuler", "annulé", "a_rebooker"\]\);/);
  assert.match(a, /if \(!b \|\| SORTIS\.has\(b\.statut\)\) return null;/);
  // Projet confidentiel : jamais le vrai nom dans l'agenda.
  assert.match(a, /titre: `Tournage — \$\{projetNomPublic\(b\.projets, "Tournage"\)\}`/);
  // Le lieu de la journée prime sur celui du projet.
  assert.match(a, /lieu: journee\?\.lieu\?\.trim\(\) \|\| b\.projets\?\.lieu\?\.trim\(\) \|\| null/);
  const route = lire('src/app/recu/[token]/agenda/route.ts');
  assert.match(route, /"Content-Type": "text\/calendar; charset=utf-8"/);
  assert.match(route, /status: 404/);
  const page = lire('src/app/recu/[token]/page.tsx');
  assert.match(page, /\{journee && \([\s\S]*<AnchorButton href=\{`\/recu\/\$\{token\}\/agenda`\}[^>]*>\s*📅 Ajouter à mon agenda\s*<\/AnchorButton>/);
  assert.match(lire('src/app/aide/page.tsx'), /📅 Ajouter à mon agenda/);
});
