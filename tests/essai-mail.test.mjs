import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (x) => readFileSync(new URL(`../${x}`, import.meta.url), 'utf8');
const action = lire('src/lib/messages/essai-actions.ts');

test('l\'essai part à l\'adresse du compte connecté, jamais à une adresse reçue de l\'écran', () => {
  assert.match(action, /const email = profile\.email\?\.trim\(\);/);
  assert.match(action, /sendEmail\(email, `\[Essai\] /);
  assert.doesNotMatch(action, /params\.(email|to|cc)|cc:/);
});

test('l\'essai ne laisse aucune trace : ni message de profil, ni suivi, ni notification', () => {
  assert.doesNotMatch(action, /recordFigurantMessage|figurant_messages|envoi_destinataires|sendPush|\.insert\(|\.update\(|\.upsert\(/);
});

test('projet, rôle et pièces jointes vérifiés avant l\'envoi', () => {
  const envoi = action.indexOf('await sendEmail(');
  for (const garde of ['checkProjetAccess(params.projetId)', 'role.projet_id !== params.projetId', 'await piecesPourEnvoi(']) {
    assert.ok(action.indexOf(garde) > 0 && action.indexOf(garde) < envoi, garde);
  }
});

test('les liens personnels sont neutralisés dans l\'essai', () => {
  assert.match(lire('src/components/messages/messages-journee.tsx'), /corps: texteFinal\(corps, apercu, journeeLieu, avecAccuse, LIEN_PERSONNEL\)/);
  assert.match(lire('src/components/casting/actions-selection-role.tsx'), /\{ \.\.\.tokens\(premier\), lien: LIEN_PERSONNEL \}/);
});

test('présent dans les fenêtres d\'envoi groupé, et expliqué dans le guide', () => {
  assert.equal((lire('src/components/bookings/bookings-table.tsx').match(/<BoutonEssai/g) ?? []).length, 2);
  assert.match(lire('src/components/candidatures/message-candidatures.tsx'), /\{plusieurs && \(\s+<BoutonEssai/);
  assert.match(lire('src/app/aide/page.tsx'), /M&apos;envoyer un essai/);
});
