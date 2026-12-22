// « ✉️ Inviter à créer son compte » sur une fiche créée à la main (22/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const actions = lire('../src/lib/figurants/actions.ts');
const fiche = lire('../src/app/figurants/[id]/page.tsx');

test('après création manuelle, la fiche s’ouvre avec ?cree=1', () => {
  assert.match(actions, /redirect\(`\/figurants\/\$\{data\.id\}\?cree=1`\)/);
});

test('l’action vérifie l’accès, refuse les fiches Rôle et passe par le lien « Crée ton compte »', () => {
  const corps = actions.slice(actions.indexOf('export async function inviterACreerSonCompte'));
  assert.match(corps, /requireStaffFigurantAccess\(figurantId\)/);
  assert.match(corps, /est_comedien/);
  assert.match(corps, /envoyerInvitationCompte\(figurantId, null, null/);
});

test('la fiche propose le bouton seulement sans compte, avec email, hors fiche Rôle', () => {
  assert.match(fiche, /const peutInviter = !aUnCompte && !figurant\.est_comedien && !!ficheRole\.email;/);
  assert.match(fiche, /vientDEtreCreee && !aUnCompte/);
  assert.match(fiche, /<InviterCompteButton/);
});

test('cree=1 n’est jamais lu comme un filtre de liste', () => {
  assert.match(lire('../src/lib/figurants/contexte-liste.ts'), /const \{ vue, page, lancee, liste, cree, \.\.\.bruts \} = params;/);
});
