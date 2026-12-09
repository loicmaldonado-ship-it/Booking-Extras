// Vitesse des règles d'accès (09/12/2026) : has_projet_access(), is_owner()… appelés pour CHAQUE ligne lue
// rendaient la liste des profils lente (0,8 à 3,3 s en prod, 18 s pour les disponibilités d'une grosse annonce).
// Les règles les calculent maintenant une seule fois par requête (« (SELECT …) »). Ce test empêche d'y revenir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dossier = new URL('../supabase/migrations/', import.meta.url);
const MIGRATION = '20261209000001_vitesse_regles_acces.sql';
const lire = (f) => readFileSync(new URL(f, dossier), 'utf8');

// Instructions « create policy » / « alter policy » d'un fichier SQL (jusqu'au « ; » de fin).
function regles(sql) {
  const sansCommentaires = sql.replace(/--[^\n]*/g, '');
  return sansCommentaires.match(/\b(create|alter)\s+policy\b[\s\S]*?;/gi) ?? [];
}

// Appels calculés ligne par ligne : la fonction n'est pas précédée de « select ».
const PAR_LIGNE = [
  /has_projet_access\s*\(/i,
  /(?<!select\s{1,4}(public\.)?)\b(is_owner|is_chef|voit_base_profils|equipe_session|staff_session_is_current)\s*\(\s*\)/i,
  /(?<!select\s{1,4})auth\.uid\s*\(\s*\)/i,
];

test('projets_accessibles : même définition que has_projet_access, réservée aux comptes connectés', () => {
  const sql = lire(MIGRATION);
  assert.match(sql, /create or replace function public\.projets_accessibles\(\)\s+returns uuid\[\] language sql stable security definer set search_path = ''/);
  assert.match(sql, /case when public\.staff_session_is_current\(\) then/);
  assert.match(sql, /from public\.projets p where p\.owner_id = auth\.uid\(\)/);
  assert.match(sql, /from public\.projet_membres m where m\.profile_id = auth\.uid\(\)/);
  assert.match(sql, /revoke all on function public\.projets_accessibles\(\) from public, anon;/);
  assert.match(sql, /grant execute on function public\.projets_accessibles\(\) to authenticated;/);
});

test('la migration réécrit les 42 règles sans appel ligne par ligne', () => {
  const liste = regles(lire(MIGRATION));
  assert.equal(liste.length, 42);
  for (const r of liste) {
    for (const motif of PAR_LIGNE) assert.doesNotMatch(r, motif, r.slice(0, 120));
  }
  // has_projet_access(x) devient : propriétaire OU x dans la liste des projets accessibles.
  assert.match(lire(MIGRATION), /\(\(SELECT public\.is_owner\(\)\) OR COALESCE\(annonces\.projet_id = ANY \(\(SELECT public\.projets_accessibles\(\)\)::uuid\[\]\), false\)\)/);
});

test('les migrations suivantes gardent des règles rapides', () => {
  const suivantes = readdirSync(dossier).filter((f) => f.endsWith('.sql') && f > MIGRATION).sort();
  for (const f of suivantes) {
    for (const r of regles(lire(f))) {
      for (const motif of PAR_LIGNE) {
        assert.doesNotMatch(
          r,
          motif,
          `${f} : dans une règle d'accès, écrire (SELECT public.is_owner()), (SELECT auth.uid())… et ` +
            `« (SELECT public.is_owner()) OR x = ANY ((SELECT public.projets_accessibles())::uuid[]) » ` +
            `au lieu de has_projet_access(x) — sinon la fonction est recalculée pour chaque ligne.`
        );
      }
    }
  }
});
