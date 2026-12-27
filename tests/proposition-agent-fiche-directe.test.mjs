// Profil envoyé par un agent : fiche dès la proposition (08/12/2026, demande de Loïc).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('migration : chemins déjà recopiés sur la fiche (pas de doublon en relançant l’import)', () => {
  assert.match(lire('supabase/migrations/20261208000001_proposition_agent_fiche_directe.sql'), /add column if not exists photos_sur_fiche text\[\] not null default '\{\}'/);
});

test('envoi de l’agent : la fiche et l’entrée dans le rôle sont créées tout de suite, chaque photo y est recopiée', () => {
  const a = lire('src/lib/casting/agents-public-actions.ts');
  assert.match(a, /await ficheDepuisProposition\(supabase, p, \{ id: p\.role_id, \.\.\.p\.casting_roles \}\)/);
  assert.match(a, /await recopierPhotosSurFiche\(supabase, propositionId\)/);
});

test('fiche : sans coordonnées personnelles, coordonnées de l’agent, liens page + bande démo, dans la base privée de l’équipe', () => {
  const f = lire('src/lib/casting/agents-fiche.ts');
  assert.match(f, /est_comedien: true,\s*comedien_pool_id: poolId/);
  assert.doesNotMatch(f, /telephone: p\.|email: p\./);
  assert.match(f, /agent_email: agent\?\.email \?\? null/);
  assert.match(f, /label: "Page comédien·ne"/);
  assert.match(f, /label: "Bande démo"/);
  assert.match(f, /if \(deja\.has\(chemin\)\) continue;/);
});

test('refus : retiré du rôle ; la fiche n’est supprimée que si elle n’a servi qu’à cette proposition', () => {
  const f = lire('src/lib/casting/agents-fiche.ts');
  assert.match(f, /!f\.est_comedien \|\| f\.acces_compte \|\| !f\.cree_via_casting \|\| f\.created_at < p\.created_at/);
  assert.match(f, /\(autresRoles\.count \?\? 1\) > 0 \|\| \(bookings\.count \?\? 1\) > 0 \|\| \(candidatures\.count \?\? 1\) > 0/);
  const a = lire('src/lib/casting/agents-actions.ts');
  assert.match(a, /await retirerProfilDeProposition\(supabase, p\);/);
  assert.match(lire('src/components/casting/boite-reception-agents.tsx'), /await confirmer\(\{\s+titre: `Refuser \$\{nomProfil\(p\)\} \?`/);
});

test('boîte de réception : « Retenir » pour un profil déjà dans le Casting ; import de page recopié sur la fiche', () => {
  assert.match(lire('src/components/casting/boite-reception-agents.tsx'), /"✓ Retenir"/);
  assert.match(lire('src/app/casting/agents/page.tsx'), /dansLeCasting: !!p\.entry_id/);
  assert.match(lire('src/lib/casting/agents-actions.ts'), /await recopierPhotosSurFiche\(supabase, p\.id\);/);
});
