import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heuresDesCreneaux, indexDeLaPause, lirePause, chevauchePause, pauseDe } from '../src/lib/casting-presentiel/pause.ts';

const lire = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const hhmm = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
const fd = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

test('pause déjeuner (16/12) : aucun créneau généré pendant la pause, l’après-midi reprend à la fin de la pause', () => {
  const pause = { debut: '13:00', fin: '14:00' };
  assert.deepEqual(heuresDesCreneaux(9 * 60, 17 * 60, 60, pause).map(hhmm), ['09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00']);
  assert.deepEqual(heuresDesCreneaux(9 * 60, 17 * 60, 60, null).length, 8);
  // Créneaux de 45 min : celui de 12:45 mordrait sur la pause, on repart à 14:00.
  assert.deepEqual(heuresDesCreneaux(12 * 60, 15 * 60, 45, pause).map(hhmm), ['12:00', '14:00']);
  assert.equal(chevauchePause(12 * 60, 13 * 60, pause), false);
  assert.equal(chevauchePause(13 * 60 + 30, 14 * 60 + 30, pause), true);
});

test('pause déjeuner : formulaire (case + heures) et place parmi les créneaux', () => {
  assert.deepEqual(lirePause(fd({ pause_debut: '13:00', pause_fin: '14:00' })), { pause: null });
  assert.deepEqual(lirePause(fd({ avec_pause: 'on', pause_debut: '13:00', pause_fin: '14:00' })), { pause: { debut: '13:00', fin: '14:00' } });
  assert.ok('error' in lirePause(fd({ avec_pause: 'on', pause_debut: '14:00', pause_fin: '13:00' })));
  assert.ok('error' in lirePause(fd({ avec_pause: 'on', pause_debut: '', pause_fin: '14:00' })));
  assert.deepEqual(pauseDe('13:00:00', '14:00:00'), { debut: '13:00', fin: '14:00' });
  assert.equal(pauseDe(null, '14:00:00'), null);
  const creneaux = ['09:00:00', '12:00:00', '14:00:00'].map((heure_debut) => ({ heure_debut }));
  assert.equal(indexDeLaPause(creneaux, { debut: '13:00', fin: '14:00' }), 2);
  assert.equal(indexDeLaPause(creneaux, { debut: '18:00', fin: '19:00' }), 3);
});

test('pause déjeuner : enregistrée sur la journée, affichée sur le planning (liste et trombi)', () => {
  const migration = lire('../supabase/migrations/20261216000002_pause_dejeuner_presentiel.sql');
  assert.match(migration, /add column if not exists pause_debut time/);
  assert.match(migration, /pause_fin > pause_debut/);
  const actions = lire('../src/lib/casting-presentiel/actions.ts');
  assert.match(actions, /heuresDesCreneaux\(startTotal, endTotal, dureeMinutes, pause\)/);
  assert.match(actions, /export async function enregistrerPausePresentiel\(/);
  const planning = lire('../src/app/casting/presentiel/journee/planning/page.tsx');
  assert.match(planning, /pause_debut, pause_fin/);
  assert.equal(planning.split('🍽 Pause déjeuner').length - 1, 3);
  const panneau = lire('../src/components/essayages/creneaux-panel.tsx');
  assert.match(panneau, /Retirer la pause déjeuner de cette journée \?/);
});

test('le planning du présentiel s’ouvre dans le même onglet', () => {
  const journee = lire('../src/components/casting-presentiel/journee-contenu.tsx');
  const bouton = journee.slice(journee.indexOf('/casting/presentiel/journee/planning'), journee.indexOf('📄 Planning (PDF)'));
  assert.doesNotMatch(bouton, /target="_blank"/);
  assert.doesNotMatch(journee, /nouvel onglet/);
});
