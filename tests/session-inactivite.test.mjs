import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('base : la session expire après 1 h sans activité (et plus 1 h après la connexion)', () => {
  const m = lire('supabase/migrations/20261207000005_session_inactivite.sql');
  assert.match(m, /greatest\(s\.created_at, coalesce\(a\.derniere_activite, s\.created_at\)\) > now\(\)-interval '1 hour'/);
  assert.match(m, /revoke all on public\.staff_sessions_activite from public, anon, authenticated/);
  // On ne ranime pas une session coupée : il faut redonner son mot de passe.
  assert.match(m, /if not public\.staff_session_is_current\(\) then return false; end if;/);
  assert.match(m, /revoke all on function public\.marquer_activite_staff\(\) from public, anon/);
});

test('API : POST signale l’activité, GET (sonde automatique) ne compte pas', () => {
  const r = lire('src/app/api/session/route.ts');
  assert.match(r, /export async function POST/);
  assert.match(r, /rpc\("marquer_activite_staff"\)/);
  assert.match(r, /origine !== request\.nextUrl\.origin/);
  const get = r.slice(r.indexOf('export function GET'), r.indexOf('export async function POST'));
  assert.doesNotMatch(get, /marquer_activite_staff/);
});

test('page : clics, frappe et défilement gardent la session, compte à rebours sur la dernière activité', () => {
  const c = lire('src/components/auth/reconnexion-session.tsx');
  for (const e of ['pointerdown', 'keydown', 'wheel', 'scroll']) assert.ok(c.includes(`"${e}"`), e);
  assert.match(c, /method: "POST"/);
  assert.match(c, /const finA = derniereActivite \+ SESSION_MAX_AGE_SECONDS \* 1000/);
  assert.match(c, /Je suis là/);
  assert.doesNotMatch(lire('src/components/app-shell.tsx'), /debutSession/);
});

test('aide : « 1 heure sans activité »', () => {
  assert.match(lire('src/app/aide/page.tsx'), /1 heure sans activité/);
});
