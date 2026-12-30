import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const m = {};
new Function('exports', ts.transpileModule(lire('src/lib/bookings/decalage-regles.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m);

// 30/12/2026, Loïc : « convocation décalée de 30 min à 20 h alors qu'on a déjà convoqué tout le monde », puis
// « il faut qu'avec le changement de convocation il y ait un message indispensable pour que les figurants soient au
// courant » : l'heure ne change jamais sans le message.

test('les nouvelles heures : chacun part de la sienne, qui n\'a pas d\'heure n\'est pas touché', () => {
  const lignes = [{ id: 'a', heure: '07:00:00' }, { id: 'b', heure: '08:15' }, { id: 'c', heure: null }];
  assert.deepEqual(m.calculerDecalage(lignes, { type: 'minutes', minutes: 30 }), {
    changements: [{ id: 'a', ancienne: '07:00', nouvelle: '07:30' }, { id: 'b', ancienne: '08:15', nouvelle: '08:45' }],
    sansHeure: ['c'],
    erreur: null,
  });
  assert.deepEqual(m.calculerDecalage(lignes, { type: 'minutes', minutes: -15 }).changements.map((c) => c.nouvelle), ['06:45', '08:00']);
  // Une heure précise vaut pour tout le monde, y compris qui n'en avait pas ; qui y est déjà ne change pas.
  assert.deepEqual(m.calculerDecalage(lignes, { type: 'heure', heure: '08:15' }).changements.map((c) => [c.id, c.nouvelle]), [['a', '08:15'], ['c', '08:15']]);
});

test('un décalage qui sortirait de la journée, nul ou démesuré est refusé en entier', () => {
  assert.match(m.calculerDecalage([{ id: 'a', heure: '23:50' }, { id: 'b', heure: '07:00' }], { type: 'minutes', minutes: 30 }).erreur, /sortir une convocation de la journée/);
  assert.deepEqual(m.calculerDecalage([{ id: 'a', heure: '00:10' }], { type: 'minutes', minutes: -30 }).changements, []);
  assert.ok(m.erreurMode({ type: 'minutes', minutes: 0 }));
  assert.ok(m.erreurMode({ type: 'minutes', minutes: 300 }));
  assert.ok(m.erreurMode({ type: 'heure', heure: '' }));
  assert.ok(m.erreurMode({ type: 'heure', heure: '25:00' }));
  assert.equal(m.erreurMode({ type: 'heure', heure: '07:30' }), null);
});

test('les mots : résumé avant → après, libellés des choix, durées', () => {
  assert.deepEqual(
    m.resumeDecalage([{ ancienne: '07:00', nouvelle: '07:30' }, { ancienne: '07:00', nouvelle: '07:30' }, { ancienne: null, nouvelle: '07:30' }]),
    ['07h00 → 07h30 · 2 personnes', 'sans heure → 07h30 · 1 personne']
  );
  assert.deepEqual(m.DECALAGES_RAPIDES.map(m.libelleDecalage), ['15 min plus tard', '30 min plus tard', '45 min plus tard', '1 h plus tard', '15 min plus tôt', '30 min plus tôt']);
  assert.equal(m.phraseDecalage({ type: 'minutes', minutes: 30 }), 'retardée de 30 minutes');
  assert.equal(m.phraseDecalage({ type: 'minutes', minutes: -60 }), 'avancée de 1 heure');
  assert.equal(m.dureeEcrite(90), '1 h 30');
});

test('le message : vouvoiement, la nouvelle heure de chacun, « Bien reçu » comme les autres messages suivis', () => {
  const msg = m.messageDecalage({ dateLongue: 'Samedi 19 décembre', mode: { type: 'minutes', minutes: 30 }, mot: 'Le tournage a pris du retard.' });
  assert.equal(msg.titre, "Changement d'horaire (+30 min)");
  assert.equal(msg.sujet, "⚠️ Changement d'horaire – Samedi 19 décembre");
  assert.match(msg.corps, /votre convocation est retardée de 30 minutes\./);
  assert.match(msg.corps, /Votre nouvelle heure de convocation : \{heure\}\./);
  assert.match(msg.corps, /Le tournage a pris du retard\./);
  // Pas de {date} : pour un raccord elle listerait toutes ses dates, alors que seule cette journée change.
  assert.doesNotMatch(msg.corps, /\{date\}/);
  assert.doesNotMatch(msg.corps, /(?<![\p{L}])(tu|ton|tes|toi)(?![\p{L}])/iu);
  assert.equal(m.messageDecalage({ dateLongue: 'x', mode: { type: 'minutes', minutes: -15 }, mot: null }).titre, "Changement d'horaire (−15 min)");
  assert.equal(m.messageDecalage({ dateLongue: 'x', mode: { type: 'heure', heure: '07:30' }, mot: null }).titre, "Changement d'horaire (07h30)");

  const texte = m.texteDecalage(msg.corps, { prenom: 'Tess', projet: 'Projet X', heure: '07H30', signature: 'Camille' }, 'https://exemple.test/recu/abc');
  assert.match(texte, /^Bonjour Tess,/);
  assert.match(texte, /pour « Projet X », samedi 19 décembre/);
  assert.match(texte, /Votre nouvelle heure de convocation : 07H30\./);
  assert.ok(texte.endsWith('👍 Merci de confirmer la bonne réception en un clic : https://exemple.test/recu/abc'));
  // La même phrase que les messages de l'onglet Messages : une relance depuis la bulle redit exactement la même chose.
  assert.ok(lire('src/components/messages/messages-journee.tsx').includes(`${m.PHRASE_BIEN_RECU} \${lien}`));
});

test('qui est concerné : les personnes qui ne viennent plus sont laissées de côté', () => {
  const ligne = (id, statut, convoque) => ({ id, figurant_id: `f-${id}`, heure_convocation: '07:00:00', convocation_envoyee: convoque, statut, figurants: { prenom: 'A', nom: id, email: null, telephone: null } });
  const ps = m.personnesDecalage([ligne('a', 'confirmé', true), ligne('b', 'annulé', true), ligne('c', 'indisponible', false), ligne('d', 'a_rebooker', false), ligne('e', 'envoyé', false)]);
  assert.deepEqual(ps.map((p) => [p.bookingId, p.heure, p.convoque]), [['a', '07:00', true], ['e', '07:00', false]]);
});

test('l\'action : le message suivi se prépare AVANT les heures, et rien ne bouge s\'il échoue', () => {
  const a = lire('src/lib/bookings/decalage-actions.ts');
  assert.match(a, /^"use server";/);
  assert.equal((a.match(/await checkProjetAccess\(params\.projetId\)/g) ?? []).length, 2);
  // Les bookings sont relus en base, dans ce projet et cette journée ; l'heure est recalculée côté serveur.
  assert.match(a, /\.in\("id", ids\)\s+\.eq\("projet_id", params\.projetId\)\s+\.eq\("date", params\.date\)/);
  const corps = a.slice(a.indexOf('export async function decalerConvocation'), a.indexOf('export async function annulerDecalage'));
  assert.ok(corps.indexOf('await creerEnvoi({') > 0 && corps.indexOf('await creerEnvoi({') < corps.indexOf('await ecrireHeures(calcul.changements.map((c) => ({ bookingId: c.id, heure: c.nouvelle })))'));
  assert.match(corps, /if \(envoi\.error \|\| !envoi\.envoiId \|\| !envoi\.tokens\) return \{ error:/);
  assert.match(corps, /avecAccuse: true,/);
  // Seules les personnes déjà convoquées reçoivent le message.
  assert.match(corps, /lignes\.filter\(\(l\) => change\.has\(l\.id\) && l\.convocation_envoyee && l\.figurant_id\)/);
  // Retour en arrière : refusé dès qu'une personne a reçu le message.
  const retour = a.slice(a.indexOf('export async function annulerDecalage'));
  assert.match(retour, /\.not\("envoye_le", "is", null\)/);
  assert.match(retour, /refais plutôt un décalage dans l'autre sens/);
});

test('la fenêtre : un seul geste pour l\'heure et le message, jamais l\'un sans l\'autre', () => {
  const c = lire('src/components/bookings/decaler-convocation.tsx');
  // Tous les boutons de la première étape passent par lancer(), qui appelle l'action puis l'envoi.
  assert.equal((c.match(/onClick=\{\(\) => lancer\("(mail|mac|iphone)"\)\}/g) ?? []).length, 4);
  assert.doesNotMatch(c, /bulkUpdateBookings|updateBooking/);
  assert.match(c, /⏱ Décaler et prévenir \$\{joignables\} personne/);
  // Personne de joignable par ce canal : on ne décale pas.
  assert.match(c, /const bloque = !!calcul\.erreur \|\| changes\.length === 0 \|\| \(convoques\.length > 0 && joignables === 0\);/);
  // Rien n'est parti : la fenêtre se verrouille et propose de réessayer ou de revenir en arrière.
  assert.match(c, /onVerrou\?\.\(e === "envoi" \|\| e === "iphone" \|\| e === "panne"\);/);
  assert.match(c, /🔁 Réessayer l&apos;envoi/);
  assert.match(c, /↩️ Remettre les anciennes heures/);
  assert.match(c, /bloquee=\{verrou\}/);
  // Choix à plat (aria-pressed), aperçu du message avant l'envoi, sans-contact nommés.
  assert.match(c, /aria-pressed=\{minutes === m\}/);
  assert.match(c, /Le message que recevra \{nomComplet\(exemple\)\} :/);
  assert.match(c, /à prévenir autrement : \{liste\(sansContact\)\}/);
});

test('les branchements : en-tête de la journée, barre de sélection, variable {heure}, guide', () => {
  assert.match(lire('src/app/bookings/documents/page.tsx'), /<BoutonDecalerConvocation[\s\S]{0,400}personnes=\{personnesDecalage\(bookings\)\}/);
  const t = lire('src/components/bookings/bookings-table.tsx');
  assert.match(t, /onClick=\{\(\) => ouvrirOutil\("decaler"\)\}/);
  assert.match(t, /bloquee=\{decalerVerrou\}/);
  assert.match(t, /heure: r\.heure_convocation \? formatHeure\(r\.heure_convocation\) : "",/);
  assert.match(lire('src/components/bookings/journee-tabs.tsx'), /journeeLieu=\{journeeLieu\}\s+publicOrigin=\{publicOrigin\}/);
  assert.match(lire('src/lib/bookings/convocation.ts'), /\| "heure"/);
  assert.match(lire('src/components/messages/messages-journee.tsx'), /\{prenom\} \{date\} \{heure\} \{lieu\}/);
  const aide = lire('src/app/aide/page.tsx');
  assert.match(aide, /La convocation est partie et le plateau décale l&apos;heure/);
  assert.match(aide, /il n&apos;existe pas de bouton\s+pour décaler sans prévenir/);
});
