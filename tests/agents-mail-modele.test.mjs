import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../src/lib/casting/agents-mail.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mail = {};
new Function('exports', code)(mail);

const HG = { type: 'Série', diffuseur: 'Canal+', societe_production: 'Les Improductibles', date_debut: '2027-02-15', date_fin: '2027-04-18', lieu: 'Paris', confidentiel: false };

test('modèle agent : reprend le mail de référence, complété avec les infos du projet', () => {
  const corps = mail.corpsAgentParDefaut(HG);
  assert.match(corps, /^Bonjour \{agent\},/);
  assert.match(corps, /Nous nous occupons du casting des petits rôles pour le projet de série « \{projet\} », diffusé sur Canal\+ et produit par Les Improductibles\./);
  assert.match(corps, /Le tournage est prévu entre le 15 février et le 18 avril 2027 à Paris\./);
  assert.match(corps, /Voici ton lien personnel \(nous sommes les seuls à pouvoir visualiser tes propositions\) :\n\n\{lien\}\n/);
  assert.match(corps, /Au plaisir de collaborer ensemble :\)\n\n\{signature\}$/);
});

test('modèle agent : une info manquante fait disparaître sa phrase, sans trou', () => {
  const nu = mail.corpsAgentParDefaut({ type: null });
  assert.match(nu, /pour le projet « \{projet\} »\./);
  assert.ok(!nu.includes('Le tournage est prévu'));
  assert.ok(!nu.includes('\n\n\n'));
  assert.match(mail.corpsAgentParDefaut({ type: 'Film', diffuseur: 'Arte' }), /projet de film « \{projet\} », diffusé sur Arte\./);
  assert.match(mail.corpsAgentParDefaut({ societe_production: 'Les Improductibles' }), /, produit par Les Improductibles\./);
  assert.match(mail.corpsAgentParDefaut({ lieu: 'Lyon' }), /Le tournage est prévu à Lyon\./);
  assert.match(mail.corpsAgentParDefaut({ date_debut: '2027-02-15' }), /Le tournage est prévu le 15 février 2027\./);
  assert.equal(mail.CORPS_AGENT_PAR_DEFAUT, mail.corpsAgentParDefaut());
});

test('modèle agent : projet confidentiel, ni diffuseur, ni production, ni lieu dans le texte', () => {
  const corps = mail.corpsAgentParDefaut({ ...HG, confidentiel: true });
  assert.ok(!corps.includes('Canal+') && !corps.includes('Improductibles') && !corps.includes('Paris'));
  assert.match(corps, /Le tournage est prévu entre le 15 février et le 18 avril 2027\./);
});

test('période de tournage : années différentes, premier du mois, une seule date', () => {
  assert.equal(mail.periodeTournage('2026-12-28', '2027-01-03'), 'entre le 28 décembre 2026 et le 3 janvier 2027');
  assert.equal(mail.periodeTournage('2027-03-01', '2027-03-15'), 'entre le 1er mars et le 15 mars 2027');
  assert.equal(mail.periodeTournage('2027-02-15', '2027-02-15'), 'le 15 février 2027');
  assert.equal(mail.periodeTournage(null, '2027-04-18'), 'le 18 avril 2027');
  assert.equal(mail.periodeTournage('pas une date', null), null);
});

test('le mail composé remplit {agent}, {projet}, {lien} et {signature}', () => {
  const texte = mail.composerMailAgent(mail.corpsAgentParDefaut(HG), { agent: 'Test Agent', projet: 'Heureux Gagnants', lien: 'https://x.test/agent/abc', signature: 'Loïc & Mathieu' });
  assert.ok(texte.startsWith('Bonjour Test Agent,'));
  assert.match(texte, /série « Heureux Gagnants »/);
  assert.match(texte, /https:\/\/x\.test\/agent\/abc/);
  assert.ok(texte.endsWith('Loïc & Mathieu'));
  assert.ok(!/[{}]/.test(texte));
});

test('retour agent : profils retenus et refusés listés, une partie vide disparaît', () => {
  const corps = mail.corpsRetourAgentParDefaut([{ nom: 'Léa MARTIN', role: 'La Mère' }], [{ nom: 'Hugo ROUX', role: 'Le Père' }]);
  assert.match(corps, /^Bonjour \{agent\},/);
  assert.match(corps, /Profils retenus :\n- Léa MARTIN — La Mère\n\nProfils que nous ne gardons pas pour cette fois :\n- Hugo ROUX — Le Père\n/);
  assert.match(corps, /\{signature\}$/);
  const seulementRetenus = mail.corpsRetourAgentParDefaut([{ nom: 'Léa MARTIN', role: 'La Mère' }], []);
  assert.doesNotMatch(seulementRetenus, /ne gardons pas/);
  const rien = mail.corpsRetourAgentParDefaut([], []);
  assert.doesNotMatch(rien, /Profils/);
  assert.match(rien, /Merci pour vos propositions/);
});

test('retour agent : remplit {agent}, {projet}, {signature} sans rien ajouter (pas de lien)', () => {
  const txt = mail.composerRetourAgent('Bonjour {agent}, « {projet} »\n{signature}', { agent: 'Maëlle', projet: 'Film', signature: 'Loïc' });
  assert.equal(txt, 'Bonjour Maëlle, « Film »\nLoïc');
});
