// Petit son des notifications (13/12/2026, demande de Loïc) : quand il joue, quand il se tait, et son réglage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// Charge le module avec une fausse page (mémoire du navigateur, horloge du son) pour l'exercer pour de vrai.
function charger() {
  const js = ts.transpileModule(lire('src/lib/son-notifs.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const memoire = new Map();
  const notes = [];
  const contextes = [];
  class FauxContexte {
    constructor() { contextes.push(this); }
    state = 'running';
    currentTime = 10;
    destination = {};
    resume() { return Promise.resolve(); }
    createOscillator() {
      const o = { type: '', frequency: { value: 0 }, connect() {}, start(t) { notes.push({ frequence: o.frequency.value, debut: t }); }, stop() {} };
      return o;
    }
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
    }
  }
  const window = {
    AudioContext: FauxContexte,
    localStorage: { getItem: (k) => (memoire.has(k) ? memoire.get(k) : null), setItem: (k, v) => memoire.set(k, String(v)) },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
  };
  const ex = {};
  const document = { hidden: false };
  new Function('exports', 'window', 'document', 'Event', js)(ex, window, document, class {});
  return { ...ex, memoire, notes, document, contexte: () => contextes.at(-1) };
}

test('du nouveau : jamais au premier relevé, oui pour une notification pas encore vue ou un compteur qui monte', () => {
  const { aDuNouveau } = charger();
  assert.equal(aDuNouveau(null, ['a', 'b'], 2), false, 'les notifications déjà là à l’ouverture ne sonnent pas');
  const avant = { ids: new Set(['a', 'b']), compte: 2 };
  assert.equal(aDuNouveau(avant, ['a', 'b'], 2), false, 'rien de nouveau');
  assert.equal(aDuNouveau(avant, ['a'], 1), false, 'marquer « lu » ne sonne pas');
  assert.equal(aDuNouveau(avant, ['a', 'b', 'c'], 3), true, 'une nouvelle notification');
  assert.equal(aDuNouveau(avant, ['b', 'c'], 2), true, 'une lue et une nouvelle entre deux relevés : le compteur ne bouge pas, mais ça sonne');
  assert.equal(aDuNouveau(avant, ['a', 'b'], 5), true, 'compteur qui monte sans détail (ligne regroupée)');
});

test('le son : deux notes, coupé par le réglage, un seul onglet joue, le bouton d’essai joue toujours', () => {
  const m = charger();
  assert.equal(m.sonActif(), true, 'activé au départ');
  m.jouerSonNotif();
  assert.deepEqual(m.notes.map((n) => n.frequence), [880, 1318.51]);
  assert.ok(m.notes[1].debut > m.notes[0].debut, 'la seconde note suit la première');
  // Un autre relevé (cloche + fenêtre d'équipe, ou un autre onglet) dans les secondes qui suivent : pas de doublon.
  m.jouerSonNotif();
  assert.equal(m.notes.length, 2);
  m.jouerSonNotif({ essai: true });
  assert.equal(m.notes.length, 4, 'le bouton « Écouter » joue toujours');
  m.reglerSon(false);
  assert.equal(m.sonActif(), false);
  m.memoire.delete('be:son-notifs-dernier');
  m.jouerSonNotif();
  assert.equal(m.notes.length, 4, 'son coupé : silence');
  m.reglerSon(true);
  m.jouerSonNotif();
  assert.equal(m.notes.length, 6);
  // Page pas encore touchée (son refusé par le navigateur) : silence, pour ne pas sonner plus tard au premier clic.
  m.contexte().state = 'suspended';
  m.memoire.delete('be:son-notifs-dernier');
  m.jouerSonNotif();
  assert.equal(m.notes.length, 6);
  m.jouerSonNotif({ essai: true });
  assert.equal(m.notes.length, 8, 'le bouton d’essai est un clic : il réveille le son et joue');
});

test('branchements : la cloche et la fenêtre d’équipe sonnent, le réglage est un bouton en toutes lettres, le guide en parle', () => {
  const cloche = lire('src/components/notifications-bell.tsx');
  // Seulement « À faire » : les lignes « Pour info » (candidatures, comptes créés) ne comptent pas pour le son.
  assert.match(cloche, /const lignesAFaire = panel\.rangement\.aFaire\.flatMap\(\(bloc\) => bloc\.lignes\);/);
  assert.match(cloche, /if \(aDuNouveau\(relevePrecedent\.current, idsNonLus, nonLusAFaire\)\) jouerSonNotif\(\);/);
  const blocSon = cloche.slice(cloche.indexOf('const lignesAFaire'), cloche.indexOf('relevePrecedent.current = {'));
  assert.doesNotMatch(blocSon, /pourInfo|ancien|unreadCount/);
  assert.match(cloche, /useEffect\(\(\) => preparerSon\(\), \[\]\);/);
  assert.match(cloche, /\{son \? "🔔 Son activé" : "🔕 Son coupé"\}/);
  assert.match(cloche, /aria-pressed=\{son\}/);
  assert.match(cloche, /\{sorte === "cloche" \? "▶ Notification" : "▶ Équipe"\}/);
  const equipe = lire('src/components/equipe-fil/fenetre-equipe.tsx');
  assert.equal(equipe.split('jouerSonNotif({ sorte: "equipe" })').length - 1, 2, 'nouveau message et nouveau rappel : le son de l’équipe');
  // Aucun fichier son : rien à télécharger.
  assert.doesNotMatch(lire('src/lib/son-notifs.ts'), /new Audio\(|\.mp3|\.wav/);
  const aide = lire('src/app/aide/page.tsx');
  assert.match(aide, /<UI>🔔 Son activé<\/UI>/);
  assert.match(aide, /<UI>▶ Notification<\/UI> et <UI>▶ Équipe<\/UI>/);
});

test('deux sons distincts : la cloche (deux notes) et l’équipe (trois notes plus graves)', () => {
  const m = charger();
  m.jouerSonNotif({ essai: true, sorte: 'equipe' });
  assert.deepEqual(m.notes.map((n) => n.frequence), [523.25, 659.25, 783.99]);
  assert.ok(m.notes.every((n, i) => i === 0 || n.debut > m.notes[i - 1].debut));
  m.jouerSonNotif({ essai: true, sorte: 'cloche' });
  assert.deepEqual(m.notes.slice(3).map((n) => n.frequence), [880, 1318.51]);
  // Sans précision : le son de la cloche.
  m.jouerSonNotif({ essai: true });
  assert.deepEqual(m.notes.slice(5).map((n) => n.frequence), [880, 1318.51]);
});

test('onglet caché : on relève encore si le son est activé, plus du tout s’il est coupé', () => {
  const m = charger();
  assert.equal(m.releveUtile(), true, 'onglet à l’écran');
  m.document.hidden = true;
  assert.equal(m.releveUtile(), true, 'caché, son activé : on relève pour pouvoir sonner');
  m.reglerSon(false);
  assert.equal(m.releveUtile(), false, 'caché, son coupé : aucun relevé en arrière-plan');
  m.document.hidden = false;
  assert.equal(m.releveUtile(), true, 'à l’écran, on relève toujours');
  assert.equal(m.RELEVE_CACHE_MS, 60_000);
});

test('un onglet jamais touché ne prend pas la place d’un onglet qui peut jouer', () => {
  const m = charger();
  m.jouerSonNotif({ essai: true }); // crée le contexte audio
  m.notes.length = 0;
  m.contexte().state = 'suspended';
  m.jouerSonNotif();
  assert.equal(m.notes.length, 0);
  assert.equal(m.memoire.has('be:son-notifs-dernier'), false, 'pas de verrou pris en restant muet');
  m.contexte().state = 'running';
  m.jouerSonNotif();
  assert.equal(m.notes.length, 2);
});
